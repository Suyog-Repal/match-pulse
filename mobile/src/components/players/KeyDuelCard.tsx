import { StyleSheet, Text, View } from 'react-native';

import type { KeyDuel, PlayerCard } from '../../api/types';
import { colors, withAlpha } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';

interface Props {
  duel: KeyDuel;
  /** The two players' cards, for photo and team colour. */
  batter?: PlayerCard;
  bowler?: PlayerCard;
}

/** The batter-bowler contest happening right now. */
export function KeyDuelCard({ duel, batter, bowler }: Props) {
  const summary = `${duel.runs} off ${duel.balls}${duel.dismissals ? `, ${duel.dismissals} out` : ''}`;
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`Key duel: ${duel.batter} against ${duel.bowler}, ${summary}. ${duel.insight}`}
    >
      <Text style={styles.label}>KEY DUEL</Text>
      <View style={styles.row}>
        <View style={styles.side}>
          <Avatar name={duel.batter} color={batter?.color ?? colors.border} photo={batter?.photo} size={56} />
          <Text style={styles.role}>BATTING</Text>
          <Text style={styles.name} numberOfLines={2}>
            {duel.batter}
          </Text>
        </View>
        <View style={styles.middle}>
          <Text style={styles.score}>
            {duel.runs}
            <Text style={styles.scoreSmall}>/{duel.balls}b</Text>
          </Text>
          <Text style={styles.vs}>vs</Text>
        </View>
        <View style={[styles.side, styles.right]}>
          <Avatar name={duel.bowler} color={bowler?.color ?? colors.border} photo={bowler?.photo} size={56} />
          <Text style={styles.role}>BOWLING</Text>
          <Text style={[styles.name, styles.rightText]} numberOfLines={2}>
            {duel.bowler}
          </Text>
        </View>
      </View>
      <Text style={styles.insight}>{duel.insight}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.tensionMid, 0.5),
    backgroundColor: withAlpha(colors.tensionMid, 0.07),
  },
  label: { ...type.label, color: colors.tensionMid },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  side: { flex: 1, gap: 4 },
  right: { alignItems: 'flex-end' },
  rightText: { textAlign: 'right' },
  role: { ...type.label, fontSize: 10, color: colors.muted },
  name: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  middle: { alignItems: 'center' },
  score: { ...type.number, fontFamily: fonts.scoreBold, fontSize: 30, color: colors.text },
  scoreSmall: { fontFamily: fonts.score, fontSize: 16, color: colors.muted },
  vs: { ...type.small, color: colors.muted },
  insight: { ...type.body, color: colors.text },
});
