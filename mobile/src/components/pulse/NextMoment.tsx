import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Moment } from '../../api/types';
import type { ReplayControls } from '../../match/useMatchFeed';
import { colors, tensionColor, withAlpha } from '../../theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../theme/tokens';

/** Replay shortcut: jump straight to the next big moment, showing the tension it will reach. */
export function NextMoment({ next, replay }: { next: Moment | null; replay: ReplayControls }) {
  if (!next) {
    if (!replay.atEnd) return null;
    return (
      <Pressable
        onPress={replay.restart}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, styles.quiet, pressed && styles.pressed]}
      >
        <Text style={styles.label}>Watch again</Text>
      </Pressable>
    );
  }
  const color = tensionColor(next.tension_after);
  const tension = Math.round(next.tension_after);
  return (
    <Pressable
      onPress={() => replay.jumpTo(next)}
      accessibilityRole="button"
      accessibilityLabel={`Next big moment, over ${next.over}. Tension reaches ${tension}.`}
      style={({ pressed }) => [
        styles.button,
        { borderColor: color, backgroundColor: withAlpha(color, 0.12) },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.text}>
        <Text style={styles.label}>Next big moment</Text>
        <Text style={styles.sub}>Jump to over {next.over}</Text>
      </View>
      <View style={styles.reach}>
        <Text style={styles.reachLabel}>TENSION</Text>
        <Text style={[styles.reachValue, { color }]}>{tension}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TAP_TARGET + 16,
    borderRadius: radius.card,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quiet: { borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  text: { gap: 2 },
  label: { fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  sub: { ...type.small, color: colors.muted },
  reach: { alignItems: 'flex-end' },
  reachLabel: { ...type.label, color: colors.muted },
  reachValue: { ...type.number, fontSize: 30, lineHeight: 32 },
});
