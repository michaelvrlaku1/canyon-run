import Phaser from 'phaser';
import type { DailyResponse, LeaderboardResponse, Nemesis } from '../../shared/api';
import { sessionAudio } from '../game/audioHooks';
import {
  loadSquadronGhosts,
  SQUADRON_GHOST_LOAD_KEY,
  type SquadronGhostLoad,
} from '../game/ghostRace';
import { ghostReplay } from '../game/ghostReplay';
import { getDaily, getGhost, getLeaderboard, vote } from '../net/api';
import { entryFailurePanel, type EntryFailurePanel } from '../ui/entryFailure';
import { MOCK_YESTERDAY } from '../ui/screens/fixtures';
import { fitSingleLineFontSize, SAFE_WIDTH } from '../ui/screens/theme';
import type { SectorBoardConfig } from '../ui/screens/viewModels';

type LiveBoards = {
  best: LeaderboardResponse;
  first: LeaderboardResponse;
  week: LeaderboardResponse;
};

function nemesisFromBestBoard(board: LeaderboardResponse): Nemesis | null {
  const own = board.ownRow;
  if (!own || own.time === undefined) return null;
  const ownIndex = board.rows.findIndex((row) => row.userId === own.userId);
  const rival = ownIndex > 0 ? board.rows[ownIndex - 1] : undefined;
  if (!rival || rival.time === undefined) return null;
  return {
    id: rival.userId,
    callsign: rival.callsign ?? 'UNKNOWN',
    isSquadron: Boolean(rival.isSquadron),
    time: rival.time,
    gap: Math.max(0, own.time - rival.time),
  };
}

