/** Player figures in the two forms the app uses: compact scorecard style, and spelled out for newcomers. */

import type { PlayerStats } from '../api/types';
import { oversFromBalls } from './charts';

export function bowled(stats: PlayerStats): boolean {
  return stats.legal_balls_bowled > 0;
}

/** "57* (37)": runs, a star while not out, balls faced. */
export function battingShort(stats: PlayerStats): string {
  return `${stats.runs}${stats.out ? '' : '*'} (${stats.balls})`;
}

/** "3/32 (4)": wickets for runs, from overs. */
export function bowlingShort(stats: PlayerStats): string {
  return `${stats.wickets}/${stats.runs_conceded} (${oversFromBalls(stats.legal_balls_bowled).replace(/\.0$/, '')})`;
}

export function strikeRate(stats: PlayerStats): string {
  return stats.balls ? String(Math.round((stats.runs / stats.balls) * 100)) : '-';
}

export function economy(stats: PlayerStats): string {
  return stats.legal_balls_bowled ? ((stats.runs_conceded / stats.legal_balls_bowled) * 6).toFixed(1) : '-';
}

export function battingStatus(stats: PlayerStats): string {
  return stats.out ? (stats.how_out ?? 'Out') : 'Not out';
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** Screen-reader sentence for a player's figures. */
export function figuresSentence(stats: PlayerStats): string {
  const parts: string[] = [];
  if (stats.batted) {
    parts.push(
      `${plural(stats.runs, 'run')} off ${plural(stats.balls, 'ball')}, ${stats.out ? 'out' : 'not out'}`,
    );
  }
  if (bowled(stats)) {
    parts.push(
      `${plural(stats.wickets, 'wicket')} for ${plural(stats.runs_conceded, 'run')} in ` +
        `${oversFromBalls(stats.legal_balls_bowled)} overs`,
    );
  }
  return parts.length ? parts.join('; ') : 'Yet to bat or bowl';
}

/** "4-0-14-2 Econ 3.5" (overs-maidens-runs-wickets, as stored with replays) -> "2/14 (4) · Econ 3.5". */
export function readableBowlingLine(line: string): string {
  const m = line.match(/^(\d+(?:\.\d)?)-(\d+)-(\d+)-(\d+) Econ ([\d.]+)$/);
  return m ? `${m[4]}/${m[3]} (${m[1]}) · Econ ${m[5]}` : line;
}
