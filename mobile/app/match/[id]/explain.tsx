import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { api } from '../../../src/api/client';
import { bucket } from '../../../src/api/queries';
import type { AnswerResponse } from '../../../src/api/types';
import { Chip } from '../../../src/components/Chip';
import { SkeletonBlock } from '../../../src/components/Skeleton';
import { VoicePicker } from '../../../src/components/VoicePicker';
import { useMatchId } from '../../../src/match/MatchIdContext';
import { useMatchFeed } from '../../../src/match/useMatchFeed';
import { useSettings } from '../../../src/state/settings';
import { colors, withAlpha } from '../../../src/theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../../src/theme/tokens';

const TERMS = [
  'Required rate',
  'Powerplay',
  'Run rate',
  'Strike rate',
  'Economy',
  'Free hit',
  'DRS',
  'Tension',
  'Win probability',
];
const QUESTIONS = ['Should I start watching?', 'Who is winning?', 'What changed the match?'];
const MAX_QUESTION = 200;

type Asked = { kind: 'term' | 'question'; text: string };

export default function ExplainTab() {
  const id = useMatchId();
  const feed = useMatchFeed(id);
  const language = useSettings((s) => s.language);
  const tone = useSettings((s) => s.tone);
  const reduceMotion = useReducedMotion();
  const [draft, setDraft] = useState('');
  const [asked, setAsked] = useState<Asked | null>(null);

  const answer = useMutation<AnswerResponse, Error, Asked>({
    mutationFn: ({ kind, text }) => {
      const base = { match_id: id, ball_index: bucket(feed.ballIndex, feed.balls[0]?.i), language, tone };
      return kind === 'term' ? api.explain({ ...base, term: text }) : api.ask({ ...base, question: text });
    },
  });

  const run = (next: Asked) => {
    setAsked(next);
    answer.mutate(next);
  };
  const submit = () => {
    const question = draft.trim();
    if (!question || answer.isPending) return;
    run({ kind: 'question', text: question });
    setDraft('');
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Explain
          </Text>
          <Text style={styles.subtitle}>
            Cricket words in plain language, using this match as the example.
          </Text>
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>TAP A TERM</Text>
          <View style={styles.chips}>
            {TERMS.map((term) => (
              <Chip
                key={term}
                label={term}
                selected={asked?.kind === 'term' && asked.text === term}
                onPress={() => run({ kind: 'term', text: term })}
              />
            ))}
          </View>
        </View>

        {asked && (
          <View style={styles.answer} accessibilityLiveRegion="polite">
            <Text style={styles.answerLabel}>
              {asked.kind === 'term' ? asked.text.toUpperCase() : 'YOU ASKED'}
            </Text>
            {asked.kind === 'question' && <Text style={styles.question}>{asked.text}</Text>}
            {answer.isPending ? (
              <View style={styles.skeleton} accessible accessibilityLabel="Writing the answer">
                <SkeletonBlock width="100%" height={18} />
                <SkeletonBlock width="80%" height={18} />
              </View>
            ) : answer.error ? (
              <View style={styles.errorRow}>
                <Text style={styles.error}>Could not get an answer. Check your connection.</Text>
                <Pressable
                  onPress={() => run(asked)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
                >
                  <Text style={styles.retryText}>Try again</Text>
                </Pressable>
              </View>
            ) : answer.data ? (
              <Animated.View
                entering={reduceMotion ? undefined : FadeInDown.duration(300)}
                style={styles.gap}
              >
                <Text style={styles.answerText}>{answer.data.answer}</Text>
                <Text style={styles.source}>
                  {answer.data.source === 'ai'
                    ? 'Written by AI from the match facts'
                    : 'From the Match Pulse glossary'}
                </Text>
              </Animated.View>
            ) : null}
          </View>
        )}

        <View style={styles.group}>
          <Text style={styles.label}>ASK THE MATCH</Text>
          <View style={styles.chips}>
            {QUESTIONS.map((q) => (
              <Chip key={q} label={q} selected={false} onPress={() => run({ kind: 'question', text: q })} />
            ))}
          </View>
          <View style={styles.inputRow}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={submit}
              placeholder="Ask anything about this match"
              placeholderTextColor={colors.muted}
              maxLength={MAX_QUESTION}
              returnKeyType="send"
              style={styles.input}
              accessibilityLabel="Ask a question about this match"
            />
            <Pressable
              onPress={submit}
              disabled={!draft.trim() || answer.isPending}
              accessibilityRole="button"
              accessibilityLabel="Ask"
              accessibilityState={{ disabled: !draft.trim() || answer.isPending }}
              style={({ pressed }) => [
                styles.send,
                (!draft.trim() || answer.isPending) && styles.sendDisabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.sendText}>Ask</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>Answers use only what has happened in this match so far.</Text>
        </View>

        <VoicePicker />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  header: { gap: 2 },
  title: { ...type.title, fontSize: 26, lineHeight: 32, color: colors.text },
  subtitle: { ...type.body, color: colors.muted },
  group: { gap: space.sm },
  label: { ...type.label, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  answer: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: withAlpha(colors.info, 0.5),
    padding: space.lg,
    gap: space.sm,
  },
  answerLabel: { ...type.label, color: colors.info },
  question: { ...type.bodyStrong, color: colors.muted },
  answerText: { fontFamily: fonts.medium, fontSize: 18, lineHeight: 26, color: colors.text },
  source: { ...type.small, color: colors.muted },
  gap: { gap: space.sm },
  skeleton: { gap: 10, paddingVertical: 4 },
  errorRow: { gap: space.sm, alignItems: 'flex-start' },
  error: { ...type.body, color: colors.text },
  retry: {
    minHeight: TAP_TARGET,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    backgroundColor: colors.text,
    justifyContent: 'center',
  },
  retryText: { ...type.bodyStrong, color: colors.onLight },
  inputRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  send: {
    minHeight: 48,
    minWidth: 64,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  sendText: { ...type.bodyStrong, color: colors.onLight },
  hint: { ...type.small, color: colors.muted },
  pressed: { opacity: 0.8 },
});
