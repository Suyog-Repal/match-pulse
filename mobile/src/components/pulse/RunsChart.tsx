import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { BallState, Team } from '../../api/types';
import { INNINGS_BALLS, overPoints, oversFromBalls, type OverPoint } from '../../match/charts';
import { colors, teamChartColors } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';
import { Chip } from '../Chip';

const HEIGHT = 180;
const LEFT = 30;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 22;
const OVERS = 20;

type ChartMode = 'per-over' | 'total';

interface Side {
  team: Team;
  color: string;
  overs: OverPoint[];
  balls: BallState[];
}

interface Props {
  /** Batting first, then chasing. */
  first: Team;
  second: Team;
  firstInnings: BallState[];
  /** Chase balls the fan has reached. */
  chase: BallState[];
  target: number | null;
}

function scoreLine(side: Side): string {
  const last = side.balls.at(-1);
  if (!last) return 'yet to bat';
  const overs = oversFromBalls(INNINGS_BALLS - last.balls_left).replace(/\.0$/, '');
  return `${last.score}/${last.wickets} (${overs} ov)`;
}

/** A tidy top for the y axis: the next multiple of `step` at or above `value`. */
function ceilTo(value: number, step: number): number {
  return Math.max(step, Math.ceil(value / step) * step);
}

/**
 * How each side scored: runs in every over (bars) or the running total (lines), for both teams or one.
 * White dots mark wickets (white, so they show on every team colour). The chase is drawn only up to the fan's position.
 */