export class DailyEntry extends Phaser.Scene {
  private loading = false;
  private voteInFlight = false;
  private voteStatus: string | undefined;
  private cachedDaily: DailyResponse | null = null;
  private statusObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('DailyEntry');
  }

  init(data: { daily?: DailyResponse }): void {
    this.cachedDaily = data.daily ?? null;
    this.voteStatus = undefined;
  }

  preload(): void {
    sessionAudio.preload();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0a0e1a);
    this.input.once('pointerdown', () => sessionAudio.startMusic());
    this.input.keyboard?.once('keydown', () => sessionAudio.startMusic());
    const boards = this.registry.get('liveBoards') as LiveBoards | undefined;
    if (this.cachedDaily && boards) {
      this.startSectorBoard(this.cachedDaily, boards);
      return;
    }
    void this.loadLiveBoard();
  }

  private async loadLiveBoard(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.renderStatus('ESTABLISHING UPLINK', 'REQUESTING DAILY SECTOR');

    const dailyResult = await getDaily();
    if (!dailyResult.ok) {
      this.loading = false;
      this.renderFailure(entryFailurePanel(dailyResult));
      return;
    }

    this.renderStatus('SYNCING BOARDS', 'BEST · FIRST · WEEKLY');
    const [bestResult, firstResult, weekResult] = await Promise.all([
      getLeaderboard({ board: 'best' }),
      getLeaderboard({ board: 'first' }),
      getLeaderboard({ board: 'week' }),
    ]);
    this.loading = false;
    if (!bestResult.ok || !firstResult.ok || !weekResult.ok) {
      if (!bestResult.ok) this.renderFailure(entryFailurePanel(bestResult, 'BOARD'));
      else if (!firstResult.ok) this.renderFailure(entryFailurePanel(firstResult, 'BOARD'));
      else if (!weekResult.ok) this.renderFailure(entryFailurePanel(weekResult, 'BOARD'));
      return;
    }

    const daily = dailyResult.data;
    const boards: LiveBoards = {
      best: bestResult.data,
      first: firstResult.data,
      week: weekResult.data,
    };
    this.registry.set('liveBoards', boards);
    this.startSectorBoard(daily, boards);
  }

  private startSectorBoard(daily: DailyResponse, boards: LiveBoards): void {
    const existing = this.registry.get(SQUADRON_GHOST_LOAD_KEY) as SquadronGhostLoad | undefined;
    if (!existing || existing.date !== daily.date) {
      this.registry.set(SQUADRON_GHOST_LOAD_KEY, {
        date: daily.date,
        promise: loadSquadronGhosts(daily),
      } satisfies SquadronGhostLoad);
    }
    const config: SectorBoardConfig = {
      daily,
      board: boards.first,
      boards: { first: boards.first, best: boards.best },
      nemesis: nemesisFromBestBoard(boards.best),
      onDayRollover: () => this.refreshForNewDay(),
      onIgnition: () => {
        this.game.scene.start('Game', { daily });
        // Keep audio in this gesture, but never make race start depend on it.
        try {
          sessionAudio.startMusic();
        } catch {
          // Missing or unplayable audio is intentionally a silent no-op.
        }
      },
      onLoadGhostCode: async (rawCode) => {
        const code = rawCode.trim();
        const result = await getGhost(code);
        if (!result.ok) return 'CODE NOT FOUND — CHECK AND RETRY';
        const current = this.registry.get(SQUADRON_GHOST_LOAD_KEY) as SquadronGhostLoad | undefined;
        const existing = current?.date === daily.date ? current.promise : Promise.resolve([]);
        const imported = {
          callsign: result.data.callsign,
          ghostRef: code,
          replay: ghostReplay(result.data),
        };
        this.registry.set(SQUADRON_GHOST_LOAD_KEY, {
          date: daily.date,
          promise: existing.then((ghosts) => [
            imported,
            ...ghosts.filter((ghost) => ghost.ghostRef !== code),
          ]),
        } satisfies SquadronGhostLoad);
        this.game.scene.start('Game', { daily });
      },
      tomorrow: {
        // DailyResponse does not yet expose tomorrow's code or confirmed element.
        sectorCode: '',
        confirmedElement: '',
        voteState: daily.voteState,
        ...(daily.userDayState.votedFor === undefined
          ? {}
          : { votedFor: daily.userDayState.votedFor }),
        canVote:
          Boolean(daily.userDayState.firstTime) &&
          !this.voteInFlight &&
          this.voteStatus !== 'VOTE LOCKED',
        ...(this.voteStatus ? { statusMessage: this.voteStatus } : {}),
        onVote: (option) => void this.submitVote(daily, boards, option),
      },
      // Flagged mock: awaiting DailyResponse.yesterdayPodium.
      yesterday: MOCK_YESTERDAY,
    };
    this.game.scene.start('SectorBoard', config);
  }

  private async submitVote(daily: DailyResponse, boards: LiveBoards, option: string): Promise<void> {
    if (this.voteInFlight || daily.userDayState.votedFor || !daily.userDayState.firstTime) return;
    this.voteInFlight = true;
    this.voteStatus = 'TRANSMITTING VOTE…';
    this.startSectorBoard(daily, boards);

    const result = await vote({ option });
    this.voteInFlight = false;
    if (!result.ok) {
      this.voteStatus = result.retryable ? 'VOTE UPLINK LOST — RETRY' : 'VOTE LOCKED';
      this.startSectorBoard(daily, boards);
      return;
    }

    this.voteStatus = undefined;
    this.cachedDaily = {
      ...daily,
      voteState: result.data.tally,
      userDayState: { ...daily.userDayState, votedFor: option },
    };
    this.startSectorBoard(this.cachedDaily, boards);
  }

  private refreshForNewDay(): void {
    this.cachedDaily = null;
    this.registry.remove('liveBoards');
    this.registry.remove(SQUADRON_GHOST_LOAD_KEY);
    this.game.scene.stop('SectorBoard');
    this.game.scene.start('DailyEntry');
  }

  private renderFailure(panel: EntryFailurePanel): void {
    this.renderStatus(panel.label, panel.detail, panel.actionLabel, () => {
      if (panel.action === 'retry') void this.loadLiveBoard();
      else window.location.reload();
    });
  }

  private renderStatus(
    label: string,
    detail: string,
    actionLabel?: string,
    action?: () => void,
  ): void {
    this.statusObjects.forEach((object) => object.destroy());
    this.statusObjects = [];
    const style = {
      fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
      fontStyle: 'bold',
      letterSpacing: 1,
    } as const;
    this.statusObjects.push(
      this.add.text(190, 255, label, {
        ...style,
        fontSize: `${fitSingleLineFontSize(label, 24, SAFE_WIDTH, 16)}px`,
        color: '#FFB300',
      }).setOrigin(0.5),
      this.add.text(190, 296, detail, {
        ...style,
        fontSize: `${fitSingleLineFontSize(detail, 11, SAFE_WIDTH, 9)}px`,
        color: '#00D4FF',
        align: 'center',
        wordWrap: { width: SAFE_WIDTH },
      }).setOrigin(0.5),
    );
    if (actionLabel && action) {
      this.statusObjects.push(
        this.add
          .text(190, 350, actionLabel, {
            ...style,
            fontSize: '17px',
            color: '#0A0E1A',
            backgroundColor: '#00D4FF',
            padding: { x: 24, y: 14 },
          })
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', action),
      );
    }
  }
}
