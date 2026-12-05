import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';

import type { BallState } from '../../api/types';
import { colors, withAlpha } from '../../theme/colors';
import { radius, space, type } from '../../theme/tokens';

const DOT = 36;

function describe(ball: BallState): string {
  switch (ball.event) {
    case 'W':
      return 'wicket';
    case 'dot':
      return 'dot ball';
    case 'wd':
      return `wide${ball.runs > 1 ? `, ${ball.runs} runs` : ''}`;
    case 'nb':
      return `no ball, ${ball.runs} runs`;
    case '4':
      return 'four';
    case '6':
      return 'six';
    default:
      return `${ball.runs} run${ball.runs === 1 ? '' : 's'}`;
  }
}

const BallDot = memo(function BallDot({ ball, animate }: { ball: BallState; animate: boolean }) {
  const extra = ball.event === 'wd' || ball.event === 'nb';
  let body;
  if (extra) {
    body = (
      <View style={styles.pill}>
        <Text style={styles.pillText}>{ball.event}</Text>
      </View>
    );
  } else if (ball.event === 'dot') {
    body = <View style={[styles.dot, styles.ring]} />;
  } else {
    const fill =
      ball.event === 'W'
        ? colors.ballRed
        : ball.event === '4'
          ? colors.info
          : ball.event === '6'
            ? colors.tensionLow
            : colors.surfaceRaised;
    body = (
      <View style={[styles.dot, { backgroundColor: fill }]}>
        {ball.event === '6' && <View style={styles.burst} />}
        <Text
          style={[styles.dotText, { color: fill === colors.surfaceRaised ? colors.text : colors.onLight }]}
        >
          {ball.event === 'W' ? 'W' : ball.runs}
        </Text>
      </View>
    );
  }
  return (
    <Animated.View entering={animate ? ZoomIn.springify().duration(300) : undefined} style={styles.slot}>
      {body}
    </Animated.View>
  );
});

/** "This over": the current over's balls like a scorecard, newest popping in. */
export function OverStrip({ balls, current }: { balls: BallState[]; current: BallState }) {
  const reduceMotion = useReducedMotion();
  const over = balls.filter((b) => b.over_no === current.over_no);
  const legal = over.filter((b) => b.event !== 'wd' && b.event !== 'nb').length;
  const runs = over.reduce((sum, b) => sum + b.runs, 0);
  const label = `This over, over ${current.over_no + 1}: ${over.map(describe).join(', ')}. ${runs} runs so far.`;
  return (
    <View style={styles.card} accessible accessibilityLabel={label}>
      <View style={styles.head}>
        <Text style={styles.title}>This over</Text>
        <Text style={styles.runs}>
          Over {current.over_no + 1} · {runs} run{runs === 1 ? '' : 's'}
        </Text>
      </View>
      <View style={styles.row}>
        {over.map((ball) => (
          <BallDot key={ball.i} ball={ball} animate={!reduceMotion} />
        ))}
        {Array.from({ length: Math.max(0, 6 - legal) }, (_, k) => (
          <View key={`empty-${k}`} style={styles.slot}>
            <View style={[styles.dot, styles.pending]} />
          </View>
        ))}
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
    gap: space.md,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { ...type.bodyStrong, color: colors.text },
  runs: { ...type.small, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  slot: { minWidth: DOT, height: DOT, alignItems: 'center', justifyContent: 'center' },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { borderWidth: 2, borderColor: colors.muted },
  pending: { borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  dotText: { ...type.number, fontSize: 18 },
  burst: {
    position: 'absolute',
    width: DOT + 10,
    height: DOT + 10,
    borderRadius: (DOT + 10) / 2,
    borderWidth: 2,
    borderColor: withAlpha(colors.tensionLow, 0.45),
  },
  pill: {
    paddingHorizontal: 8,
    height: 22,
    borderRadius: radius.chip,
    backgroundColor: withAlpha(colors.tensionMid, 0.2),
    borderWidth: 1,
    borderColor: colors.tensionMid,
    justifyContent: 'center',
  },
  pillText: { ...type.label, color: colors.tensionMid },
});
