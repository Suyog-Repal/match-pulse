/** Mirrors of the backend's pydantic models (backend/app/models.py). Keep the two in step. */

export type MatchStatus = 'live' | 'upcoming' | 'replay';
export type Coverage = 'ball' | 'score';
export type Language = 'english' | 'hinglish' | 'hindi';
export type Tone = 'hype' | 'calm' | 'beginner';
export type TextSource = 'ai' | 'template';
export type BallEvent = 'W' | '4' | '6' | 'dot' | 'wd' | 'nb' | '1' | '2' | '3' | '5';
export type MomentKind = 'wicket-cluster' | 'swing' | 'big-over' | 'final-over';

export interface Team {
  code: string;
  name: string;
  /** flagcdn.com code for nations; null for franchises, which get a monogram badge. */
  flag: string | null;
  color: string;
}

export interface Capabilities {
  ball_by_ball: boolean;
  live: boolean;
}

export interface MatchSummary {
  id: string;
  tournament: string;
  status: MatchStatus;
  teams: Team[];
  status_line: string;
  tension: number;
  tension_label: string;
  coverage: Coverage;
  starts_at: string | null;
  stale: boolean;
}

export interface InningsLine {
  name: string;
  line: string;
}

export interface FirstInningsSummary {
  team: string;
  score: number;
  wickets: number;
  overs: string;
  top_batters: InningsLine[];
  top_bowlers: InningsLine[];
}

export interface Toss {
  winner: string;
  decision: string;
}

export interface MatchInfo extends MatchSummary {
  venue: string | null;
  city: string | null;
  format: string;
  toss: Toss | null;
  series: string | null;
  target: number | null;
  batting_first: string | null;
  chasing: string | null;
  first_innings: FirstInningsSummary | null;
  capabilities: Capabilities;
  first_ball_index: number | null;
  last_ball_index: number | null;
}

export interface Dismissal {
  player_out: string;
  kind: string;
  fielders: string[];
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  on_strike: boolean;
}

export interface BowlerLine {
  name: string;
  overs: string;
  legal_balls: number;
  runs: number;
  wickets: number;
}

export interface BallState {
  i: number;
  innings: number;
  over: string;
  over_no: number;
  score: number;
  wickets: number;
  balls_left: number;
  needed: number | null;
  target: number | null;
  rrr: number | null;
  crr: number;
  batters: BatterLine[];
  bowler: BowlerLine;
  event: BallEvent;
  runs: number;
  dismissal: Dismissal | null;
  win_prob: number;
  tension: number;
}

export interface MomentAlert {
  en: string;
  hinglish: string;
  hindi: string;
}

export interface Moment {
  i: number;
  over: string;
  kind: MomentKind;
  tension_before: number;
  tension_after: number;
  win_prob_before: number;
  win_prob_after: number;
  facts: string[];
  alert: MomentAlert;
  alert_source: TextSource;
}

export interface LiveState {
  match_id: string;
  status: MatchStatus;
  coverage: Coverage;
  innings: number;
  batting: string;
  score: number;
  wickets: number;
  overs: string;
  target: number | null;
  needed: number | null;
  balls_left: number | null;
  rrr: number | null;
  crr: number | null;
  win_prob: number;
  tension: number;
  tension_label: string;
  status_line: string;
  ball: BallState | null;
  latest_moment: Moment | null;
  finished: boolean;
  stale: boolean;
}

export interface TimelineResponse {
  match_id: string;
  balls: BallState[];
  moments: Moment[];
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}
