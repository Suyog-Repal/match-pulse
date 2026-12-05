import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '../theme/colors';
import { duration, radius, space } from '../theme/tokens';

/** Shimmering placeholder block. Holds the final layout's size so nothing jumps when data arrives. */
export function SkeletonBlock({
  width,
  height,
  rounded = 8,
}: {
  width: DimensionValue;
  height: number;
  rounded?: number;
}) {
  const reduceMotion = useReducedMotion();
  const shimmer = useSharedValue(0.55);
  useEffect(() => {
    if (reduceMotion) return;
    shimmer.value = withRepeat(
      withTiming(1, { duration: duration.slow * 1.4, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => cancelAnimation(shimmer);
  }, [reduceMotion, shimmer]);
  const style = useAnimatedStyle(() => ({ opacity: shimmer.value }));
  return (
    <Animated.View
      style={[{ width, height, borderRadius: rounded, backgroundColor: colors.surfaceRaised }, style]}
    />
  );
}

/** Same footprint as MatchCard. */
export function MatchCardSkeleton({ width, heroHeight = 120 }: { width?: number; heroHeight?: number }) {
  return (
    <View style={[styles.card, width ? { width } : null]} accessibilityLabel="Loading match" accessible>
      <SkeletonBlock width="100%" height={heroHeight} rounded={0} />
      <View style={styles.body}>
        <SkeletonBlock width="55%" height={12} />
        <SkeletonBlock width="70%" height={16} />
        <SkeletonBlock width="62%" height={16} />
        <SkeletonBlock width="80%" height={16} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  body: { padding: space.lg, gap: 10 },
});
