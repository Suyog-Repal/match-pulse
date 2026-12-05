import { StyleSheet, Text, View } from 'react-native';

import { colors, tensionColor, withAlpha } from '../theme/colors';
import { radius, type } from '../theme/tokens';

/** "Tension 82" pill for card heroes. */
export function TensionPill({ tension }: { tension: number }) {
  const color = tensionColor(tension);
  const value = Math.round(tension);
  return (
    <View
      style={[styles.pill, { borderColor: withAlpha(color, 0.7) }]}
      accessible
      accessibilityLabel={`Tension ${value} out of 100`}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.label}>TENSION</Text>
      <Text style={[styles.value, { color }]}>{value}</Text>
    </View>
  );
}

/** The thin bar along a card's bottom edge: width is the tension, colour its band. */
export function TensionBar({ tension }: { tension: number }) {
  const clamped = Math.max(0, Math.min(100, tension));
  return (
    <View style={styles.track} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: tensionColor(tension) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(11, 15, 20, 0.78)',
    borderRadius: radius.chip,
    borderWidth: 1,
    paddingLeft: 10,
    paddingRight: 12,
    paddingVertical: 3,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { ...type.label, color: colors.muted },
  value: { ...type.number, fontSize: 18 },
  track: { height: 3, backgroundColor: colors.border },
  fill: { height: 3 },
});
