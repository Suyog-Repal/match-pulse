import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { TextSource } from '../../api/types';
import { colors, withAlpha } from '../../theme/colors';
import { TAP_TARGET, duration, fonts, radius, space, type } from '../../theme/tokens';

export interface ChatEntry {
  id: number;
  kind: 'term' | 'question';
  text: string;
  status: 'pending' | 'done' | 'error';
  answer?: string;
  source?: TextSource;
}

function TypingDot({ index }: { index: number }) {
  const opacity = useSharedValue(0.3);
  useEffect(() => {
    opacity.value = withDelay(
      index * 150,
      withRepeat(
        withSequence(
          withTiming(1, { duration: duration.base }),
          withTiming(0.3, { duration: duration.base }),
        ),
        -1,
      ),
    );
  }, [index, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.dot, style]} />;
}

/** Mid-sentence case: "free hit", but acronyms such as DRS stay as they are. */
function termInSentence(term: string): string {
  return term === term.toUpperCase() ? term : term.toLowerCase();
}

/** "Writing" indicator: three pulsing dots, or static dots when reduce motion is on. */
function Typing() {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.typing} accessible accessibilityLabel="Writing the answer">
      {[0, 1, 2].map((k) =>
        reduceMotion ? <View key={k} style={styles.dot} /> : <TypingDot key={k} index={k} />,
      )}
    </View>
  );
}

interface Props {
  entry: ChatEntry;
  onRetry: (entry: ChatEntry) => void;
}

/** One exchange: the fan's question on the right, the answer on the left. */
export const ChatBubble = memo(function ChatBubble({ entry, onRetry }: Props) {
  const reduceMotion = useReducedMotion();
  const entering = reduceMotion ? undefined : FadeInDown.duration(duration.base);
  return (
    <View style={styles.exchange}>
      <Animated.View entering={entering} style={[styles.bubble, styles.mine]}>
        <Text style={styles.mineText}>
          {entry.kind === 'term' ? `What does ${termInSentence(entry.text)} mean?` : entry.text}
        </Text>
      </Animated.View>
      <Animated.View
        entering={entering}
        style={[styles.bubble, styles.theirs]}
        accessibilityLiveRegion="polite"
      >
        {entry.status === 'pending' && <Typing />}
        {entry.status === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.theirsText}>Could not get an answer. Check your connection.</Text>
            <Pressable
              onPress={() => onRetry(entry)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        )}
        {entry.status === 'done' && (
          <>
            {entry.kind === 'term' && <Text style={styles.term}>{entry.text.toUpperCase()}</Text>}
            <Text style={styles.theirsText}>{entry.answer}</Text>
            <Text style={styles.footer}>
              Based on the match so far
              {entry.source === 'ai' ? ' · written by AI' : ''}
            </Text>
          </>
        )}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  exchange: { gap: space.sm },
  bubble: { maxWidth: '88%', paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xs },
  mine: {
    alignSelf: 'flex-end',
    backgroundColor: colors.text,
    borderRadius: radius.card,
    borderBottomRightRadius: radius.badge,
  },
  mineText: { ...type.bodyStrong, color: colors.onLight },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: withAlpha(colors.info, 0.4),
    borderRadius: radius.card,
    borderBottomLeftRadius: radius.badge,
  },
  term: { ...type.label, color: colors.info },
  theirsText: { fontFamily: fonts.medium, fontSize: 17, lineHeight: 25, color: colors.text },
  footer: { ...type.small, color: colors.muted, marginTop: 2 },
  typing: { flexDirection: 'row', gap: 6, paddingVertical: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted },
  errorBox: { gap: space.sm, alignItems: 'flex-start' },
  retry: {
    minHeight: TAP_TARGET,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    backgroundColor: colors.text,
    justifyContent: 'center',
  },
  retryText: { ...type.bodyStrong, color: colors.onLight },
  pressed: { opacity: 0.8 },
});
