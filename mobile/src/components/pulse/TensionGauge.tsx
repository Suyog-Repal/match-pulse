import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { colors, tensionColor } from '../../theme/colors';
import { duration, type } from '../../theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const WIDTH = 260;
const STROKE = 18;
const RADIUS = (WIDTH - STROKE) / 2 - 4;
const CX = WIDTH / 2;
const CY = RADIUS + STROKE / 2 + 4;
const HEIGHT = CY + STROKE / 2 + 4;
const ARC = `M ${CX - RADIUS} ${CY} A ${RADIUS} ${RADIUS} 0 0 1 ${CX + RADIUS} ${CY}`;
const LENGTH = Math.PI * RADIUS;
const GOLD = '#F5C451';

interface Props {
  tension: number;
  label: string;
  /** Ball index of the latest match-deciding moment reached (-1 for none); a new one adds a gold shimmer. */
  shimmerKey: number;
}

/** Semicircle Tension Meter: green-amber-red arc, springing to the new value in about 600 ms. */
export function TensionGauge({ tension, label, shimmerKey }: Props) {
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(tension);
  const glow = useSharedValue(0);
  const shimmer = useSharedValue(0);
  const hot = tension >= 70;

  useEffect(() => {
    value.value = reduceMotion
      ? tension
      : withSpring(tension, { duration: duration.slow, dampingRatio: 0.85 });
  }, [tension, reduceMotion, value]);

  useEffect(() => {
    if (!hot) {
      glow.value = withTiming(0, { duration: duration.base });
      return;
    }
    if (reduceMotion) {
      glow.value = 0.6;
      return;
    }
    glow.value = withRepeat(
      withTiming(0.9, { duration: duration.slow * 2, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(glow);
  }, [hot, reduceMotion, glow]);

  const lastShimmer = useRef(shimmerKey);
  useEffect(() => {
    const reached = shimmerKey > lastShimmer.current;
    lastShimmer.current = shimmerKey;
    if (!reached || reduceMotion) return;
    shimmer.value = withSequence(
      withTiming(1, { duration: duration.base }),
      withTiming(0, { duration: duration.base + duration.fast }),
    );
  }, [shimmerKey, reduceMotion, shimmer]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - Math.max(0, Math.min(100, value.value)) / 100),
  }));
  const knobProps = useAnimatedProps(() => {
    const angle = (Math.PI * Math.max(0, Math.min(100, value.value))) / 100;
    return { cx: CX - RADIUS * Math.cos(angle), cy: CY - RADIUS * Math.sin(angle) };
  });
  const shimmerProps = useAnimatedProps(() => ({ strokeOpacity: shimmer.value }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  const rounded = Math.round(tension);
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Tension meter: ${rounded} out of 100, ${label}`}
      accessibilityValue={{ min: 0, max: 100, now: rounded }}
    >
      <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none">
        <Svg width={WIDTH + 80} height={HEIGHT + 60}>
          <Defs>
            <RadialGradient id="gaugeGlow" cx="50%" cy="70%" r="50%">
              <Stop offset="0" stopColor={colors.tensionHigh} stopOpacity={0.35} />
              <Stop offset="1" stopColor={colors.tensionHigh} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle
            cx={(WIDTH + 80) / 2}
            cy={(HEIGHT + 60) * 0.7}
            r={(WIDTH + 80) / 2}
            fill="url(#gaugeGlow)"
          />
        </Svg>
      </Animated.View>
      <Svg width={WIDTH} height={HEIGHT}>
        <Defs>
          <LinearGradient id="arc" x1="0" y1="0" x2={WIDTH} y2="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.tensionLow} />
            <Stop offset="0.5" stopColor={colors.tensionMid} />
            <Stop offset="1" stopColor={colors.tensionHigh} />
          </LinearGradient>
        </Defs>
        <Path d={ARC} stroke={colors.border} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
        <AnimatedPath
          d={ARC}
          stroke="url(#arc)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${LENGTH} ${LENGTH}`}
          animatedProps={arcProps}
        />
        <AnimatedPath
          d={ARC}
          stroke={GOLD}
          strokeWidth={STROKE + 4}
          strokeLinecap="round"
          fill="none"
          animatedProps={shimmerProps}
        />
        <AnimatedCircle r={STROKE / 2 + 3} fill={colors.text} animatedProps={knobProps} />
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text style={[styles.value, { color: tensionColor(tension) }]}>{rounded}</Text>
        <Text style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: WIDTH, height: HEIGHT + 34, alignItems: 'center', alignSelf: 'center' },
  glow: { position: 'absolute', top: -40, left: -40 },
  center: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  value: { ...type.number, fontSize: 64, lineHeight: 66 },
  label: { ...type.bodyStrong, color: colors.muted },
});
