import { useEffect } from 'react';

import { useMatchInfo, useTimeline } from '../api/queries';
import { BASE_BALL_MS, useReplayClock } from './replayClock';

/**
 * Drives the replay clock while a match is open. Mounted once in the match layout, so switching tabs
 * never starts a second clock or loses the fan's place. Renders nothing.
 */
export function ReplayTicker({ matchId }: { matchId: string }) {
  const { data: info } = useMatchInfo(matchId);
  const isReplay = info?.status === 'replay' && info.capabilities.ball_by_ball;
  const { data: timeline } = useTimeline(matchId, Boolean(isReplay), false);
  const open = useReplayClock((s) => s.open);
  const playing = useReplayClock((s) => s.playing && s.matchId === matchId);
  const speed = useReplayClock((s) => s.speed);
  const tick = useReplayClock((s) => s.tick);
  const lastPosition = (timeline?.balls.length ?? 0) - 1;

  useEffect(() => {
    if (isReplay) open(matchId);
  }, [isReplay, matchId, open]);

  useEffect(() => {
    if (!isReplay || !playing || lastPosition < 0) return;
    const timer = setInterval(() => tick(lastPosition), BASE_BALL_MS / speed);
    return () => clearInterval(timer);
  }, [isReplay, playing, speed, lastPosition, tick]);

  return null;
}
