import * as Haptics from 'expo-haptics';
import { useEffect, useRef, type RefObject } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { BallState } from '../../api/types';
import { colors } from '../../theme/colors';
import { duration } from '../../theme/tokens';

interface Props {
  ball: BallState | null;
  /** The replay clock's jump counter: a ball reached by jumping is not celebrated. */
  jumps: number;
  haptics: boolean;
}

type Seen = RefObject<{ i: number; jumps: number }>;

/** True when this ball was just bowled: not the first render, not a rewind, not a jump. */
function justBowled(seen: Seen, ballIndex: number, jumps: number): boolean {
  const previous = seen.current;
  seen.current = { i: ballIndex, jumps };
  return ballIndex > previous.i && jumps === previous.jumps;
}

function buzz(kind: 'six' | 'wicket') {
  if (Platform.OS === 'web') return;
  if (kind === 'wicket') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

/** Green radial burst behind the gauge on a six (under 800 ms). */
export function SixBurst({ ball, jumps, haptics }: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(0.3);
  const opacity = useSharedValue(0);
  const ballIndex = ball?.i ?? -1;
  const isSix = ball?.event === '6';
  const seen = useRef({ i: ballIndex, jumps });

  useEffect(() => {
    if (!justBowled(seen, ballIndex, jumps) || !isSix) return;
    if (haptics) buzz('six');
    if (reduceMotion) return;
    scale.value = 0.3;
    scale.value = withTiming(1.6, { duration: duration.slow });
    opacity.value = withSequence(
      withTiming(0.55, { duration: duration.fast }),
      withTiming(0, { duration: duration.slow - duration.fast }),
    );
  }, [ballIndex, jumps, isSix, haptics, reduceMotion, scale, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.burst, style]} />;
}

/** Red flash around the screen edge on a wicket (under 800 ms). */
export function WicketFlash({ ball, jumps, haptics }: Props) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  const ballIndex = ball?.i ?? -1;
  const isWicket = ball?.event === 'W';
  const seen = useRef({ i: ballIndex, jumps });

  useEffect(() => {
    if (!justBowled(seen, ballIndex, jumps) || !isWicket) return;
    if (haptics) buzz('wicket');
    if (reduceMotion) return;
    opacity.value = withSequence(
      withTiming(1, { duration: duration.fast }),
      withTiming(0, { duration: duration.slow }),
    );
  }, [ballIndex, jumps, isWicket, haptics, reduceMotion, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View pointerEvents="none" style={[styles.flash, style]} />;
}

const styles = StyleSheet.create({
  burst: {
    position: 'absolute',
    alignSelf: 'center',
    top: 10,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: colors.tensionLow,
  },
  flash: {
    position: 'absolute',
    inset: 0,
    borderWidth: 6,
    borderColor: colors.ballRed,
    zIndex: 20,
  },
});
