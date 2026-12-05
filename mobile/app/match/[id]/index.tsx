import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { ApiError } from '../../../src/api/client';
import { useMatchInfo } from '../../../src/api/queries';
import { StumpsIcon } from '../../../src/components/icons';
import { MatchOverview } from '../../../src/components/MatchOverview';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { SkeletonBlock } from '../../../src/components/Skeleton';
import { StateMessage } from '../../../src/components/StateMessage';
import { colors } from '../../../src/theme/colors';
import { radius, space } from '../../../src/theme/tokens';

export default function PulseTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: info, error, isPending, isRefetching, refetch } = useMatchInfo(id);

  let body;
  if (info) {
    body = <MatchOverview info={info} />;
  } else if (isPending) {
    body = (
      <View style={styles.skeleton} accessibilityLabel="Loading match" accessible>
        <SkeletonBlock width="100%" height={170} rounded={radius.card} />
        <SkeletonBlock width="100%" height={200} rounded={radius.card} />
      </View>
    );
  } else {
    const missing = error instanceof ApiError && error.status === 404;
    body = (
      <StateMessage
        icon={<StumpsIcon color={colors.tensionHigh} />}
        title={missing ? 'Match not found' : 'Could not load this match'}
        body={
          missing
            ? 'It may have finished or been removed. Pick another from the list.'
            : 'Check your connection and try again.'
        }
        action={missing ? undefined : { label: 'Try again', onPress: () => void refetch() }}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={colors.text}
          colors={[colors.tensionHigh]}
        />
      }
    >
      <OfflineBanner />
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
  skeleton: { gap: space.lg },
});
