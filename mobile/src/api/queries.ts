import NetInfo from '@react-native-community/netinfo';
import { QueryClient, focusManager, onlineManager, useQuery } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError, api } from './client';
import type { MatchSummary } from './types';

const LIVE_REFRESH_MS = 30_000;

export const queryKeys = {
  matches: ['matches'] as const,
  match: (id: string) => ['match', id] as const,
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
