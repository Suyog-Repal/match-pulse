import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { colors } from '../../theme/colors';
import { fonts, radius, space, type } from '../../theme/tokens';
import { SkeletonBlock } from '../Skeleton';

interface Props {
  label: string;
  text: string | undefined;
  /** "The turning point" gets the orange outline. */
  highlight?: boolean;
  loading: boolean;
}

/** One section of the match report; shimmers while the brief is being written. */
export function StoryCard({ label, text, highlight = false, loading }: Props) {
  const reduceMotion = useReducedMotion();
  return (
    <View style={[styles.card, highlight && styles.highlight]}>
      <Text style={[styles.label, highlight && styles.labelHighlight]} accessibilityRole="header">
        {label.toUpperCase()}
      </Text>
      {loading || !text ? (
        <View style={styles.skeleton} accessible accessibilityLabel={`${label}: loading`}>
          <SkeletonBlock width="100%" height={18} />
          <SkeletonBlock width="92%" height={18} />
          <SkeletonBlock width="60%" height={18} />
        </View>
      ) : (
        <Animated.Text entering={reduceMotion ? undefined : FadeIn.duration(300)} style={styles.text}>
          {text}
        </Animated.Text>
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
    gap: space.sm,
  },
  highlight: { borderColor: colors.tensionHigh, borderWidth: 1.5 },
  label: { ...type.label, color: colors.muted },
  labelHighlight: { color: colors.tensionHigh },
  text: { fontFamily: fonts.medium, fontSize: 19, lineHeight: 28, color: colors.text },
  skeleton: { gap: 10, paddingVertical: 4 },
});
