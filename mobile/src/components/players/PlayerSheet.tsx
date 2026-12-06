import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PlayerCard } from '../../api/types';
import { battingStatus, bowled } from '../../match/playerFormat';
import { colors, withAlpha } from '../../theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../theme/tokens';
import { Avatar } from '../Avatar';
import { ImpactBar, battingStats, bowlingStats } from './PlayerCardView';
import { StatGrid } from './StatGrid';

interface Props {
  player: PlayerCard | null;
  teamName: string;
  onClose: () => void;
}

const MEANINGS = [
  ['Strike rate', 'runs a batter scores per 100 balls. Above 130 is quick in T20.'],
  ['Economy', 'runs a bowler gives away per over (6 balls). Under 8 is good in T20.'],
  ['Overs', '"2.1" means 2 full overs and 1 more ball.'],
  ['Impact', 'how much this player moved the chance of winning in this match. The top player is 100.'],
] as const;

/** Everything about one player in this match, in plain words. */
export function PlayerSheet({ player, teamName, onClose }: Props) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal
      visible={player !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.dismiss} onPress={onClose} accessibilityLabel="Close player details" />
        {player && (
          <View style={[styles.sheet, { paddingBottom: space.lg + bottom }]}>
            <View style={styles.handle} />
            <ScrollView contentContainerStyle={styles.content}>
              <View style={styles.head}>
                <Avatar name={player.name} color={player.color} photo={player.photo} size={96} />
                <View style={styles.who}>
                  <Text style={styles.name} accessibilityRole="header">
                    {player.name}
                  </Text>
                  <Text style={styles.role}>
                    {teamName} · {player.role}
                  </Text>
                  {player.tag && <Text style={styles.tag}>{player.tag}</Text>}
                </View>
              </View>
              <Text style={styles.insight}>{player.insight}</Text>

              {player.stats.batted ? (
                <View style={styles.section}>
                  <StatGrid title="Batting" stats={battingStats(player.stats)} />
                  <Text style={styles.status}>{battingStatus(player.stats)}</Text>
                </View>
              ) : (
                <Text style={styles.none}>Has not batted yet in this match.</Text>
              )}
              {bowled(player.stats) ? (
                <View style={styles.section}>
                  <StatGrid title="Bowling" stats={bowlingStats(player.stats)} />
                  <Text style={styles.status}>
                    {player.stats.maidens === 1 ? '1 maiden over' : `${player.stats.maidens} maiden overs`}{' '}
                    (an over with no runs)
                  </Text>
                </View>
              ) : (
                <Text style={styles.none}>Has not bowled yet in this match.</Text>
              )}

              <View style={styles.section}>
                <Text style={styles.label}>IMPACT ON THIS MATCH</Text>
                <View style={styles.impactRow}>
                  <ImpactBar value={Math.round(player.impact)} color={player.color} />
                  <Text style={styles.impactValue}>{Math.round(player.impact)}</Text>
                </View>
              </View>

              <View style={styles.meanings}>
                <Text style={styles.label}>WHAT THE NUMBERS MEAN</Text>
                {MEANINGS.map(([term, meaning]) => (
                  <Text key={term} style={styles.meaning}>
                    <Text style={styles.term}>{term}: </Text>
                    {meaning}
                  </Text>
                ))}
              </View>
            </ScrollView>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: withAlpha(colors.background, 0.7), justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: space.sm,
  },
  content: { gap: space.lg, paddingBottom: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  who: { flex: 1, gap: 4 },
  name: { ...type.title, color: colors.text },
  role: { ...type.body, color: colors.muted },
  tag: { ...type.label, color: colors.info },
  insight: { ...type.body, color: colors.text },
  section: { gap: space.sm },
  status: { ...type.small, color: colors.muted },
  none: { ...type.small, color: colors.muted },
  label: { ...type.label, fontSize: 10, color: colors.muted },
  impactRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  impactValue: { ...type.number, fontFamily: fonts.scoreBold, color: colors.text, minWidth: 28 },
  meanings: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.small,
    backgroundColor: colors.surfaceRaised,
  },
  meaning: { ...type.small, color: colors.text },
  term: { fontFamily: fonts.bold },
  close: {
    minHeight: TAP_TARGET,
    borderRadius: radius.chip,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { ...type.bodyStrong, color: colors.onLight },
  pressed: { opacity: 0.8 },
});
