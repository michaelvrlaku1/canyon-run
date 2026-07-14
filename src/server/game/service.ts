import { DAY_TTL_SECONDS, GHOST_TTL_SECONDS, keys, type RedisStore } from './redis';
import { buildSector, isoWeek, mulberry32, utcDate, xmur3 } from './seed';
import { generateSquadron, storeSquadron } from './squadron';
import type { AuthUser, Ghost, Route, RunSubmission, SectorDef, SquadronEntry } from './types';
import { RunRejected, validateAndScore } from './validation';
import { compressTelemetry } from './telemetry';

const ROUTES: Route[] = ['L-L', 'L-R', 'R-L', 'R-R'];
const RANKS = [
  ['Fleet Commander', 8500],
  ['Commander', 4800],
  ['Lieutenant', 2500],
  ['Ensign', 1000],
  ['Cadet', 400],
  ['Recruit', 0],
] as const;

const numeric = (value: string | undefined, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const rankFor = (cai: number): string => RANKS.find(([, minimum]) => cai >= minimum)![0];
const previousDate = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

function dateRangeForIsoWeek(date: string): string[] {
  const value = new Date(`${date}T00:00:00Z`);
  const day = value.getUTCDay() || 7;
  value.setUTCDate(value.getUTCDate() - day + 1);
  return Array.from({ length: 7 }, (_, index) => {
    const current = new Date(value);
    current.setUTCDate(current.getUTCDate() + index);
    return current.toISOString().slice(0, 10);
  });
}

export class GameService {
  constructor(
    private readonly redis: RedisStore,
    private readonly now: () => Date = () => new Date()
  ) {}

  get date(): string {
    return utcDate(this.now());
  }

  async sector(date = this.date): Promise<{ sector: SectorDef; squadron: SquadronEntry[] }> {
    const cached = await this.redis.get(keys.sector(date));
    let sector: SectorDef;
    if (cached) {
      sector = JSON.parse(cached) as SectorDef;
    } else {
      const priorVote = await this.redis.hGetAll(keys.vote(previousDate(date)));
      const votedElement = numeric(priorVote.countA) >= numeric(priorVote.countB)
        ? priorVote.optionA
        : priorVote.optionB;
      sector = buildSector(date, votedElement);
      await this.redis.set(keys.sector(date), JSON.stringify(sector), { nx: true });
      await Promise.all([
        this.redis.hSetNX(keys.vote(date), 'optionA', sector.voteOptions[0]),
        this.redis.hSetNX(keys.vote(date), 'optionB', sector.voteOptions[1]),
        this.redis.hSetNX(keys.vote(date), 'countA', '0'),
        this.redis.hSetNX(keys.vote(date), 'countB', '0'),
      ]);
    }
    const cachedSquadron = await this.redis.get(keys.squadron(date));
    const squadron = cachedSquadron
      ? (JSON.parse(cachedSquadron) as Array<Pick<SquadronEntry, 'callsign' | 'time_ms' | 'route' | 'landing' | 'ghostRef'>>).map((entry) => ({
          ...entry,
          id: `sqdn:${entry.callsign.replace(/[^A-Z0-9-]/g, '')}`,
          isSquadron: true as const,
          finalTime: entry.time_ms / 1000,
          date,
          telemetry: '',
        }))
      : generateSquadron(sector);
    if (!cachedSquadron) await storeSquadron(this.redis, sector, squadron);
    return { sector, squadron };
  }

  async profile(user: AuthUser): Promise<Record<string, string>> {
    const key = keys.profile(user.id);
    let profile = await this.redis.hGetAll(key);
    if (!profile.createdAt) {
      const initial = {
        callsign: user.username,
        cumulativeCAI: '0',
        rank: 'Recruit',
        streak: '0',
        lastPlayedDate: '',
        firstWave: 'false',
        registeredCallsign: '',
        pbGhostRef: '',
        createdAt: this.now().toISOString(),
        rivalsDefeated: '0',
      };
      await this.redis.hSet(key, initial);
      profile = initial;
    }
    return profile;
  }

  async daily(user: AuthUser) {
    const date = this.date;
    const [{ sector, squadron }, profile, userDayState, voteState] = await Promise.all([
      this.sector(date),
      this.profile(user),
      this.redis.hGetAll(keys.userDay(user.id, date)),
      this.redis.hGetAll(keys.vote(date)),
    ]);
    const [best, yesterdayPodium] = await Promise.all([
      this.redis.zRange(keys.leaderboard(date, 'best'), 0, 2, { by: 'rank' }),
      this.yesterdayPodium(date),
    ]);
    return {
      date,
      serverTime: this.now().toISOString(),
      sectorDef: sector,
      userDayState,
      profile,
      voteState,
      podiumGhostRefs: best.map((row) => ({ userId: row.member, ghostRef: keys.pbGhost(row.member) })),
      squadron: squadron.map(({ callsign, time_ms, route, landing, ghostRef }) => ({ callsign, time_ms, route, landing, ghostRef })),
      yesterdayPodium,
    };
  }

  /** Yesterday's BEST TIME podium (top-3), callsigns/routes resolved for display.
   *  Empty on the sector's first day. Leaderboard keys persist 14 days, so
   *  yesterday's board is present. */
  private async yesterdayPodium(date: string) {
    const yesterday = previousDate(date);
    const top = await this.redis.zRange(keys.leaderboard(yesterday, 'best'), 0, 2, { by: 'rank' });
    const podium = [];
    for (const [index, entry] of top.entries()) {
      const [state, profile] = await Promise.all([
        this.redis.hGetAll(keys.userDay(entry.member, yesterday)),
        this.profile({ id: entry.member, username: entry.member }),
      ]);
      podium.push({
        rank: index + 1,
        userId: entry.member,
        callsign: profile.callsign ?? entry.member,
        time: entry.score / 1000,
        route: state.bestRoute ?? '',
        landing: state.bestLanding ?? '',
        isSquadron: entry.member.startsWith('sqdn:'),
        ghostRef: keys.pbGhost(entry.member),
      });
    }
    return podium;
  }

  private async leaderboardHumans(date: string) {
    return this.redis.zRange(keys.leaderboard(date, 'best'), 0, 49, { by: 'rank' });
  }

  private async entityAbove(userId: string, timeMs: number, squadron: SquadronEntry[]) {
    const humans = await this.leaderboardHumans(this.date);
    const entities: Array<{ id: string; time: number; isSquadron: boolean; callsign?: string }> = [
      ...humans.filter((entry) => entry.member !== userId).map((entry) => ({
        id: entry.member,
        time: entry.score / 1000,
        isSquadron: false,
      })),
      ...squadron.map((entry) => ({ id: entry.id, time: entry.finalTime, isSquadron: true, callsign: entry.callsign })),
    ].filter((entry) => entry.time < timeMs / 1000).sort((a, b) => b.time - a.time);
    const entity = entities[0];
    if (!entity) return null;
    const callsign = entity.callsign ?? (await this.profile({ id: entity.id, username: entity.id })).callsign ?? entity.id;
    return {
      id: entity.id,
      callsign,
      isSquadron: entity.isSquadron,
      time: entity.time,
      gap: Number((timeMs / 1000 - entity.time).toFixed(3)),
    };
  }

  async submit(user: AuthUser, input: RunSubmission) {
    const date = this.date;
    const [{ sector, squadron }, profile] = await Promise.all([this.sector(date), this.profile(user)]);
    const dayKey = keys.userDay(user.id, date);
    const scored = validateAndScore(input, sector);
    const runNumber = await this.redis.hIncrBy(dayKey, 'runs', 1);
    if (runNumber > 40) {
      await this.redis.hIncrBy(dayKey, 'runs', -1);
      throw new RunRejected('Daily submit limit exceeded');
    }
    if (input.rawMetrics.dnf) {
      return { ...scored, landing: input.landing, dailyCAI: numeric((await this.redis.hGetAll(dayKey)).dailyCAI), isFirstRun: false, pbImproved: false };
    }

    const before = await this.redis.hGetAll(dayKey);
    const oldBestTime = numeric(before.bestTime, Number.POSITIVE_INFINITY);
    const oldBestScore = numeric(before.bestScore);
    const previousNemesisId = before.nemesisId;
    const isFirstRun = (await this.redis.hSetNX(dayKey, 'firstTime', String(scored.finalTime))) === 1;
    if (isFirstRun) {
      await this.redis.hSet(dayKey, {
        firstScore: String(scored.runScore),
        firstRoute: input.route,
        firstLanding: input.landing,
      });
      await this.redis.zAdd(keys.leaderboard(date, 'first'), { member: user.id, score: Math.round(scored.finalTime * 1000) });
      await this.redis.expire(keys.leaderboard(date, 'first'), DAY_TTL_SECONDS);
    }

    const pbImproved = scored.finalTime < oldBestTime;
    if (pbImproved) {
      await this.redis.hSet(dayKey, {
        bestTime: String(scored.finalTime),
        bestScore: String(Math.max(oldBestScore, scored.runScore)),
        bestRoute: input.route,
        bestLanding: input.landing,
      });
      await this.redis.zAdd(keys.leaderboard(date, 'best'), { member: user.id, score: Math.round(scored.finalTime * 1000) });
      await this.redis.expire(keys.leaderboard(date, 'best'), DAY_TTL_SECONDS);
      const ghost: Ghost = { telemetry: compressTelemetry(input.telemetry), finalTime: scored.finalTime, route: input.route, landing: input.landing, callsign: profile.callsign ?? user.username, date };
      await this.redis.set(keys.pbGhost(user.id), JSON.stringify(ghost));
      await this.redis.hSet(keys.profile(user.id), { pbGhostRef: keys.pbGhost(user.id) });
    } else if (scored.runScore > oldBestScore) {
      await this.redis.hSet(dayKey, { bestScore: String(scored.runScore) });
    }

    await this.redis.hIncrBy(keys.routes(date), input.route, 1);
    const routeBest = numeric(await this.redis.hGet(keys.routeBest(date), input.route), Number.POSITIVE_INFINITY);
    if (scored.finalTime < routeBest) await this.redis.hSet(keys.routeBest(date), { [input.route]: String(scored.finalTime) });

    let phantomsMask = numeric(before.phantomsBeaten);
    let phantomBonus = 0;
    squadron.forEach((phantom, index) => {
      const bit = 1 << index;
      if (scored.finalTime < phantom.finalTime && (phantomsMask & bit) === 0) {
        phantomsMask |= bit;
        phantomBonus += index === 4 ? 40 : 10;
      }
    });

    const overtookNemesis = Boolean(previousNemesisId && pbImproved && (
      previousNemesisId.startsWith('sqdn:')
        ? scored.finalTime < (squadron.find((entry) => entry.id === previousNemesisId)?.finalTime ?? 0)
        : scored.finalTime < ((await this.redis.zScore(keys.leaderboard(date, 'best'), previousNemesisId)) ?? 0) / 1000
    ));
    const rivalsBefore = numeric(before.rivalsDownToday);
    const rivalryGranted = overtookNemesis && rivalsBefore < 8;
    const rivalsDownToday = rivalsBefore + (rivalryGranted ? 1 : 0);
    if (rivalryGranted) await this.redis.hIncrBy(keys.profile(user.id), 'rivalsDefeated', 1);

    const lastPlayed = profile.lastPlayedDate;
    const streak = lastPlayed === date
      ? numeric(profile.streak, 1)
      : lastPlayed === previousDate(date) ? numeric(profile.streak) + 1 : 1;
    const firstRunBonus = isFirstRun ? 50 : numeric(before.firstTime) > 0 ? 50 : 0;
    const bestScore = Math.max(oldBestScore, scored.runScore);
    const baseDaily = bestScore + firstRunBonus;
    const streaked = Math.round(baseDaily * (1 + Math.min(0.25, streak * 0.05)));
    const dailyCAI = streaked + numeric(before.ghostBonus) + numeric(before.pathfinderBonus) + phantomBonus + (rivalryGranted ? 25 : 0) + numeric(before.sauceBonus);
    const oldDailyCAI = numeric(before.dailyCAI);
    const cumulativeCAI = numeric(profile.cumulativeCAI) + Math.max(0, dailyCAI - oldDailyCAI);
    const firstWaveUnlocked = profile.firstWave !== 'true' && cumulativeCAI >= 2500 && streak >= 3;
    const rank = rankFor(cumulativeCAI);
    const nemesis = await this.entityAbove(user.id, Math.round(scored.finalTime * 1000), squadron);

    await this.redis.hSet(dayKey, {
      dailyCAI: String(dailyCAI),
      phantomsBeaten: String(phantomsMask),
      nemesisId: nemesis?.id ?? '',
      rivalsDownToday: String(rivalsDownToday),
      sauceBonus: String(numeric(before.sauceBonus) + phantomBonus + (rivalryGranted ? 25 : 0)),
    });
    await this.redis.hSet(keys.profile(user.id), {
      cumulativeCAI: String(cumulativeCAI),
      rank,
      streak: String(streak),
      lastPlayedDate: date,
      firstWave: String(profile.firstWave === 'true' || firstWaveUnlocked),
    });
    await this.updateWeekly(user.id, date);

    return {
      finalTime: scored.finalTime,
      landing: input.landing,
      runScore: scored.runScore,
      dailyCAI,
      isFirstRun,
      pbImproved,
      rank,
      streak,
      firstWaveUnlocked,
      routeReport: await this.routeReport(date, input.route),
      medal: scored.medal,
      nemesis,
      rivalry: { bonusGranted: rivalryGranted ? 25 : 0, rivalsDownToday, phantomBonus, wraithSlayer: (phantomsMask & 16) !== 0 },
    };
  }

  private async updateWeekly(userId: string, date: string) {
    const values = await Promise.all(dateRangeForIsoWeek(date).map((day) => this.redis.hGet(keys.userDay(userId, day), 'dailyCAI')));
    const total = values.map((value) => numeric(value)).sort((a, b) => b - a).slice(0, 5).reduce((sum, value) => sum + value, 0);
    await this.redis.zAdd(keys.weekly(isoWeek(date)), { member: userId, score: total });
  }

  async routeReport(date: string, ownRoute?: Route) {
    const [counts, bests] = await Promise.all([this.redis.hGetAll(keys.routes(date)), this.redis.hGetAll(keys.routeBest(date))]);
    const total = ROUTES.reduce((sum, route) => sum + numeric(counts[route]), 0);
    const topTen = await this.redis.zRange(keys.leaderboard(date, 'best'), 0, 9, { by: 'rank' });
    const topRoutes = await Promise.all(topTen.map((entry) => this.redis.hGet(keys.userDay(entry.member, date), 'bestRoute')));
    const dominance = Object.fromEntries(ROUTES.map((route) => [route, topRoutes.filter((value) => value === route).length]));
    return {
      distribution: Object.fromEntries(ROUTES.map((route) => [route, total ? numeric(counts[route]) / total : 0])),
      fastestByRoute: Object.fromEntries(ROUTES.map((route) => [route, numeric(bests[route]) || null])),
      topTenDominance: dominance,
      ownRoute,
    };
  }

  async getGhost(code: string): Promise<Ghost | undefined> {
    const key = code.startsWith('ghost:') ? code : keys.ghost(code.toUpperCase());
    const value = await this.redis.get(key);
    return value ? (JSON.parse(value) as Ghost) : undefined;
  }

  async exportGhost(user: AuthUser): Promise<{ code: string }> {
    const dayKey = keys.userDay(user.id, this.date);
    const count = await this.redis.hIncrBy(dayKey, 'ghostExports', 1);
    if (count > 10) throw new RunRejected('Daily ghost export limit exceeded');
    const source = JSON.parse((await this.redis.get(keys.pbGhost(user.id))) ?? 'null') as Ghost | null;
    if (!source || source.date !== this.date) throw new RunRejected('No current personal-best ghost available');
    const rand = mulberry32(xmur3(`${user.id}-${this.date}-${count}-${source.finalTime}`));
    const suffix = Math.floor(rand() * 36 ** 6).toString(36).toUpperCase().padStart(6, '0');
    const code = `SC-RUN:${this.date.slice(2).replaceAll('-', '')}-${suffix}`;
    await this.redis.set(keys.ghost(code), JSON.stringify(source));
    await this.redis.expire(keys.ghost(code), GHOST_TTL_SECONDS);
    return { code };
  }

  async claimGhost(user: AuthUser, code: string): Promise<{ bonusGranted: boolean }> {
    const normalized = code.toUpperCase();
    const ghost = await this.getGhost(normalized);
    if (!ghost) throw new RunRejected('Ghost not found');
    if (ghost.date !== this.date) throw new RunRejected('Ghost is not from today’s sector');
    const bestTime = numeric(await this.redis.hGet(keys.userDay(user.id, this.date), 'bestTime'), Number.POSITIVE_INFINITY);
    if (bestTime >= ghost.finalTime) return { bonusGranted: false };
    // Devvit Web Redis has no SET commands; a hash preserves once-per-code semantics.
    const firstClaim = (await this.redis.hSetNX(keys.ghostBeats(user.id), normalized, this.date)) === 1;
    if (firstClaim) {
      await this.redis.hIncrBy(keys.userDay(user.id, this.date), 'ghostBonus', 50);
      await this.redis.hIncrBy(keys.userDay(user.id, this.date), 'dailyCAI', 50);
      const cumulativeCAI = await this.redis.hIncrBy(keys.profile(user.id), 'cumulativeCAI', 50);
      await this.redis.hSet(keys.profile(user.id), { rank: rankFor(cumulativeCAI) });
      await this.updateWeekly(user.id, this.date);
    }
    return { bonusGranted: firstClaim };
  }

  async vote(user: AuthUser, option: string) {
    const { sector } = await this.sector();
    const index = sector.voteOptions.indexOf(option as never);
    if (index < 0) throw new RunRejected('Vote is not one of today’s options');
    const dayKey = keys.userDay(user.id, this.date);
    if (!await this.redis.hGet(dayKey, 'firstTime')) throw new RunRejected('Complete a run before voting');
    if ((await this.redis.hSetNX(dayKey, 'votedFor', option)) !== 1) throw new RunRejected('Vote already cast');
    await this.redis.hIncrBy(keys.vote(this.date), index === 0 ? 'countA' : 'countB', 1);
    return { tally: await this.redis.hGetAll(keys.vote(this.date)) };
  }

  async register(user: AuthUser, callsign: string) {
    const clean = callsign.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(clean)) throw new RunRejected('Callsign must be 3–20 alphanumeric/underscore characters');
    const profile = await this.profile(user);
    if (profile.firstWave !== 'true') throw new RunRejected('First Wave clearance required');
    if (profile.registeredCallsign) throw new RunRejected('Registry entry is immutable');
    // Devvit Web Redis has no LIST commands; one JSON string retains ordered entries.
    const existing = JSON.parse((await this.redis.get(keys.registry)) ?? '[]') as unknown[];
    const registryNumber = existing.length + 1;
    existing.push({ userId: user.id, callsign: clean, cumulativeCAI: numeric(profile.cumulativeCAI), ts: this.now().toISOString() });
    await this.redis.set(keys.registry, JSON.stringify(existing));
    await this.redis.hSet(keys.profile(user.id), { registeredCallsign: clean });
    return { registryNumber };
  }

  async leaderboard(user: AuthUser, board: string, route?: string) {
    if (!['best', 'first', 'week'].includes(board)) throw new RunRejected('Invalid leaderboard board');
    const key = board === 'week' ? keys.weekly(isoWeek(this.date)) : keys.leaderboard(this.date, board as 'best' | 'first');
    const entries = await this.redis.zRange(key, 0, route ? -1 : 49, { by: 'rank', reverse: board === 'week' });
    const rows = [];
    for (const [index, entry] of entries.entries()) {
      const state = board === 'week' ? {} : await this.redis.hGetAll(keys.userDay(entry.member, this.date));
      const entryRoute = board === 'best' ? state.bestRoute : state.firstRoute;
      if (route && entryRoute !== route) continue;
      const profile = await this.profile({ id: entry.member, username: entry.member });
      rows.push({ rank: index + 1, userId: entry.member, callsign: profile.callsign, time: board === 'week' ? undefined : entry.score / 1000, cai: board === 'week' ? entry.score : undefined, route: entryRoute, landing: board === 'best' ? state.bestLanding : state.firstLanding });
      if (rows.length === 50) break;
    }
    if (board === 'best') {
      const { squadron } = await this.sector();
      rows.push(...squadron.map((entry) => ({ rank: 0, userId: entry.id, callsign: entry.callsign, time: entry.finalTime, cai: undefined, route: entry.route, landing: entry.landing, isSquadron: true, ghostRef: entry.ghostRef })));
      rows.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
      rows.forEach((row, index) => { row.rank = index + 1; });
    }
    const ownRank = await this.redis.zRank(key, user.id);
    const ownScore = await this.redis.zScore(key, user.id);
    let ownRow = null;
    if (ownRank !== undefined && ownScore !== undefined) {
      const state = board === 'week' ? {} : await this.redis.hGetAll(keys.userDay(user.id, this.date));
      const profile = await this.profile(user);
      ownRow = {
        rank: ownRank + 1,
        userId: user.id,
        callsign: profile.callsign,
        time: board === 'week' ? undefined : ownScore / 1000,
        cai: board === 'week' ? ownScore : undefined,
        route: board === 'best' ? state.bestRoute : state.firstRoute,
        landing: board === 'best' ? state.bestLanding : state.firstLanding,
      };
    }
    return { rows, ownRow };
  }
}
