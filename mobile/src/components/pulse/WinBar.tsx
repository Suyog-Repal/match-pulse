import { StyleSheet, Text, View } from 'react-native';

import type { Team } from '../../api/types';
import { colors, teamChartColors } from '../../theme/colors';
import { fonts, space, type } from '../../theme/tokens';

interface Props {
  teams: Team[];
  /** Team code of the side batting now; `winProb` is its chance. */
  batting: string;
  winProb: number;
}

/** Both teams' chance of winning right now, as one split bar. */
export function WinBar({ teams, batting, winProb }: Props) {
  const [left, right] = teams;
  if (!left || !right) return null;
  const [leftColor, rightColor] = teamChartColors(left.color, right.color);
  const leftChance = Math.round((left.code === batting ? winProb : 1 - winProb) * 100);
  const rightChance = 100 - leftChance;
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`Chance to win: ${left.name} ${leftChance}%, ${right.name} ${rightChance}%`}
    >
      <Text style={styles.label}>CHANCE TO WIN</Text>
      <View style={styles.names}>
        <Text style={[styles.team, { color: leftColor }]}>
          {left.code} {leftChance}%
        </Text>
        <Text style={[styles.team, { color: rightColor }]}>
          {rightChance}% {right.code}
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={{ flex: Math.max(leftChance, 1), backgroundColor: leftColor }} />
        <View style={styles.gap} />
        <View style={{ flex: Math.max(rightChance, 1), backgroundColor: rightColor }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: space.xs, paddingHorizontal: space.sm },
  label: { ...type.label, color: colors.muted, textAlign: 'center' },
  names: { flexDirection: 'row', justifyContent: 'space-between' },
  team: { ...type.number, fontFamily: fonts.scoreBold, fontSize: 20 },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden' },
  gap: { width: 2, backgroundColor: colors.background },
});
