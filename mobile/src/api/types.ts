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

export interface KeyDuel {
  batter: string;
  bowler: string;
  runs: number;
  balls: number;
  dismissals: number;
  insight: string;
}

export interface PlayerStats {
  batted: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  /** Plain words, e.g. "Caught by X off Y". */
  how_out: string | null;
  legal_balls_bowled: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  stat_line: string;
}

export type PlayerTag = 'On strike' | 'Non-striker' | 'Bowling';

export interface PlayerCard {
  id: string;
  name: string;
  team: string;
  role: string;
  /** Wikipedia / Wikimedia thumbnail only, never another source. */
  photo: string | null;
  color: string;
  stats: PlayerStats;
  /** 0 to 100, the most influential player in the match is 100. */
  impact: number;
  insight: string;
  tag: PlayerTag | null;
}

export interface PlayersResponse {
  match_id: string;
  coverage: Coverage;
  key_duel: KeyDuel | null;
  players: PlayerCard[];
}

interface StoryRequest {
  match_id: string;
  ball_index?: number;
  language: Language;
  tone: Tone;
}

export type CatchupRequest = StoryRequest;
export interface ExplainRequest extends StoryRequest {
  term: string;
}
export interface AskRequest extends StoryRequest {
  question: string;
}

export interface CatchupResponse {
  started: string;
  turning_point: string;
  watch_for: string;
  source: TextSource;
}

export interface AnswerResponse {
  answer: string;
  source: TextSource;
}

export interface TimelineResponse {
  match_id: string;
  /** The chase. */
  balls: BallState[];
  moments: Moment[];
  /** Complete before the chase starts, so showing it gives nothing away. */
  first_innings: BallState[];
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}
