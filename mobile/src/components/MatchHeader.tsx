import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MatchInfo } from '../api/types';
import { colors } from '../theme/colors';
import { TAP_TARGET, radius, space, type } from '../theme/tokens';
import { BackIcon } from './icons';
import { SkeletonBlock } from './Skeleton';
import { StatusBadge } from './StatusBadge';
import { TeamBadge } from './TeamBadge';

/** Top bar of every match tab: "Switch match" back to Home, the two teams and the status badge. */
export function MatchHeader({ info, loading }: { info: MatchInfo | undefined; loading: boolean }) {
  const switchMatch = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const [home, away] = info?.teams ?? [];
  return (
    <View style={styles.bar}>
      <Pressable
        onPress={switchMatch}
        accessibilityRole="button"
        accessibilityLabel="Switch match"
        accessibilityHint="Goes back to the match list"
        style={({ pressed }) => [styles.switch, pressed && { opacity: 0.7 }]}
      >
        <BackIcon size={18} />
        <Text style={styles.switchText}>Switch match</Text>
      </Pressable>
      {info && home && away ? (
        <View style={styles.teams} accessible accessibilityLabel={`${home.name} versus ${away.name}`}>
          <TeamBadge team={home} size={28} />
          <Text style={styles.codes}>
            {home.code} <Text style={styles.vs}>vs</Text> {away.code}
          </Text>
          <TeamBadge team={away} size={28} />
        </View>
      ) : (
        loading && <SkeletonBlock width={120} height={28} rounded={14} />
      )}
      <View style={styles.badge}>{info && <StatusBadge status={info.status} />}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.sm,
  },
  switch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: TAP_TARGET,
    paddingRight: space.sm,
    borderRadius: radius.chip,
  },
  switchText: { ...type.small, color: colors.text },
  teams: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  codes: { ...type.code, fontSize: 18, color: colors.text },
  vs: { ...type.label, color: colors.muted },
  badge: { minWidth: 72, alignItems: 'flex-end' },
});
