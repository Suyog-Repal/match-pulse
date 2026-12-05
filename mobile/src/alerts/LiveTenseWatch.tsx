import type { MatchSummary } from '../api/types';
import { useTenseAlert } from './notify';

/** Watches one live match from the Home list (refreshed every 30 s) for a rise past 70. Renders nothing. */
export function LiveTenseWatch({ match }: { match: MatchSummary }) {
  const [home, away] = match.teams;
  useTenseAlert(
    match.id,
    match.tension,
    home && away ? `${home.code} vs ${away.code} is getting tense` : 'A match is getting tense',
    match.status_line,
  );
  return null;
}
