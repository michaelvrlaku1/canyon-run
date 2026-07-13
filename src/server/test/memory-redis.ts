import type { RedisStore } from '../game/redis';

type ZEntry = { member: string; score: number };

export class MemoryRedis implements RedisStore {
  strings = new Map<string, string>();
  hashes = new Map<string, Map<string, string>>();
  zsets = new Map<string, Map<string, number>>();
  expirations = new Map<string, number>();

  async get(key: string) { return this.strings.get(key); }
  async set(key: string, value: string, options?: { nx?: boolean; xx?: boolean; expiration?: Date }) {
    if (options?.nx && this.strings.has(key)) return '';
    if (options?.xx && !this.strings.has(key)) return '';
    this.strings.set(key, value);
    return 'OK';
  }
  async expire(key: string, seconds: number) { this.expirations.set(key, seconds); }
  async hGet(key: string, field: string) { return this.hashes.get(key)?.get(field); }
  async hGetAll(key: string) { return Object.fromEntries(this.hashes.get(key) ?? []); }
  async hSet(key: string, values: Record<string, string>) {
    const hash = this.hashes.get(key) ?? new Map<string, string>();
    let added = 0;
    for (const [field, value] of Object.entries(values)) {
      if (!hash.has(field)) added += 1;
      hash.set(field, value);
    }
    this.hashes.set(key, hash);
    return added;
  }
  async hSetNX(key: string, field: string, value: string) {
    const hash = this.hashes.get(key) ?? new Map<string, string>();
    if (hash.has(field)) return 0;
    hash.set(field, value);
    this.hashes.set(key, hash);
    return 1;
  }
  async hIncrBy(key: string, field: string, amount: number) {
    const current = Number((await this.hGet(key, field)) ?? 0) + amount;
    await this.hSet(key, { [field]: String(current) });
    return current;
  }
  async zAdd(key: string, ...entries: ZEntry[]) {
    const set = this.zsets.get(key) ?? new Map<string, number>();
    let added = 0;
    entries.forEach(({ member, score }) => {
      if (!set.has(member)) added += 1;
      set.set(member, score);
    });
    this.zsets.set(key, set);
    return added;
  }
  async zCard(key: string) { return this.zsets.get(key)?.size ?? 0; }
  async zIncrBy(key: string, member: string, amount: number) {
    const score = (this.zsets.get(key)?.get(member) ?? 0) + amount;
    await this.zAdd(key, { member, score });
    return score;
  }
  async zRange(key: string, start: number | string, stop: number | string, options: { reverse?: boolean; by: 'score' | 'lex' | 'rank'; limit?: { offset: number; count: number } } = { by: 'rank' }) {
    const entries = [...(this.zsets.get(key) ?? [])].map(([member, score]) => ({ member, score }));
    entries.sort((a, b) => a.score - b.score || a.member.localeCompare(b.member));
    if (options.reverse) entries.reverse();
    if (options.by === 'rank') {
      const end = Number(stop) < 0 ? entries.length : Number(stop) + 1;
      return entries.slice(Number(start), end);
    }
    return entries.filter((entry) => entry.score >= Number(start) && entry.score <= Number(stop));
  }
  async zRank(key: string, member: string) {
    const rows = await this.zRange(key, 0, -1, { by: 'rank' });
    const rank = rows.findIndex((entry) => entry.member === member);
    return rank < 0 ? undefined : rank;
  }
  async zScore(key: string, member: string) { return this.zsets.get(key)?.get(member); }
}
