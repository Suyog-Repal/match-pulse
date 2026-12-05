import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import type { Language, Moment } from '../../api/types';
import { alertText } from '../../match/format';
import { colors } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';
import { Floodlight } from '../Floodlight';

interface Props {
  moment: Moment | null;
  language: Language;
  tension: number;
  statusLine: string;
}

/** Before the first moment: a plain read of the match from its tension. */
function calmLine(tension: number, statusLine: string): string {
  if (tension >= 70) return `Edge of your seat. ${statusLine}.`;
  if (tension >= 40) return `Tension rising. ${statusLine}.`;
  return 'Quiet one so far. Safe to skip for now.';
}

/** One big readable line on why this moment matters; animates in when a new moment fires. */
export function WhyItMatters({ moment, language, tension, statusLine }: Props) {
  const reduceMotion = useReducedMotion();
  const text = moment ? alertText(moment, language) : calmLine(tension, statusLine);
  return (
    <View style={styles.card}>
      <Floodlight pitch={false} intensity={0.6} />
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          Why it matters
        </Text>
        {moment && <Text style={styles.over}>Over {moment.over}</Text>}
      </View>
      <Animated.Text
        key={moment?.i ?? 'calm'}
        entering={reduceMotion ? undefined : FadeInDown.duration(300)}
        style={styles.text}
        accessibilityLiveRegion="polite"
      >
        {text}
      </Animated.Text>
      {moment?.alert_source === 'ai' && <Text style={styles.source}>Written by AI from the match facts</Text>}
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
    gap: space.sm,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { ...type.label, color: colors.tensionMid, fontSize: 12 },
  over: { ...type.small, color: colors.muted },
  text: { fontFamily: fonts.semibold, fontSize: 21, lineHeight: 29, color: colors.text },
  source: { ...type.small, color: colors.muted },
});
