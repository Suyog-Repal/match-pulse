import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { PlayerCard, PlayerStats } from '../../api/types';
import {
  battingShort,
  bowled,
  bowlingShort,
  economy,
  figuresSentence,
  strikeRate,
} from '../../match/playerFormat';
import { oversFromBalls } from '../../match/charts';
import { colors, withAlpha } from '../../theme/colors';
import { duration, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { StatGrid, type Stat } from './StatGrid';

export function battingStats(stats: PlayerStats): Stat[] {
  return [
    { label: 'Runs', value: `${stats.runs}${stats.out ? '' : '*'}` },
    { label: 'Balls', value: String(stats.balls) },
    { label: 'Strike rate', value: strikeRate(stats) },
    { label: '4s / 6s', value: `${stats.fours} / ${stats.sixes}` },
  ];
}

export function bowlingStats(stats: PlayerStats): Stat[] {
  return [
    { label: 'Wickets', value: String(stats.wickets) },
    { label: 'Runs given', value: String(stats.runs_conceded) },
    { label: 'Overs', value: oversFromBalls(stats.legal_balls_bowled) },
    { label: 'Economy', value: economy(stats) },
  ];
}

/** Grows to the player's impact, and eases to new values as the match moves on. */
export function ImpactBar({ value, color }: { value: number; color: string }) {
  const reduceMotion = useReducedMotion();
  const width = useSharedValue(reduceMotion ? value : 0);
  useEffect(() => {
    width.value = reduceMotion ? value : withTiming(value, { duration: duration.slow });
  }, [value, reduceMotion, width]);
  const style = useAnimatedStyle(() => ({ width: `${Math.max(width.value, 2)}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, style]} />
    </View>
  );
}

interface Props {
  player: PlayerCard;
  teamName: string;
  onPress: (player: PlayerCard) => void;
}

/** One player: photo, live tag, labelled batting and bowling numbers, a one-line read and impact. Tap for more. */
export const PlayerCardView = memo(function PlayerCardView({ player, teamName, onPress }: Props) {
  const impact = Math.round(player.impact);
  const { stats } = player;
  const compact = [stats.batted && battingShort(stats), bowled(stats) && bowlingShort(stats)]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={() => onPress(player)}
      style={({ pressed }) => [styles.card, player.tag && styles.active, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="Opens the player's full figures"
      accessibilityLabel={
        `${player.name}, ${teamName} ${player.role}${player.tag ? `, ${player.tag.toLowerCase()}` : ''}. ` +
        `${figuresSentence(stats)}. ${player.insight} Impact ${impact} of 100.`
      }
    >
      <View style={styles.top}>
        <Avatar name={player.name} color={player.color} photo={player.photo} size={56} />
        <View style={styles.who}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {player.name}
            </Text>
            {player.tag && (
              <View style={styles.tag}>
                <Text style={styles.tagText}>{player.tag.toUpperCase()}</Text>
              </View>
            )}
          </View>
          <Text style={styles.role} numberOfLines={1}>
            {teamName} · {player.role}
          </Text>
          {compact ? <Text style={styles.compact}>{compact}</Text> : null}
        </View>
      </View>
      {stats.batted && <StatGrid title="Batting" stats={battingStats(stats)} />}
      {bowled(stats) && <StatGrid title="Bowling" stats={bowlingStats(stats)} />}
      <Text style={styles.insight}>{player.insight}</Text>
      <View style={styles.impactRow}>
        <Text style={styles.impactLabel}>IMPACT</Text>
        <ImpactBar value={impact} color={player.color} />
        <Text style={styles.impactValue}>{impact}</Text>
      </View>
      <Text style={styles.more}>Tap for full details ›</Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  active: { borderColor: withAlpha(colors.info, 0.6) },
  pressed: { opacity: 0.85 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  who: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, flexShrink: 1 },
  tag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.badge,
    backgroundColor: withAlpha(colors.info, 0.18),
  },
  tagText: { ...type.label, fontSize: 10, color: colors.info },
  role: { ...type.small, color: colors.muted },
  compact: { ...type.number, fontFamily: fonts.score, fontSize: 16, color: colors.text },
  insight: { ...type.body, color: colors.text },
  impactRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  impactLabel: { ...type.label, fontSize: 10, color: colors.muted },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  impactValue: {
    ...type.number,
    fontFamily: fonts.scoreBold,
    fontSize: 18,
    color: colors.text,
    minWidth: 28,
  },
  more: { ...type.small, color: colors.info, alignSelf: 'flex-end' },
});
