import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { bucket, useCatchup } from '../../../src/api/queries';
import type { Language } from '../../../src/api/types';
import { AlertMeCard } from '../../../src/components/catchup/AlertMeCard';
import { StoryCard } from '../../../src/components/catchup/StoryCard';
import { BallIcon, StumpsIcon } from '../../../src/components/icons';
import { MatchLoadError } from '../../../src/components/MatchLoadError';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { StateMessage } from '../../../src/components/StateMessage';
import { VoicePicker } from '../../../src/components/VoicePicker';
import { useMatchId } from '../../../src/match/MatchIdContext';
import { useMatchFeed } from '../../../src/match/useMatchFeed';
import { useSettings } from '../../../src/state/settings';
import { colors } from '../../../src/theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../../src/theme/tokens';

const SPEECH_LANGUAGE: Record<Language, string> = { english: 'en-IN', hinglish: 'en-IN', hindi: 'hi-IN' };

export default function CatchUpTab() {
  const id = useMatchId();
  const feed = useMatchFeed(id);
  const language = useSettings((s) => s.language);
  const tone = useSettings((s) => s.tone);
  const [speaking, setSpeaking] = useState(false);

  // The brief is pinned to where the fan was when they opened it, so it does not rewrite itself every
  // over; "Catch me up to now" moves the pin. (Setting state while rendering is React's documented way
  // to adjust state from props.)
  const [pinned, setPinned] = useState<number | null>(null);
  if (pinned === null && feed.ballIndex !== undefined) setPinned(feed.ballIndex);
  const asOf = pinned ?? feed.ballIndex;

  const ready = Boolean(feed.info) && feed.mode !== 'upcoming' && !(feed.ballLevel && asOf === undefined);
  const finished = Boolean(feed.board?.result);
  // Asked at the start of the fan's 6-ball bucket, or at the exact last ball once the result is in.
  const askAt = bucket(asOf, feed.balls[0]?.i, finished ? feed.ballIndex : undefined);
  const brief = useCatchup(id, askAt, language, tone, ready);
  const movedOn =
    feed.ballIndex !== undefined &&
    asOf !== undefined &&
    (feed.ballIndex - asOf >= 6 || (finished && asOf < feed.ballIndex));

  useEffect(() => {
    // A new brief or leaving the tab stops any reading in progress.
    void Speech.stop();
    return () => void Speech.stop();
  }, [brief.data]);

  const toggleSpeech = () => {
    if (speaking || !brief.data) {
      void Speech.stop();
      setSpeaking(false);
      return;
    }
    const { started, turning_point, watch_for } = brief.data;
    setSpeaking(true);
    Speech.speak([started, turning_point, watch_for].join(' '), {
      language: SPEECH_LANGUAGE[language],
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  if (!feed.info && !feed.isPending) return <MatchLoadError error={feed.error} onRetry={feed.refetch} />;

  const header = (
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">
        Catch me up
      </Text>
      <Text style={styles.subtitle}>The match in 20 seconds.</Text>
    </View>
  );

  if (feed.info && feed.mode === 'upcoming') {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        {header}
        <StateMessage
          icon={<BallIcon color={colors.info} />}
          title="Nothing to catch up on yet"
          body="The brief starts with the first ball. Turn on an alert and we will tell you when it gets tense."
        />
        <AlertMeCard matchId={id} />
      </ScrollView>
    );
  }

  const loading = !ready || brief.isFetching;
  // Label the brief with the over of the ball it was written at.
  const asOfOver =
    feed.mode === 'replay' && askAt !== undefined
      ? feed.balls.find((b) => b.i >= askAt)?.over
      : undefined;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <OfflineBanner />
      {header}
      <VoicePicker />
      {brief.error && !brief.isFetching ? (
        <StateMessage
          icon={<StumpsIcon color={colors.tensionHigh} />}
          title="Could not write the brief"
          body="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void brief.refetch() }}
        />
      ) : (
        <View style={styles.stories} accessibilityLiveRegion="polite">
          <StoryCard label="How it started" text={brief.data?.started} loading={loading} />
          <StoryCard label="The turning point" text={brief.data?.turning_point} loading={loading} highlight />
          <StoryCard
            label={finished ? 'How it finished' : 'Watch for'}
            text={brief.data?.watch_for}
            loading={loading}
          />
        </View>
      )}
      {brief.data && !loading && (
        <View style={styles.footer}>
          <Text style={styles.source}>
            {brief.data.source === 'ai'
              ? 'Written by AI from the match facts'
              : 'Quick summary from the match facts'}
            {asOfOver ? ` · up to over ${asOfOver}` : ''}
          </Text>
          <View style={styles.actions}>
            <Pressable
              onPress={toggleSpeech}
              accessibilityRole="button"
              accessibilityLabel={speaking ? 'Stop reading the brief' : 'Play brief aloud'}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <Text style={styles.actionText}>{speaking ? 'Stop' : 'Play brief'}</Text>
            </Pressable>
            {(movedOn || feed.mode === 'live') && (
              <Pressable
                onPress={() => (movedOn ? setPinned(feed.ballIndex ?? null) : void brief.refetch())}
                accessibilityRole="button"
                style={({ pressed }) => [styles.action, styles.primary, pressed && styles.pressed]}
              >
                <Text style={[styles.actionText, styles.primaryText]}>Catch me up to now</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      <AlertMeCard matchId={id} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  header: { gap: 2 },
  title: { ...type.title, fontSize: 26, lineHeight: 32, color: colors.text },
  subtitle: { ...type.body, color: colors.muted },
  stories: { gap: space.md },
  footer: { gap: space.md },
  source: { ...type.small, color: colors.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: {
    minHeight: TAP_TARGET,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.text, borderColor: colors.text },
  actionText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  primaryText: { color: colors.onLight },
  pressed: { opacity: 0.8 },
});
