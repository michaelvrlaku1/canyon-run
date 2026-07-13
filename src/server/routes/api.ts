import { context, redis } from '@devvit/web/server';
import { Hono } from 'hono';
import { GameService } from '../game/service';
import type { AuthUser, RunSubmission } from '../game/types';
import type {
  ApiError,
  DailyResponse,
  GhostClaimRequest,
  GhostClaimResponse,
  GhostExportResponse,
  GhostResponse,
  LeaderboardResponse,
  RegistryRequest,
  RegistryResponse,
  SubmitRunResponse,
  VoteRequest,
  VoteResponse,
} from '../../shared/api';
import { RunRejected } from '../game/validation';
import type { RedisStore } from '../game/redis';

type Dependencies = {
  redis: RedisStore;
  auth: () => AuthUser | undefined;
  now?: () => Date;
};

type Variables = { user: AuthUser };

export function createApi(dependencies: Dependencies) {
  const router = new Hono<{ Variables: Variables }>();
  const game = new GameService(dependencies.redis, dependencies.now);

  router.use('*', async (c, next) => {
    const user = dependencies.auth();
    if (!user) return c.json<ApiError>({ status: 'error', message: 'Authentication required' }, 401);
    c.set('user', user);
    await next();
  });

  router.onError((error, c) => {
    if (error instanceof RunRejected || error instanceof SyntaxError) {
      return c.json<ApiError>({ status: 'error', message: error.message }, 400);
    }
    console.error('Canyon Run API error:', error);
    return c.json<ApiError>({ status: 'error', message: 'Internal server error' }, 500);
  });

  router.get('/daily', async (c) => c.json<DailyResponse>(await game.daily(c.get('user'))));

  router.post('/submit-run', async (c) => {
    const input = await c.req.json<RunSubmission>();
    return c.json<SubmitRunResponse>(await game.submit(c.get('user'), input));
  });

  router.get('/ghost/:code', async (c) => {
    const ghost = await game.getGhost(c.req.param('code'));
    return ghost
      ? c.json<GhostResponse>(ghost)
      : c.json<ApiError>({ status: 'error', message: 'Ghost not found' }, 404);
  });

  router.post('/ghost/export', async (c) => {
    return c.json<GhostExportResponse>(await game.exportGhost(c.get('user')));
  });

  router.post('/ghost/claim', async (c) => {
    const { code } = await c.req.json<GhostClaimRequest>();
    return c.json<GhostClaimResponse>(await game.claimGhost(c.get('user'), code));
  });

  router.post('/vote', async (c) => {
    const { option } = await c.req.json<VoteRequest>();
    return c.json<VoteResponse>(await game.vote(c.get('user'), option));
  });

  router.post('/registry', async (c) => {
    const { callsign } = await c.req.json<RegistryRequest>();
    return c.json<RegistryResponse>(await game.register(c.get('user'), callsign));
  });

  router.get('/leaderboard', async (c) => {
    const board = c.req.query('board') ?? 'first';
    return c.json<LeaderboardResponse>(await game.leaderboard(c.get('user'), board, c.req.query('route')));
  });

  return router;
}

export const api = createApi({
  redis,
  auth: () => context.userId ? { id: context.userId, username: context.username ?? 'anonymous' } : undefined,
});
