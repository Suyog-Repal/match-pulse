import { useCallback, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';

import { api } from '../../../src/api/client';
import { Chip } from '../../../src/components/Chip';
import { ChatBubble, type ChatEntry } from '../../../src/components/explain/ChatBubble';
import { MatchLoadError } from '../../../src/components/MatchLoadError';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { useMatchId } from '../../../src/match/MatchIdContext';
import { useMatchFeed } from '../../../src/match/useMatchFeed';
import { useSettings } from '../../../src/state/settings';
import { colors } from '../../../src/theme/colors';
import { fonts, radius, space, type } from '../../../src/theme/tokens';

const TERMS = [
  'Required rate',
  'Powerplay',
  'DRS',
  'Free hit',
  'Run rate',
  'Strike rate',
  'Economy',
  'Tension',
  'Win probability',
];
const SUGGESTIONS = ['Should I start watching?', 'Who is winning this?', 'What just changed?'];
const MAX_QUESTION = 200;
/** Older exchanges scroll away; keep the thread light. */
const MAX_THREAD = 20;

export default function ExplainTab() {
  const id = useMatchId();
  const feed = useMatchFeed(id);
  const language = useSettings((s) => s.language);
  const tone = useSettings((s) => s.tone);
  const [draft, setDraft] = useState('');
  const [thread, setThread] = useState<ChatEntry[]>([]);
  const nextId = useRef(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const shell = useRef<HostInstance>(null);
  // KeyboardAvoidingView measures itself against its parent, but the keyboard reports a screen position.
  // The match header sits above this tab, so pass its on-screen top as the offset.
  const [top, setTop] = useState(0);
  const showLatest = () => {
    if (thread.length > 0) scroller.current?.scrollToEnd({ animated: true });
  };
  const measureTop = () => shell.current?.measureInWindow((_x, y) => setTop(y));

  const position = feed.askAt;
  const busy = thread.some((e) => e.status === 'pending');

  const fetchAnswer = useCallback(
    (entry: ChatEntry) => {
      const update = (patch: Partial<ChatEntry>) =>
        setThread((all) => all.map((e) => (e.id === entry.id ? { ...e, ...patch } : e)));
      const base = { match_id: id, ball_index: position, language, tone };
      const request =
        entry.kind === 'term'
          ? api.explain({ ...base, term: entry.text })
          : api.ask({ ...base, question: entry.text });
      request.then(
        (res) => update({ status: 'done', answer: res.answer, source: res.source }),
        () => update({ status: 'error' }),
      );
    },
    [id, position, language, tone],
  );

  const ask = (kind: ChatEntry['kind'], text: string) => {
    if (busy) return;
    const entry: ChatEntry = { id: nextId.current++, kind, text, status: 'pending' };
    setThread((all) => [...all, entry].slice(-MAX_THREAD));
    fetchAnswer(entry);
  };

  const retry = useCallback(
    (entry: ChatEntry) => {
      setThread((all) => all.map((e) => (e.id === entry.id ? { ...e, status: 'pending' } : e)));
      fetchAnswer(entry);
    },
    [fetchAnswer],
  );

  const submit = () => {
    const question = draft.trim();
    if (!question || busy) return;
    ask('question', question);
    setDraft('');
  };
  const canSend = Boolean(draft.trim()) && !busy;

  if (!feed.info && !feed.isPending) return <MatchLoadError error={feed.error} onRetry={feed.refetch} />;

  return (
    <View ref={shell} style={styles.flex} onLayout={measureTop}>
      {/* Edge-to-edge Android no longer resizes the window for the keyboard, so both platforms pad. */}
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={top}>
        <ScrollView
          ref={scroller}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={showLatest}
          onLayout={showLatest}
        >
          <OfflineBanner />
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              Explain
            </Text>
            <Text style={styles.subtitle}>Cricket in plain words, using this match as the example.</Text>
          </View>
          <View style={styles.group}>
            <Text style={styles.label}>TAP A TERM</Text>
            <View style={styles.chips}>
              {TERMS.map((term) => (
                <Chip key={term} label={term} selected={false} onPress={() => ask('term', term)} />
              ))}
            </View>
          </View>
          {thread.length === 0 ? (
            <Text style={styles.empty}>
              Or ask the match anything below. Answers only use what has happened so far, so no spoilers.
            </Text>
          ) : (
            <View style={styles.thread}>
              {thread.map((entry) => (
                <ChatBubble key={entry.id} entry={entry} onRetry={retry} />
              ))}
            </View>
          )}
        </ScrollView>

        <View style={styles.composer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.suggestions}
            keyboardShouldPersistTaps="handled"
          >
            {SUGGESTIONS.map((q) => (
              <Chip key={q} label={q} selected={false} onPress={() => ask('question', q)} />
            ))}
          </ScrollView>
          <View style={styles.inputRow}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={submit}
              placeholder="Ask the match"
              placeholderTextColor={colors.muted}
              maxLength={MAX_QUESTION}
              returnKeyType="send"
              style={styles.input}
              accessibilityLabel="Ask the match a question"
            />
            <Pressable
              onPress={submit}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel="Send question"
              accessibilityState={{ disabled: !canSend }}
              style={({ pressed }) => [
                styles.send,
                !canSend && styles.sendDisabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.sendText}>Ask</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xl },
  header: { gap: 2 },
  title: { ...type.title, fontSize: 26, lineHeight: 32, color: colors.text },
  subtitle: { ...type.body, color: colors.muted },
  group: { gap: space.sm },
  label: { ...type.label, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  empty: { ...type.body, color: colors.muted },
  thread: { gap: space.lg },
  composer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    paddingVertical: space.sm,
    gap: space.sm,
  },
  suggestions: { gap: space.sm, paddingHorizontal: space.lg },
  inputRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center', paddingHorizontal: space.lg },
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
  pressed: { opacity: 0.8 },
});
