import { create } from 'zustand';

export const SPEEDS = [1, 3, 10] as const;
export type Speed = (typeof SPEEDS)[number];
/** About one ball every 1.2 seconds at 1x. */
export const BASE_BALL_MS = 1200;

interface ReplayClock {
  matchId: string | null;
  /** Position in the timeline's ball list (not the global ball index). */
  position: number;
  playing: boolean;
  speed: Speed;
  /** Bumped on jumps, so effects can tell a jump from a ball being bowled. */
  jumps: number;
  open: (matchId: string) => void;
  tick: (lastPosition: number) => void;
  toggle: () => void;
  setSpeed: (speed: Speed) => void;
  seek: (position: number) => void;
}

/**
 * One clock per open match, shared by every tab so they always agree on "now".
 * Reopening the same match keeps the fan's place; opening another starts from the first chase ball.
 */
export const useReplayClock = create<ReplayClock>()((set, get) => ({
  matchId: null,
  position: 0,
  playing: true,
  speed: 1,
  jumps: 0,
  open: (matchId) => {
    if (get().matchId !== matchId) set({ matchId, position: 0, playing: true, speed: 1, jumps: 0 });
  },
  tick: (lastPosition) => {
    const { position } = get();
    if (position >= lastPosition) set({ playing: false });
    else set({ position: position + 1, playing: position + 1 < lastPosition });
  },
  toggle: () => set({ playing: !get().playing }),
  setSpeed: (speed) => set({ speed }),
  seek: (position) => set({ position: Math.max(0, position), jumps: get().jumps + 1 }),
}));
