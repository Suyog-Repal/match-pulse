import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Language, Moment } from '../../api/types';
import { MOMENT_LABELS, alertText } from '../../match/format';
import { colors, tensionColor } from '../../theme/colors';
import { radius, space, type } from '../../theme/tokens';

const MomentRow = memo(function MomentRow({ moment, language }: { moment: Moment; language: Language }) {
  const before = Math.round(moment.tension_before);
  const after = Math.round(moment.tension_after);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Over ${moment.over}, ${MOMENT_LABELS[moment.kind]}: ${alertText(moment, language)} Tension ${before} to ${after}.`}
    >
      <View style={[styles.rail, { backgroundColor: tensionColor(moment.tension_after) }]} />
      <View style={styles.body}>
        <View style={styles.meta}>
          <Text style={styles.over}>Over {moment.over}</Text>
          <Text style={styles.kind}>{MOMENT_LABELS[moment.kind]}</Text>
          <Text style={[styles.change, { color: tensionColor(moment.tension_after) }]}>
            {before} → {after}
          </Text>
        </View>
        <Text style={styles.text}>{alertText(moment, language)}</Text>
      </View>
    </View>
  );
});

/** Key moments so far, newest first. */
export function MomentsFeed({ moments, language }: { moments: Moment[]; language: Language }) {
  const newestFirst = [...moments].reverse();
  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        Key moments
      </Text>
      {newestFirst.length === 0 ? (
        <Text style={styles.empty}>No big moments yet. We will flag them as they happen.</Text>
      ) : (
        newestFirst.map((m) => <MomentRow key={m.i} moment={m} language={language} />)
      )}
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
  empty: { ...type.body, color: colors.muted },
  row: { flexDirection: 'row', gap: space.md },
  rail: { width: 3, borderRadius: 2 },
  body: { flex: 1, gap: 4 },
  meta: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  over: { ...type.number, fontSize: 16, color: colors.text },
  kind: { ...type.small, color: colors.muted, flex: 1 },
  change: { ...type.number, fontSize: 16 },
  text: { ...type.body, color: colors.text },
});
