import { StyleSheet, View } from 'react-native';

import { ApiError } from '../api/client';
import { colors } from '../theme/colors';
import { space } from '../theme/tokens';
import { StumpsIcon } from './icons';
import { OfflineBanner } from './OfflineBanner';
import { StateMessage } from './StateMessage';

/** The match itself could not be loaded: shared by every match tab. */
export function MatchLoadError({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const missing = error instanceof ApiError && error.status === 404;
  return (
    <View style={styles.content}>
      <OfflineBanner />
      <StateMessage
        icon={<StumpsIcon color={colors.tensionHigh} />}
        title={missing ? 'Match not found' : 'Could not load this match'}
        body={
          missing
            ? 'It may have finished or been removed. Pick another from the list.'
            : 'Check your connection and try again.'
        }
        action={missing ? undefined : { label: 'Try again', onPress: onRetry }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
});
