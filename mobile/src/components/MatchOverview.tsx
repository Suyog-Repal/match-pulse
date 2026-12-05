import { StyleSheet, Text, View } from 'react-native';

import type { MatchInfo } from '../api/types';
import { colors, tensionColor } from '../theme/colors';
import { radius, space, type } from '../theme/tokens';
import { Floodlight } from './Floodlight';
import { TensionBar } from './Tension';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

/** Match details: tension, status, venue, toss, first innings and what coverage this match has. */
export function MatchOverview({ info }: { info: MatchInfo }) {
  const tension = Math.round(info.tension);
  const fi = info.first_innings;
  return (
    <View style={styles.stack}>
      <View style={styles.hero}>
        <Floodlight pitch={false} />
        <Text style={styles.tournament}>{info.tournament}</Text>
        <Text style={styles.status}>{info.status_line}</Text>
        <View
          style={styles.tensionRow}
          accessible
          accessibilityLabel={`Tension ${tension}, ${info.tension_label}`}
        >
          <Text style={[styles.tension, { color: tensionColor(info.tension) }]}>{tension}</Text>
          <Text style={styles.tensionLabel}>{info.tension_label}</Text>
        </View>
        <TensionBar tension={info.tension} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle} accessibilityRole="header">
          Match info
        </Text>
        {info.venue && (
          <Row
            label="Venue"
            value={info.city && !info.venue.includes(info.city) ? `${info.venue}, ${info.city}` : info.venue}
          />
        )}
        <Row label="Format" value={info.format} />
        {info.toss && <Row label="Toss" value={`${info.toss.winner} chose to ${info.toss.decision}`} />}
        {fi && <Row label="First innings" value={`${fi.team} ${fi.score}/${fi.wickets} (${fi.overs} ov)`} />}
        {info.target !== null && info.chasing && (
          <Row label="Target" value={`${info.chasing} need ${info.target}`} />
        )}
        {fi?.top_batters.map((b) => (
          <Row key={`bat-${b.name}`} label={b.name} value={b.line} />
        ))}
        {fi?.top_bowlers.map((b) => (
          <Row key={`bowl-${b.name}`} label={b.name} value={b.line} />
        ))}
      </View>

      {!info.capabilities.ball_by_ball && (
        <View style={styles.note}>
          <Text style={styles.noteTitle}>Limited coverage, AI brief available</Text>
          <Text style={styles.noteBody}>
            This match has score updates but no ball-by-ball feed, so tension and alerts follow the score.
            Catch up still tells you the story.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    paddingTop: space.lg,
    gap: space.xs,
  },
  tournament: { ...type.small, color: colors.muted, paddingHorizontal: space.lg },
  status: { ...type.section, color: colors.text, paddingHorizontal: space.lg },
  tensionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  tension: { ...type.number, fontSize: 44, lineHeight: 50 },
  tensionLabel: { ...type.bodyStrong, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  cardTitle: { ...type.section, color: colors.text, marginBottom: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  rowLabel: { ...type.small, color: colors.muted, flexShrink: 1 },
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
