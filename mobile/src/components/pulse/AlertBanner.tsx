import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInUp, SlideOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Language, Moment } from '../../api/types';
import { MOMENT_LABELS, alertText } from '../../match/format';
import { colors, tensionColor } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';
import { BellIcon } from '../icons';

const SHOW_MS = 4000;

/**
 * Slides down for 4 seconds when the fan reaches a new moment (bowled, polled, or jumped to).
 * Moments already seen when the screen opened, or reached by rewinding, stay quiet.
 */
export function AlertBanner({ moment, language }: { moment: Moment | null; language: Language }) {
  const reduceMotion = useReducedMotion();
  // Absolute children ignore the screen's safe-area padding: sit below the status bar explicitly.
  const { top } = useSafeAreaInsets();
  const momentIndex = moment?.i ?? null;
  // Keyed on the ball index, not the object: a live poll returns a fresh copy of the same moment.
  const lastSeen = useRef<number | null>(momentIndex);
  const [shownIndex, setShownIndex] = useState<number | null>(null);

  useEffect(() => {
    if (momentIndex === null) return;
    const previous = lastSeen.current;
    if (previous !== null && momentIndex <= previous) {
      lastSeen.current = momentIndex; // rewound: replaying forward alerts again
      return;
    }
    // Show it on the next frame so state is not set synchronously inside this effect; record it as
    // seen only then, so an effect that is cancelled and re-run still shows the banner.
    const show = requestAnimationFrame(() => {
      lastSeen.current = momentIndex;
      setShownIndex(momentIndex);
    });
    const hide = setTimeout(() => setShownIndex(null), SHOW_MS);
    return () => {
      cancelAnimationFrame(show);
      clearTimeout(hide);
    };
  }, [momentIndex]);

  const shown = moment && moment.i === shownIndex ? moment : null;
  if (!shown) return null;
  return (
    <Animated.View
      entering={reduceMotion ? undefined : SlideInUp.duration(300)}
      exiting={reduceMotion ? undefined : SlideOutUp.duration(300)}
      style={[styles.wrap, { top: top + space.sm }]}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={() => setShownIndex(null)}
        accessibilityRole="alert"
        accessibilityLabel={`${MOMENT_LABELS[shown.kind]}: ${alertText(shown, language)}`}
        accessibilityHint="Dismisses the alert"
        style={[styles.banner, { borderColor: tensionColor(shown.tension_after) }]}
      >
        <View style={styles.icon}>
          <BellIcon size={18} filled color={tensionColor(shown.tension_after)} />
        </View>
        <View style={styles.body}>
          <Text style={styles.kind}>
            {MOMENT_LABELS[shown.kind].toUpperCase()} · OVER {shown.over}
          </Text>
          <Text style={styles.text} numberOfLines={3}>
            {alertText(shown, language)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: 10 },
  banner: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.card,
    borderWidth: 1.5,
    padding: space.md,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  icon: { paddingTop: 2 },
  body: { flex: 1, gap: 2 },
  kind: { ...type.label, color: colors.muted },
  text: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.text },
});
