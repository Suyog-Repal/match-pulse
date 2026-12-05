import { createContext, useContext } from 'react';

/**
 * The match id from the [id] layout. Tab screens read it here rather than from their own route params,
 * which are empty after a tab press on some platforms.
 */
export const MatchIdContext = createContext<string | null>(null);

export function useMatchId(): string {
  const id = useContext(MatchIdContext);
  if (id === null) throw new Error('useMatchId must be used inside the match layout');
  return id;
}
