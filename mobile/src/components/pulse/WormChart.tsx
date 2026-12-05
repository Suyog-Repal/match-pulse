import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type HostInstance,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import type { BallState, Language, Moment } from '../../api/types';
import { MOMENT_LABELS, alertText, legalBalls } from '../../match/format';
import { colors, tensionColor, withAlpha } from '../../theme/colors';
import { radius, space, type } from '../../theme/tokens';

const HEIGHT = 140;
const PAD = 10;
const OVERS_BALLS = 120;
/** A tap selects the nearest marker within this distance; close markers stay individually reachable. */
const MARKER_REACH = 32;

interface Props {
  balls: BallState[];
  moments: Moment[];
  language: Language;
}

/** Tension across the chase so far. X spans all 20 overs, so the chart never hints at how a match ends. */
export function WormChart({ balls, moments, language }: Props) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const chartRef = useRef<HostInstance>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const x = (legal: number) => PAD + ((width - PAD * 2) * Math.min(legal, OVERS_BALLS)) / OVERS_BALLS;
  const y = (tension: number) => PAD + ((HEIGHT - PAD * 2) * (100 - tension)) / 100;

  const path =
    width === 0
      ? ''
      : balls
          .map(
            (b, k) =>
              `${k === 0 ? 'M' : 'L'} ${x(OVERS_BALLS - b.balls_left).toFixed(1)} ${y(b.tension).toFixed(1)}`,
          )
          .join(' ');

  const last = balls.at(-1);
  const peak = balls.reduce<BallState | null>((p, b) => (!p || b.tension > p.tension ? b : p), null);
  const summary = last
    ? `Tension chart for the chase so far. Now ${Math.round(last.tension)} after ${last.over} overs` +
      (peak ? `, peak ${Math.round(peak.tension)} in over ${peak.over}` : '') +
      `. ${moments.length} big moment${moments.length === 1 ? '' : 's'} marked.`
    : 'Tension chart: the chase has not started.';
  const chosen = moments.find((m) => m.i === selected) ?? null;

  const onPress = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    chartRef.current?.measureInWindow((left, top) => {
      let best: Moment | null = null;
      let bestDistance = MARKER_REACH;
      for (const m of moments) {
        const distance = Math.hypot(
          x(legalBalls(m.over)) - (pageX - left),
          y(m.tension_after) - (pageY - top),
        );
        if (distance < bestDistance) {
          best = m;
          bestDistance = distance;
        }
      }
      if (best) setSelected(best.i === selected ? null : best.i);
    });
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          Tension so far
        </Text>
        <Text style={styles.hint}>Tap a marker</Text>
      </View>
      {/* Screen readers get the summary here; every moment is also listed as text in Key moments. */}
      <Pressable
        ref={chartRef}
        onLayout={onLayout}
        onPress={onPress}
        style={styles.chart}
        accessible
        accessibilityRole="image"
        accessibilityLabel={summary}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="worm" x1="0" y1="0" x2="0" y2={HEIGHT} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={colors.tensionHigh} />
                <Stop offset="0.45" stopColor={colors.tensionMid} />
                <Stop offset="1" stopColor={colors.tensionLow} />
              </LinearGradient>
            </Defs>
            {[40, 70].map((band) => (
              <Line
                key={band}
                x1={PAD}
                x2={width - PAD}
                y1={y(band)}
                y2={y(band)}
                stroke={colors.border}
                strokeDasharray="4 6"
              />
            ))}
            {[6, 15].map((over) => (
              <Line
                key={over}
                x1={x(over * 6)}
                x2={x(over * 6)}
                y1={PAD}
                y2={HEIGHT - PAD}
                stroke={withAlpha(colors.border, 0.6)}
              />
            ))}
            <Path d={path} stroke="url(#worm)" strokeWidth={3} fill="none" strokeLinejoin="round" />
            {moments.map((m) => (
              <Circle
                key={m.i}
                cx={x(legalBalls(m.over))}
                cy={y(m.tension_after)}
                r={m.i === selected ? 7 : 5}
                fill={tensionColor(m.tension_after)}
                stroke={colors.background}
                strokeWidth={2}
              />
            ))}
          </Svg>
        )}
      </Pressable>
      <View style={styles.axis}>
        <Text style={styles.axisText}>Over 1</Text>
        <Text style={styles.axisText}>Powerplay ends 6</Text>
        <Text style={styles.axisText}>Over 20</Text>
      </View>
      {chosen && (
        <View style={styles.detail} accessibilityLiveRegion="polite">
          <Text style={styles.detailHead}>
            {MOMENT_LABELS[chosen.kind]} · Over {chosen.over}
          </Text>
          <Text style={styles.detailText}>{alertText(chosen, language)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { ...type.bodyStrong, color: colors.text },
  hint: { ...type.small, color: colors.muted },
  chart: { height: HEIGHT },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { ...type.small, fontSize: 11, color: colors.muted },
  detail: {
    marginTop: space.xs,
    padding: space.md,
    borderRadius: radius.small,
    backgroundColor: colors.surfaceRaised,
    gap: 2,
  },
  detailHead: { ...type.label, color: colors.muted },
  detailText: { ...type.body, color: colors.text },
});
