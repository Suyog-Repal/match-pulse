import NetInfo from '@react-native-community/netinfo';
import { QueryClient, focusManager, onlineManager, useQuery } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError, api } from './client';
import type { MatchSummary } from './types';

const LIVE_REFRESH_MS = 30_000;

export const LIVE_POLL_MS = 25_000;

export const queryKeys = {
  matches: ['matches'] as const,
  match: (id: string) => ['match', id] as const,
  timeline: (id: string) => ['timeline', id] as const,
  state: (id: string) => ['state', id] as const,
};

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
