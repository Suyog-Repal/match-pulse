import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { MatchSummary, Team } from '../api/types';
import { colors, darken, withAlpha } from '../theme/colors';
import { duration, radius, space, type } from '../theme/tokens';
import { Floodlight } from './Floodlight';
import { StatusBadge } from './StatusBadge';
import { TeamBadge } from './TeamBadge';
import { TensionBar, TensionPill } from './Tension';

const HOT = 70;

export function startsAtLabel(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso.endsWith('Z') ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return null;
  const time = `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return sameDay ? `Starts ${time}` : `Starts ${days[date.getDay()]} ${date.getDate()}, ${time}`;
}

function accessibleSummary(match: MatchSummary): string {
  const [a, b] = match.teams;
  const status = match.status === 'live' ? 'Live' : match.status === 'replay' ? 'Replay' : 'Upcoming';
  return `${status}: ${a?.name ?? ''} versus ${b?.name ?? ''}. ${match.status_line}. Tension ${Math.round(match.tension)}, ${match.tension_label}.`;
}

/** Slow orange glow around the card edge for hot matches; steady when reduce motion is on. */
function HotEdge() {
  const reduceMotion = useReducedMotion();
  const glow = useSharedValue(0.85);
  useEffect(() => {
    if (reduceMotion) return;
    glow.value = withRepeat(
      withTiming(0.3, { duration: duration.slow * 2.5, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(glow);
  }, [reduceMotion, glow]);
  const style = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View pointerEvents="none" style={[styles.hotEdge, style]} />;
}

function TeamLine({ team }: { team: Team }) {
  return (
    <View style={styles.teamLine}>
      <TeamBadge team={team} size={22} />
      <Text style={styles.teamName} numberOfLines={1}>
        {team.name}
      </Text>
    </View>
  );
}

interface Props {
  match: MatchSummary;
  onPress: (id: string) => void;
  width?: number;
  heroHeight?: number;
}

export const MatchCard = memo(function MatchCard({ match, onPress, width, heroHeight = 120 }: Props) {
  const [home, away] = match.teams;
  const hot = match.tension >= HOT && match.status !== 'upcoming';
  const gradient = [
    darken(home?.color ?? colors.surface, 0.45),
    darken(away?.color ?? colors.surface, 0.45),
  ] as const;
  const subline =
    match.status === 'upcoming' ? (startsAtLabel(match.starts_at) ?? match.status_line) : match.status_line;

  return (
    <Pressable
      onPress={() => onPress(match.id)}
      accessibilityRole="button"
      accessibilityLabel={accessibleSummary(match)}
      accessibilityHint="Opens the match"
      style={({ pressed }) => [styles.card, width ? { width } : null, pressed && styles.pressed]}
    >
      <View style={[styles.hero, { height: heroHeight }]}>
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Floodlight />
        <View style={styles.heroTop}>
          <StatusBadge status={match.status} />
        </View>
        <View style={styles.badges}>
          {home && <TeamBadge team={home} size={Math.round(heroHeight * 0.46)} />}
          <Text style={styles.vs}>vs</Text>
          {away && <TeamBadge team={away} size={Math.round(heroHeight * 0.46)} />}
        </View>
        {match.status !== 'upcoming' && (
          <View style={styles.heroBottom}>
            <TensionPill tension={match.tension} />
          </View>
        )}
      </View>

      <View style={styles.body}>
        <Text style={styles.tournament} numberOfLines={1}>
          {match.tournament}
        </Text>
        {home && <TeamLine team={home} />}
        {away && <TeamLine team={away} />}
        <Text style={styles.status} numberOfLines={2}>
          {subline}
        </Text>
        {(match.coverage === 'score' || match.stale) && (
          <Text style={styles.note} numberOfLines={1}>
            {[
              match.coverage === 'score' ? 'Limited coverage, AI brief available' : null,
              match.stale ? 'Last known score' : null,
            ]
              .filter(Boolean)
              .join('  ·  ')}
          </Text>
        )}
      </View>
      {match.status !== 'upcoming' && <TensionBar tension={match.tension} />}
      {hot && <HotEdge />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  hero: { justifyContent: 'center', alignItems: 'center' },
  heroTop: { position: 'absolute', top: space.md, left: space.md },
  heroBottom: { position: 'absolute', bottom: space.md, right: space.md },
  badges: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  vs: { ...type.label, fontSize: 13, color: withAlpha(colors.text, 0.8) },
  body: { padding: space.lg, gap: 6 },
  tournament: { ...type.small, color: colors.muted },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  teamName: { ...type.bodyStrong, color: colors.text, flexShrink: 1 },
  status: { ...type.bodyStrong, color: colors.text, marginTop: 4 },
  note: { ...type.small, color: colors.info },
  hotEdge: {
    position: 'absolute',
    inset: 0,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: colors.tensionHigh,
    shadowColor: colors.tensionHigh,
    shadowOpacity: 0.6,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});
