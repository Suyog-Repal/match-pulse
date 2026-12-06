import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';

export interface Stat {
  label: string;
  value: string;
}

/** A titled row of numbers, each with its name underneath, so nobody has to decode "2.1-0-15-2". */
export function StatGrid({ title, stats }: { title: string; stats: Stat[] }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title.toUpperCase()}</Text>
      <View style={styles.row}>
        {stats.map((s) => (
          <View key={s.label} style={styles.tile} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
            <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
              {s.value}
            </Text>
            <Text style={styles.label} numberOfLines={1}>
              {s.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  title: { ...type.label, fontSize: 10, color: colors.muted },
  row: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.small,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
  },
  value: { ...type.number, fontFamily: fonts.scoreBold, fontSize: 20, color: colors.text },
  label: { ...type.small, fontSize: 11, color: colors.muted },
});
