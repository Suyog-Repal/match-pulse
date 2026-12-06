import NetInfo from '@react-native-community/netinfo';
import { QueryClient, focusManager, keepPreviousData, onlineManager, useQuery } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError, api } from './client';
import type { Language, MatchSummary, Tone } from './types';

const LIVE_REFRESH_MS = 30_000;

export const LIVE_POLL_MS = 25_000;

export const queryKeys = {
  matches: ['matches'] as const,
  match: (id: string) => ['match', id] as const,
  timeline: (id: string) => ['timeline', id] as const,
  state: (id: string) => ['state', id] as const,
  players: (id: string, position: number | undefined) => ['players', id, position ?? 'now'] as const,
  catchup: (id: string, position: number | undefined, language: Language, tone: Tone) =>
    ['catchup', id, position ?? 'now', language, tone] as const,
};

/**
 * The backend caches AI answers per 6-ball bucket counted from the chase's first ball (ball indexes span
 * both innings, so rounding the raw index could land in the first innings). Same bucket, same answer.
 */
export function bucket(
  ballIndex: number | undefined,
  chaseStart: number | undefined,
  /** The match's last ball once it is over: never rounded, since the result is no longer a spoiler. */
  finalBall?: number,
): number | undefined {
  if (ballIndex === undefined) return undefined;
  if (finalBall !== undefined && ballIndex >= finalBall) return ballIndex;
  const start = chaseStart ?? 0;
  return start + Math.floor(Math.max(ballIndex - start, 0) / 6) * 6;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 10 * 60_000,
      retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 2,
    },
  },
});

/** Refetch when the app comes back to the foreground or the connection returns (React Native has no window events). */
export function connectQueryLifecycle(): () => void {
  const unsubscribeNet = NetInfo.addEventListener((state) => {
    onlineManager.setOnline(state.isConnected !== false);
  });
  const appState = AppState.addEventListener('change', (status) => {
    if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
  });
  return () => {
    unsubscribeNet();
    appState.remove();
  };
}

export function useMatches() {
  return useQuery({
    queryKey: queryKeys.matches,
    queryFn: () => api.matches(),
    refetchInterval: (query) =>
      (query.state.data ?? []).some((m: MatchSummary) => m.status === 'live') ? LIVE_REFRESH_MS : false,
  });
}

export function useMatchInfo(id: string) {
  return useQuery({ queryKey: queryKeys.match(id), queryFn: () => api.match(id), staleTime: 60_000 });
}

/** Ball-by-ball timeline. A replay never changes, so it is downloaded once; a live one is re-polled. */
export function useTimeline(id: string, enabled: boolean, live: boolean) {
  return useQuery({
    queryKey: queryKeys.timeline(id),
    queryFn: () => api.timeline(id),
    enabled,
    staleTime: live ? LIVE_POLL_MS : Infinity,
    refetchInterval: live ? LIVE_POLL_MS : false,
  });
}

/** Player cards at the fan's position, refreshed once an over; the old cards stay up while it loads. */
export function usePlayers(id: string, position: number | undefined, enabled: boolean, live: boolean) {
  return useQuery({
    queryKey: queryKeys.players(id, position),
    queryFn: () => api.players(id, position),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: live ? LIVE_POLL_MS : Infinity,
    refetchInterval: live ? 60_000 : false,
  });
}

/** The 20-second brief at a fixed position: it only regenerates when the fan asks or changes language/tone. */
export function useCatchup(
  id: string,
  position: number | undefined,
  language: Language,
  tone: Tone,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.catchup(id, position, language, tone),
    queryFn: () => api.catchup({ match_id: id, ball_index: position, language, tone }),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
}

/** Live state, polled every 25 seconds while the match is on. */
export function useLiveState(id: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.state(id),
    queryFn: () => api.state(id),
    enabled,
    staleTime: LIVE_POLL_MS - 5_000,
    refetchInterval: (query) => (query.state.data?.finished ? false : LIVE_POLL_MS),
  });
}
