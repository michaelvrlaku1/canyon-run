import type { RedisClient } from '@devvit/web/server';

export type RedisStore = Pick<
  RedisClient,
  | 'expire'
  | 'get'
  | 'hGet'
  | 'hGetAll'
  | 'hIncrBy'
  | 'hSet'
  | 'hSetNX'
  | 'set'
  | 'zAdd'
  | 'zCard'
  | 'zIncrBy'
  | 'zRange'
  | 'zRank'
  | 'zScore'
>;

export const keys = {
  profile: (userId: string) => `user:${userId}:profile`,
  userDay: (userId: string, date: string) => `user:${userId}:day:${date}`,
  sector: (date: string) => `daily:${date}:sectordef`,
  leaderboard: (date: string, board: 'best' | 'first') =>
    `daily:${date}:lb:${board}`,
  routes: (date: string) => `daily:${date}:routes`,
  routeBest: (date: string) => `daily:${date}:routebest`,
  vote: (date: string) => `daily:${date}:vote`,
  weekly: (isoWeek: string) => `week:${isoWeek}:lb`,
  ghost: (code: string) => `ghost:${code}`,
  pbGhost: (userId: string) => `ghost:pb:${userId}`,
  ghostBeats: (userId: string) => `user:${userId}:ghostbeats`,
  squadronGhost: (date: string, callsign: string) =>
    `ghost:sqdn:${date}:${callsign}`,
  squadron: (date: string) => `daily:${date}:sqdn`,
  registry: 'registry:firstwave',
} as const;

export const DAY_TTL_SECONDS = 14 * 24 * 60 * 60;
export const GHOST_TTL_SECONDS = 30 * 24 * 60 * 60;

