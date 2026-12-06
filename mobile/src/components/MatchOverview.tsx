import { StyleSheet, Text, View } from 'react-native';

import type { MatchInfo } from '../api/types';
import { playedOn } from '../match/format';
import { readableBowlingLine } from '../match/playerFormat';
import { colors } from '../theme/colors';
import { radius, space, type } from '../theme/tokens';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

/** Match details (venue, toss, first innings, top performers) and what coverage this match has. */
export function MatchOverview({ info }: { info: MatchInfo }) {
  const fi = info.first_innings;
  const played = info.status === 'replay' ? playedOn(info.starts_at) : null;
  return (
    <View style={styles.stack}>
      {!info.capabilities.ball_by_ball && info.status !== 'upcoming' && (
        <View style={styles.note}>
          <Text style={styles.noteTitle}>Limited coverage, AI brief available</Text>
          <Text style={styles.noteBody}>
            This match has score updates but no ball-by-ball feed, so tension and alerts follow the score.
            Catch up still tells you the story.
          </Text>
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.cardTitle} accessibilityRole="header">
          Match info
        </Text>
        <Row label="Tournament" value={info.tournament} />
        {info.venue && (
          <Row
            label="Venue"
            value={info.city && !info.venue.includes(info.city) ? `${info.venue}, ${info.city}` : info.venue}
          />
        )}
        {played && <Row label="Played on" value={played} />}
        <Row label="Format" value={info.format} />
        {info.toss && <Row label="Toss" value={`${info.toss.winner} chose to ${info.toss.decision}`} />}
        {fi && <Row label="First innings" value={`${fi.team} ${fi.score}/${fi.wickets} (${fi.overs} ov)`} />}
        {fi?.top_batters.map((b) => (
          <Row key={`bat-${b.name}`} label={b.name} value={b.line} />
        ))}
        {fi?.top_bowlers.map((b) => (
          <Row key={`bowl-${b.name}`} label={b.name} value={readableBowlingLine(b.line)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  cardTitle: { ...type.bodyStrong, color: colors.text, marginBottom: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  rowLabel: { ...type.small, color: colors.muted, flexShrink: 0 },
  rowValue: { ...type.small, color: colors.text, textAlign: 'right', flexShrink: 1 },
  note: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.info,
    padding: space.lg,
    gap: space.xs,
  },
  noteTitle: { ...type.bodyStrong, color: colors.info },
  noteBody: { ...type.small, color: colors.text },
});
