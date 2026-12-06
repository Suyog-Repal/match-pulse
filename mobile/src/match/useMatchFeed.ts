import { useMemo } from 'react';

import { bucket, useLiveState, useMatchInfo, useTimeline } from '../api/queries';
import type { BallState, MatchInfo, Moment } from '../api/types';
import { chaseStatusLine, resultLine, tensionLabel } from './format';
import { type Speed, useReplayClock } from './replayClock';

export type FeedMode = 'replay' | 'live' | 'upcoming';

export interface Scoreboard {
  batting: string;
  score: number;
  wickets: number;
  overs: string;
  target: number | null;
  needed: number | null;
  ballsLeft: number | null;
  statusLine: string;
  /** Set once the match is over. */
  result: string | null;
}

export interface ReplayControls {
  playing: boolean;
  speed: Speed;
  /** Number of jumps so far; effects use it to tell a jump from a ball being bowled. */
  jumps: number;
  atEnd: boolean;
  toggle: () => void;
  setSpeed: (speed: Speed) => void;
  jumpTo: (moment: Moment) => void;
  restart: () => void;
}

export interface MatchFeed {
  info: MatchInfo | undefined;
  mode: FeedMode;
  isPending: boolean;
  error: Error | null;
  /** Over strip, worm chart and per-ball effects need ball-by-ball data. */
  ballLevel: boolean;
  board: Scoreboard | null;
  tension: number;
  tensionLabel: string;
  winProb: number;
  ball: BallState | null;
  /** Balls bowled so far in the chase, oldest first. */
  balls: BallState[];
  /** Every first-innings ball (ball-level matches only); it is over before the chase starts. */
  firstInnings: BallState[];
  /** Moments the fan has reached, oldest first. */
  moments: Moment[];
  latestMoment: Moment | null;
  /** Replay only: the next moment ahead of the fan. */
  nextMoment: Moment | null;
  stale: boolean;
  replay: ReplayControls | null;
  /** The fan's position, sent with AI requests so answers never run ahead of what they have seen. */
  ballIndex: number | undefined;
  /**
   * Where AI and player requests are asked from: the fan's position rounded down to the backend's 6-ball
   * cache bucket (counted from the chase's first ball), or the exact last ball once the match is over.
   */
  askAt: number | undefined;
  refetch: () => void;
}

function boardFromBall(ball: BallState, info: MatchInfo, finished: boolean): Scoreboard {
  const batting = info.chasing ?? '';
  const needed = ball.needed ?? 0;
  return {
    batting,
    score: ball.score,
    wickets: ball.wickets,
    overs: ball.over,
    target: ball.target,
    needed: ball.needed,
    ballsLeft: ball.balls_left,
    statusLine: chaseStatusLine(batting, needed, ball.balls_left, ball.wickets),
    result: finished ? resultLine(batting, info.batting_first ?? '', needed, ball.wickets) : null,
  };
}

/** Everything a match tab shows, from one source: the local replay clock, or the polled live state. */
export function useMatchFeed(matchId: string): MatchFeed {
  const infoQuery = useMatchInfo(matchId);
  const info = infoQuery.data;
  const mode: FeedMode = info?.status ?? 'replay';
  const ballLevel = info?.capabilities.ball_by_ball ?? false;

  const timelineQuery = useTimeline(
    matchId,
    Boolean(info) && ballLevel && mode !== 'upcoming',
    mode === 'live',
  );
  const stateQuery = useLiveState(matchId, mode === 'live');
  const clock = useReplayClock();

  const timeline = timelineQuery.data;
  const live = stateQuery.data;

  const feed = useMemo<Omit<MatchFeed, 'askAt'>>(() => {
    const base = {
      info,
      mode,
      ballLevel,
      error: infoQuery.error ?? timelineQuery.error ?? stateQuery.error ?? null,
      refetch: () => {
        void infoQuery.refetch();
        if (ballLevel) void timelineQuery.refetch();
        if (mode === 'live') void stateQuery.refetch();
      },
    };
    const empty: Omit<MatchFeed, 'askAt'> = {
      ...base,
      isPending: true,
      board: null,
      tension: info?.tension ?? 0,
      tensionLabel: info?.tension_label ?? tensionLabel(0),
      winProb: 0.5,
      ball: null,
      balls: [],
      firstInnings: [],
      moments: [],
      latestMoment: null,
      nextMoment: null,
      stale: info?.stale ?? false,
      replay: null,
      ballIndex: undefined,
    };
    if (!info) return { ...empty, isPending: infoQuery.isPending };
    if (mode === 'upcoming') return { ...empty, isPending: false };

    if (mode === 'replay') {
      if (!timeline || timeline.balls.length === 0) return { ...empty, isPending: timelineQuery.isPending };
      const last = timeline.balls.length - 1;
      const position = clock.matchId === matchId ? Math.min(clock.position, last) : 0;
      const ball = timeline.balls[position];
      const moments = timeline.moments.filter((m) => m.i <= ball.i);
      const atEnd = position >= last;
      const replay: ReplayControls = {
        playing: clock.matchId === matchId && clock.playing && !atEnd,
        speed: clock.speed,
        jumps: clock.jumps,
        atEnd,
        toggle: clock.toggle,
        setSpeed: clock.setSpeed,
        jumpTo: (moment) => clock.seek(timeline.balls.findIndex((b) => b.i === moment.i)),
        restart: () => {
          clock.seek(0);
          if (!clock.playing) clock.toggle();
        },
      };
      return {
        ...base,
        isPending: false,
        board: boardFromBall(ball, info, atEnd),
        tension: ball.tension,
        tensionLabel: tensionLabel(ball.tension),
        winProb: ball.win_prob,
        ball,
        balls: timeline.balls.slice(0, position + 1),
        firstInnings: timeline.first_innings,
        moments,
        latestMoment: moments.at(-1) ?? null,
        nextMoment: timeline.moments.find((m) => m.i > ball.i) ?? null,
        stale: false,
        replay,
        ballIndex: ball.i,
      };
    }

    // Live: the polled state is the truth; the timeline (ball-level only) adds the strip and the worm.
    if (!live) return { ...empty, isPending: stateQuery.isPending };
    const ball = live.ball;
    const balls = ball && timeline ? timeline.balls.filter((b) => b.i <= ball.i) : [];
    const moments = timeline
      ? timeline.moments.filter((m) => !ball || m.i <= ball.i)
      : live.latest_moment
        ? [live.latest_moment]
        : [];
    return {
      ...base,
      isPending: false,
      board: {
        batting: live.batting,
        score: live.score,
        wickets: live.wickets,
        overs: live.overs,
        target: live.target,
        needed: live.needed,
        ballsLeft: live.balls_left,
        statusLine: live.status_line,
        result: live.finished ? live.status_line : null,
      },
      tension: live.tension,
      tensionLabel: live.tension_label,
      winProb: live.win_prob,
      ball,
      balls,
      firstInnings: timeline?.first_innings ?? [],
      moments,
      latestMoment: moments.at(-1) ?? live.latest_moment,
      nextMoment: null,
      stale: live.stale,
      replay: null,
      ballIndex: ball?.i,
    };
  }, [info, mode, ballLevel, timeline, live, clock, matchId, infoQuery, timelineQuery, stateQuery]);

  return useMemo<MatchFeed>(() => {
    const finalBall = feed.board?.result ? feed.ballIndex : undefined;
    return { ...feed, askAt: bucket(feed.ballIndex, feed.balls[0]?.i, finalBall) };
  }, [feed]);
}
