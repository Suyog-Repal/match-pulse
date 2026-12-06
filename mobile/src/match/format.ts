/** Plain-language lines, mirroring backend/app/engine/narrative.py so replays read like live matches. */

import type { Language, Moment, MomentKind } from '../api/types';

export function tensionLabel(tension: number): string {
  if (tension >= 70) return 'Edge of your seat';
  if (tension >= 40) return 'Warming up';
  return 'Quiet, safe to skip';
}

export function chaseStatusLine(team: string, needed: number, ballsLeft: number, wickets: number): string {
  if (needed <= 0) return `${team} have done it`;
  if (wickets >= 10 || ballsLeft === 0) return `${team} fall short`;
  if (ballsLeft <= 6) return `Last over: ${needed} needed off ${ballsLeft}`;
  return `Need ${needed} off ${ballsLeft}`;
}

/** Final result of a chase, as the backend's StoryContext.result_line words it. */
export function resultLine(chasing: string, defending: string, needed: number, wickets: number): string {
  if (needed <= 0) return `${chasing} won by ${10 - wickets} wicket${10 - wickets === 1 ? '' : 's'}`;
  if (needed === 1) return 'The match was tied';
  return `${defending} won by ${needed - 1} run${needed - 1 === 1 ? '' : 's'}`;
}

export function alertText(moment: Moment, language: Language): string {
  if (language === 'hindi') return moment.alert.hindi;
  if (language === 'hinglish') return moment.alert.hinglish;
  return moment.alert.en;
}

export const MOMENT_LABELS: Record<MomentKind, string> = {
  'wicket-cluster': 'Wickets falling',
  swing: 'Momentum swing',
  'big-over': 'Big over',
  'final-over': 'Final over',
};

/** "18.6" -> 114 legal balls. Spoiler-free x position: the chart spans 20 overs, not this match's length. */
export function legalBalls(over: string): number {
  const [whole, part] = over.split('.');
  return Number(whole) * 6 + Number(part ?? 0);
}

/** A moment that decides matches: the final over, or the favourite changing hands. */
export function isDecisive(moment: Moment): boolean {
  const crossed = (moment.win_prob_before - 0.5) * (moment.win_prob_after - 0.5) < 0;
  return moment.kind === 'final-over' || crossed;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2019-05-07" -> "7 May 2019"; null for anything else. */
export function playedOn(iso: string | null): string | null {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : null;
}
