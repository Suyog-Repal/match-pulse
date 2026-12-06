/** Chart data built from ball states: runs per over, running totals and both teams' chance of winning. */

import type { BallState } from '../api/types';

export const INNINGS_BALLS = 120;

export interface OverPoint {
  /** 1-based over number. */
  over: number;
  runs: number;
  /** Team total at the end of this over (or at the latest ball, for an over in progress). */
  total: number;
  wickets: number;
}

/** One innings, over by over. `score` and `wickets` on each ball are running totals. */
export function overPoints(balls: BallState[]): OverPoint[] {
  const points: OverPoint[] = [];
  let prevTotal = 0;
  let prevWickets = 0;
  for (const ball of balls) {
    const last = points.at(-1);
    if (!last || last.over !== ball.over_no + 1) {
      if (last) {
        prevTotal = last.total;
        prevWickets += last.wickets;
      }
      points.push({ over: ball.over_no + 1, runs: 0, total: prevTotal, wickets: 0 });
    }
    const point = points[points.length - 1];
    point.total = ball.score;
    point.runs = ball.score - prevTotal;
    point.wickets = ball.wickets - prevWickets;
  }
  return points;
}

export interface WinPoint {
  /** Legal balls since the start of the match: 0 to 240. */
  x: number;
  /** Chance that the side batting first wins, 0 to 1. */
  first: number;
}

/** win_prob on a ball is the batting side's chance, so the chase flips it to the side batting first. */
export function winPoints(firstInnings: BallState[], chase: BallState[]): WinPoint[] {
  return [
    ...firstInnings.map((b) => ({ x: INNINGS_BALLS - b.balls_left, first: b.win_prob })),
    ...chase.map((b) => ({ x: 2 * INNINGS_BALLS - b.balls_left, first: 1 - b.win_prob })),
  ];
}

/** "17.2" from legal balls. */
export function oversFromBalls(legal: number): string {
  return `${Math.floor(legal / 6)}.${legal % 6}`;
}
