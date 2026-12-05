import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { MatchStatus } from '../api/types';
import { colors } from '../theme/colors';
import { duration, radius, type } from '../theme/tokens';

const LABELS: Record<MatchStatus, string> = { live: 'LIVE', replay: 'REPLAY', upcoming: 'UPCOMING' };

/** White pill with a pulsing red dot for live matches (a still dot when reduce motion is on). */
export function StatusBadge({ status }: { status: MatchStatus }) {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (status !== 'live' || reduceMotion) return;
    pulse.value = withRepeat(
      withTiming(0.25, { duration: duration.slow * 1.5, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [status, reduceMotion, pulse]);

  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <View style={styles.badge}>
      {status !== 'upcoming' && (
        <Animated.View
          style={[
            styles.dot,
            { backgroundColor: status === 'live' ? colors.ballRed : colors.muted },
            dotStyle,
          ]}
        />
      )}
      <Text style={styles.text}>{LABELS[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  text: { ...type.label, color: colors.onLight },
});
