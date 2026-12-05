import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../theme/colors';
import { TAP_TARGET, fonts, radius, type } from '../theme/tokens';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
  count?: number;
  accessibilityLabel?: string;
}

/** Filter / selector chip. The visible pill is compact, the touch area is at least 44 pt tall. */
export function Chip({ label, selected, onPress, count, accessibilityLabel }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? (count === undefined ? label : `${label}, ${count}`)}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : styles.idle,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.text, { color: selected ? colors.onLight : colors.text }]}>
        {label}
        {count !== undefined ? `  ${count}` : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: TAP_TARGET - 8,
    paddingHorizontal: 16,
    borderRadius: radius.chip,
    borderWidth: 1,
    justifyContent: 'center',
  },
  idle: { backgroundColor: colors.surface, borderColor: colors.border },
  selected: { backgroundColor: colors.text, borderColor: colors.text },
  pressed: { opacity: 0.8 },
  text: { ...type.small, fontFamily: fonts.semibold },
});
