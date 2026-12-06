import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { ClipPath, Defs, Line, Path, Rect } from 'react-native-svg';

import type { BallState, Team } from '../../api/types';
import { INNINGS_BALLS, winPoints } from '../../match/charts';
import { colors, teamChartColors, withAlpha } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';

const HEIGHT = 150;
const PAD = 8;

interface Props {
  /** Batting first, then chasing. */
  first: Team;
  second: Team;
  firstInnings: BallState[];
  /** Chase balls the fan has reached. */
  chase: BallState[];
}

/**
 * Both teams' chance of winning across the match: above the middle line the side batting first is ahead,
 * below it the chasing side is. X spans both full innings, so the length of the line never hints at the end.
 */
export function WinChart({ first, second, firstInnings, chase }: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const [firstColor, secondColor] = teamChartColors(first.color, second.color);
  const points = winPoints(firstInnings, chase);
  const last = points.at(-1);

  const x = (balls: number) => PAD + ((width - PAD * 2) * balls) / (INNINGS_BALLS * 2);
  const y = (chance: number) => PAD + (HEIGHT - PAD * 2) * (1 - chance);
  const mid = y(0.5);
  const line = points.map((p, k) => `${k === 0 ? 'M' : 'L'} ${x(p.x).toFixed(1)} ${y(p.first).toFixed(1)}`);
  const area =
    last && points.length > 1
      ? `M ${x(points[0].x).toFixed(1)} ${mid} ${line.join(' ').replace(/^M/, 'L')} L ${x(last.x).toFixed(1)} ${mid} Z`
      : '';
  const firstNow = last ? Math.round(last.first * 100) : 50;
  const summary =
    `Chance to win across the match. ${first.name} batted first and ${second.name} are chasing. ` +
    `Now ${first.code} ${firstNow}%, ${second.code} ${100 - firstNow}%.`;

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        How the chances moved
      </Text>
      <View style={styles.legend}>
        <Text style={[styles.key, { color: firstColor }]}>▲ {first.code} ahead</Text>
        <Text style={[styles.key, { color: secondColor }]}>▼ {second.code} ahead</Text>
      </View>
      <View
        style={styles.chart}
        onLayout={onLayout}
        accessible
        accessibilityRole="image"
        accessibilityLabel={summary}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <ClipPath id="above">
                <Rect x={0} y={0} width={width} height={mid} />
              </ClipPath>
              <ClipPath id="below">
                <Rect x={0} y={mid} width={width} height={HEIGHT - mid} />
              </ClipPath>
            </Defs>
            <Rect
              x={PAD}
              y={PAD}
              width={width - PAD * 2}
              height={mid - PAD}
              fill={withAlpha(firstColor, 0.06)}
            />
            <Rect
              x={PAD}
              y={mid}
              width={width - PAD * 2}
              height={HEIGHT - PAD - mid}
              fill={withAlpha(secondColor, 0.06)}
            />
            {area !== '' && (
              <>
                <Path d={area} fill={withAlpha(firstColor, 0.45)} clipPath="url(#above)" />
                <Path d={area} fill={withAlpha(secondColor, 0.45)} clipPath="url(#below)" />
              </>
            )}
            <Line x1={PAD} x2={width - PAD} y1={mid} y2={mid} stroke={colors.border} strokeDasharray="4 6" />
            <Line
              x1={x(INNINGS_BALLS)}
              x2={x(INNINGS_BALLS)}
              y1={PAD}
              y2={HEIGHT - PAD}
              stroke={withAlpha(colors.muted, 0.5)}
            />
            <Path
              d={line.join(' ')}
              stroke={colors.text}
              strokeWidth={2}
              fill="none"
              strokeLinejoin="round"
            />
          </Svg>
        )}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{first.code} batting</Text>
        <Text style={styles.axisText}>{second.code} chasing</Text>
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
    padding: space.lg,
    gap: space.sm,
  },
  title: { ...type.bodyStrong, color: colors.text },
  legend: { flexDirection: 'row', gap: space.lg },
  key: { ...type.small, fontFamily: fonts.semibold },
  chart: { height: HEIGHT },
  axis: { flexDirection: 'row', justifyContent: 'space-around' },
  axisText: { ...type.small, fontSize: 11, color: colors.muted },
});