export function RunsChart({ first, second, firstInnings, chase, target }: Props) {
  const [width, setWidth] = useState(0);
  const [mode, setMode] = useState<ChartMode>('per-over');
  const [show, setShow] = useState<'both' | string>('both');
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const [firstColor, secondColor] = teamChartColors(first.color, second.color);
  const sides: Side[] = [
    { team: first, color: firstColor, overs: overPoints(firstInnings), balls: firstInnings },
    { team: second, color: secondColor, overs: overPoints(chase), balls: chase },
  ];
  const shown = sides.filter((s) => show === 'both' || s.team.code === show);

  const plotW = Math.max(width - LEFT - RIGHT, 1);
  const plotH = HEIGHT - TOP - BOTTOM;
  const slot = plotW / OVERS;
  const showTarget = mode === 'total' && target !== null && shown.some((s) => s.team.code === second.code);
  const peak =
    mode === 'per-over'
      ? Math.max(0, ...shown.flatMap((s) => s.overs.map((o) => o.runs)))
      : Math.max(showTarget && target ? target : 0, ...shown.flatMap((s) => s.overs.map((o) => o.total)));
  const top = mode === 'per-over' ? ceilTo(peak, 6) : ceilTo(peak, 40);
  const y = (value: number) => TOP + plotH * (1 - value / top);
  const ticks = [0, top / 2, top];

  const summary =
    `${mode === 'per-over' ? 'Runs in each over' : 'Running total by over'}. ` +
    shown.map((s) => `${s.team.name} ${scoreLine(s)}`).join('. ') +
    '.';

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        Runs
      </Text>
      <View style={styles.chips}>
        <Chip label="Per over" selected={mode === 'per-over'} onPress={() => setMode('per-over')} />
        <Chip label="Total" selected={mode === 'total'} onPress={() => setMode('total')} />
      </View>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Teams to show">
        <Chip label="Both teams" selected={show === 'both'} onPress={() => setShow('both')} />
        {sides.map((s) => (
          <Chip
            key={s.team.code}
            label={s.team.code}
            selected={show === s.team.code}
            onPress={() => setShow(s.team.code)}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {shown.map((s) => (
          <View key={s.team.code} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: s.color }]} />
            <Text style={styles.legendText}>
              {s.team.code} {scoreLine(s)}
            </Text>
          </View>
        ))}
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
            {ticks.map((t) => (
              <Line
                key={`grid-${t}`}
                x1={LEFT}
                x2={width - RIGHT}
                y1={y(t)}
                y2={y(t)}
                stroke={colors.border}
                strokeDasharray={t === 0 ? undefined : '3 6'}
              />
            ))}
            {ticks.map((t) => (
              <SvgText
                key={`tick-${t}`}
                x={LEFT - 6}
                y={y(t) + 4}
                fontSize={11}
                fill={colors.muted}
                textAnchor="end"
                fontFamily={fonts.medium}
              >
                {String(Math.round(t))}
              </SvgText>
            ))}
            {[5, 10, 15, 20].map((over) => (
              <SvgText
                key={`over-${over}`}
                x={LEFT + slot * (mode === 'per-over' ? over - 0.5 : over)}
                y={HEIGHT - 6}
                fontSize={11}
                fill={colors.muted}
                textAnchor={mode === 'total' && over === OVERS ? 'end' : 'middle'}
                fontFamily={fonts.medium}
              >
                {String(over)}
              </SvgText>
            ))}
            {showTarget && target !== null && (
              <Line
                x1={LEFT}
                x2={width - RIGHT}
                y1={y(target)}
                y2={y(target)}
                stroke={colors.tensionMid}
                strokeDasharray="6 4"
              />
            )}
            {mode === 'per-over'
              ? shown.map((s, k) => {
                  const barW = shown.length === 2 ? slot * 0.38 : slot * 0.62;
                  const offset = shown.length === 2 ? (k === 0 ? slot * 0.1 : slot * 0.52) : slot * 0.19;
                  return s.overs.map((o) => {
                    const bx = LEFT + slot * (o.over - 1) + offset;
                    return (
                      <OverBar
                        key={`${s.team.code}-${o.over}`}
                        x={bx}
                        w={barW}
                        top={y(o.runs)}
                        base={y(0)}
                        color={s.color}
                        wickets={o.wickets}
                      />
                    );
                  });
                })
              : shown.map((s) => {
                  // An over still in progress ends at the latest ball, not at the end of the over.
                  const bowledOvers = (INNINGS_BALLS - (s.balls.at(-1)?.balls_left ?? INNINGS_BALLS)) / 6;
                  const pts = [
                    { over: 0, total: 0, wickets: 0 },
                    ...s.overs.map((o) => ({ ...o, over: Math.min(o.over, bowledOvers) })),
                  ];
                  const px = (over: number) => LEFT + slot * over;
                  const d = pts
                    .map((o, k) => `${k === 0 ? 'M' : 'L'} ${px(o.over).toFixed(1)} ${y(o.total).toFixed(1)}`)
                    .join(' ');
                  return (
                    <TotalLine
                      key={s.team.code}
                      d={d}
                      color={s.color}
                      wickets={pts
                        .filter((o) => o.wickets > 0)
                        .map((o) => ({ cx: px(o.over), cy: y(o.total) }))}
                    />
                  );
                })}
          </Svg>
        )}
      </View>
      <Text style={styles.note}>
        {mode === 'per-over' ? 'Each bar is one over. ' : 'Total runs after each over. '}
        White dots are wickets.{showTarget ? ' The dashed line is the target.' : ''}
      </Text>
    </View>
  );
}

function OverBar({
  x,
  w,
  top,
  base,
  color,
  wickets,
}: {
  x: number;
  w: number;
  top: number;
  base: number;
  color: string;
  wickets: number;
}) {
  return (
    <>
      <Rect x={x} y={top} width={w} height={Math.max(base - top, 1)} fill={color} rx={1.5} />
      {Array.from({ length: wickets }, (_, k) => (
        <Circle
          key={k}
          cx={x + w / 2}
          cy={top - 6 - k * 8}
          r={3.5}
          fill={colors.text}
          stroke={colors.surface}
          strokeWidth={1}
        />
      ))}
    </>
  );
}

function TotalLine({
  d,
  color,
  wickets,
}: {
  d: string;
  color: string;
  wickets: { cx: number; cy: number }[];
}) {
  return (
    <>
      <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      {wickets.map((w) => (
        <Circle
          key={`${w.cx}`}
          cx={w.cx}
          cy={w.cy}
          r={4}
          fill={colors.text}
          stroke={colors.surface}
          strokeWidth={1.5}
        />
      ))}
    </>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { ...type.small, color: colors.text },
  chart: { height: HEIGHT },
  note: { ...type.small, fontSize: 12, color: colors.muted },
});
