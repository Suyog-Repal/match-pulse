import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { PlayerCard, Team } from '../../api/types';
import { battingShort, bowled, bowlingShort, figuresSentence } from '../../match/playerFormat';
import { colors } from '../../theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';

export interface InningsCard {
  team: Team;
  /** "159/7 (20 ov)". */
  score: string;
  batters: PlayerCard[];
  bowlers: PlayerCard[];
}

const TOP = 3;

/** Best batters of one side and best bowlers against them, from figures so far. */
export function inningsCard(team: Team, score: string, players: PlayerCard[]): InningsCard {
  const batters = players
    .filter((p) => p.team === team.code && p.stats.batted)
    .sort((a, b) => b.stats.runs - a.stats.runs || a.stats.balls - b.stats.balls)
    .slice(0, TOP);
  const bowlers = players
    .filter((p) => p.team !== team.code && bowled(p.stats))
    .sort((a, b) => b.stats.wickets - a.stats.wickets || a.stats.runs_conceded - b.stats.runs_conceded)
    .slice(0, TOP);
  return { team, score, batters, bowlers };
}

function Row({
  player,
  line,
  right,
  onPick,
}: {
  player: PlayerCard;
  line: string;
  right?: boolean;
  onPick: (p: PlayerCard) => void;
}) {
  return (
    <Pressable
      onPress={() => onPick(player)}
      style={({ pressed }) => [styles.row, right && styles.rowRight, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${player.name}: ${figuresSentence(player.stats)}`}
      accessibilityHint="Opens the player's full figures"
    >
      <Avatar name={player.name} color={player.color} photo={player.photo} size={40} />
      <View style={[styles.rowText, right && styles.rowTextRight]}>
        <Text style={[styles.name, right && styles.alignRight]} numberOfLines={1}>
          {player.name}
        </Text>
        <Text style={[styles.line, right && styles.alignRight]}>{line}</Text>
      </View>
    </Pressable>
  );
}

/** A scorecard-style summary: for each innings, its top batters (left) and the bowlers against them (right). */
export function TopPerformers({
  innings,
  onPick,
}: {
  innings: InningsCard[];
  onPick: (p: PlayerCard) => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        Top performers so far
      </Text>
      {innings.map((inn) => (
        <View key={inn.team.code} style={styles.innings}>
          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text style={styles.inningsHead}>
              {inn.team.name} · {inn.score}
            </Text>
            <View style={styles.rule} />
          </View>
          <View style={styles.columns}>
            <View style={styles.column}>
              <Text style={styles.columnHead}>BATTING</Text>
              {inn.batters.map((p) => (
                <Row key={p.id} player={p} line={battingShort(p.stats)} onPick={onPick} />
              ))}
            </View>
            <View style={styles.column}>
              <Text style={[styles.columnHead, styles.alignRight]}>BOWLING</Text>
              {inn.bowlers.map((p) => (
                <Row key={p.id} player={p} line={bowlingShort(p.stats)} right onPick={onPick} />
              ))}
            </View>
          </View>
        </View>
      ))}
      <View style={styles.legend}>
        <Text style={styles.legendText}>
          <Text style={styles.legendKey}>57 (37)</Text> = 57 runs from 37 balls. A{' '}
          <Text style={styles.legendKey}>*</Text> means still batting (not out).
        </Text>
        <Text style={styles.legendText}>
          <Text style={styles.legendKey}>3/32 (4)</Text> = 3 wickets for 32 runs in 4 overs.
        </Text>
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
  title: { ...type.bodyStrong, color: colors.text },
  innings: { gap: space.sm },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  inningsHead: { ...type.small, color: colors.muted, flexShrink: 1, textAlign: 'center' },
  columns: { flexDirection: 'row', gap: space.md },
  column: { flex: 1, gap: space.xs },
  columnHead: { ...type.label, fontSize: 10, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TAP_TARGET },
  rowRight: { flexDirection: 'row-reverse' },
  rowText: { flex: 1 },
  rowTextRight: { alignItems: 'flex-end' },
  name: { ...type.small, fontFamily: fonts.semibold, color: colors.text },
  line: { ...type.number, fontFamily: fonts.score, fontSize: 16, color: colors.text },
  alignRight: { textAlign: 'right' },
  pressed: { opacity: 0.7 },
  legend: {
    gap: 2,
    padding: space.md,
    borderRadius: radius.small,
    backgroundColor: colors.surfaceRaised,
  },
  legendText: { ...type.small, color: colors.muted },
  legendKey: { fontFamily: fonts.bold, color: colors.text },
});
