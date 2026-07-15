import type { LeaderboardResponse, LeaderboardRow, Route } from '../../../shared/api';
import type { FullBoardData } from './FullBoardOverlay';

export const REPORT_ROUTES: readonly Route[] = ['L-L', 'L-R', 'R-L', 'R-R'];

export type CurrentRouteRun = { route: Route; time: number };

export type RouteReportLine = {
  route: Route;
  fieldPercent: number;
  fastest: number | null;
  ownBest: number | null;
  isOwnLine: boolean;
};

export type RouteReportModel = {
  empty: boolean;
  headline: string;
  lines: RouteReportLine[];
};

function isRoute(value: string | undefined): value is Route {
  return REPORT_ROUTES.includes(value as Route);
}

function timedHumanRows(board: LeaderboardResponse): LeaderboardRow[] {
  return board.rows.filter(
    (row) => !row.isSquadron && isRoute(row.route) && row.time !== undefined,
  );
}

function ownRuns(boards: FullBoardData, current?: CurrentRouteRun): CurrentRouteRun[] {
  const rows = [boards.first.ownRow, boards.best.ownRow];
  const runs = rows.flatMap((row) =>
    row && isRoute(row.route) && row.time !== undefined
      ? [{ route: row.route, time: row.time }]
      : [],
  );
  if (current) runs.push(current);
  return runs;
}

/** Builds S6 entirely from leaderboard rows already held by the host scene. */
export function buildRouteReport(
  boards: FullBoardData,
  current?: CurrentRouteRun,
): RouteReportModel {
  const fieldRows = timedHumanRows(boards.best);
  const rows = [...fieldRows];
  const ownId = boards.best.ownRow?.userId ?? boards.first.ownRow?.userId;
  const currentAlreadyPresent = current
    ? rows.some((row) =>
        row.userId === ownId && row.route === current.route && row.time === current.time)
    : true;
  if (current && !currentAlreadyPresent) {
    rows.push({
      rank: 0,
      userId: ownId ?? 'current-pilot',
      route: current.route,
      time: current.time,
    });
  }

  const personalRuns = ownRuns(boards, current);
  const ownLine = current?.route
    ?? (isRoute(boards.best.ownRow?.route) ? boards.best.ownRow.route : undefined)
    ?? (isRoute(boards.first.ownRow?.route) ? boards.first.ownRow.route : undefined);

  const lines = REPORT_ROUTES.map((route): RouteReportLine => {
    const routeTimes = rows
      .filter((row) => row.route === route && row.time !== undefined)
      .map((row) => row.time as number);
    const personalTimes = personalRuns
      .filter((run) => run.route === route)
      .map((run) => run.time);
    return {
      route,
      fieldPercent: rows.length === 0
        ? 0
        : Math.round((routeTimes.length / rows.length) * 100),
      fastest: routeTimes.length === 0 ? null : Math.min(...routeTimes),
      ownBest: personalTimes.length === 0 ? null : Math.min(...personalTimes),
      isOwnLine: route === ownLine,
    };
  });

  if (rows.length === 0) {
    return { empty: true, headline: '', lines };
  }

  const favored = lines.reduce((best, line) =>
    line.fieldPercent > best.fieldPercent ? line : best,
  );
  const timedLines = lines.filter(
    (line): line is RouteReportLine & { fastest: number } => line.fastest !== null,
  );
  const fastest = timedLines.reduce((best, line) =>
    line.fastest < best.fastest ? line : best,
  );
  return {
    empty: false,
    headline: `FIELD FAVORS ${favored.route} · ${favored.fieldPercent}% — FASTEST LINE TODAY: ${fastest.route} · ${fastest.fastest.toFixed(2)}s`,
    lines,
  };
}
