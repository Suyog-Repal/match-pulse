import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { PlayerCard } from '../../api/types';
import { colors, withAlpha } from '../../theme/colors';
import { duration, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';

/** Grows to the player's impact, and eases to new values as the match moves on. */
function ImpactBar({ value, color }: { value: number; color: string }) {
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

/** One player: avatar, live tag, stat line, a one-line read and an impact bar out of 100. */
export const PlayerCardView = memo(function PlayerCardView({ player }: { player: PlayerCard }) {
  const impact = Math.round(player.impact);
  return (
    <View
      style={[styles.card, player.tag && styles.active]}
      accessible
      accessibilityLabel={
        `${player.name}, ${player.team} ${player.role}${player.tag ? `, ${player.tag.toLowerCase()}` : ''}. ` +
        `${player.stats.stat_line || 'Yet to play'}. ${player.insight} Impact ${impact} of 100.`
      }
    >
      <View style={styles.top}>
        <Avatar name={player.name} color={player.color} photo={player.photo} size={52} />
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
          <Text style={styles.role}>
            {player.team} · {player.role}
          </Text>
        </View>
      </View>
      {player.stats.stat_line ? <Text style={styles.stats}>{player.stats.stat_line}</Text> : null}
      <Text style={styles.insight}>{player.insight}</Text>
      <View style={styles.impactRow}>
        <Text style={styles.impactLabel}>IMPACT</Text>
        <ImpactBar value={impact} color={player.color} />
        <Text style={styles.impactValue}>{impact}</Text>
      </View>
    </View>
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
  stats: { ...type.number, fontFamily: fonts.score, fontSize: 18, color: colors.text },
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
});
