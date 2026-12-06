import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ensureNotificationPermission, notificationsSupported, TENSE_AT } from '../src/alerts/notify';
import { BackIcon } from '../src/components/icons';
import { VoicePicker } from '../src/components/VoicePicker';
import { useSettings } from '../src/state/settings';
import { colors } from '../src/theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../src/theme/tokens';

const onPhone = Platform.OS === 'android' || Platform.OS === 'ios';

const SOURCES: { name: string; what: string; url: string }[] = [
  {
    name: 'Cricsheet',
    what: 'Ball-by-ball replays, under the Open Data Commons Attribution License',
    url: 'https://cricsheet.org',
  },
  { name: 'CricketData.org', what: 'Live scores', url: 'https://cricketdata.org' },
  { name: 'Wikipedia', what: 'Player photos, where available', url: 'https://www.wikipedia.org' },
  { name: 'Flagpedia', what: 'National flags', url: 'https://flagpedia.net' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

interface ToggleRowProps {
  label: string;
  note: string;
  value: boolean;
  onChange: (on: boolean) => void;
}

/** The whole row is the switch, so it is a large, single target with one spoken label. */
function ToggleRow({ label, note, value, onChange }: ToggleRowProps) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      accessibilityHint={note}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowNote}>{note}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.tensionLow }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.border}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const haptics = useSettings((s) => s.haptics);
  const setHaptics = useSettings((s) => s.setHaptics);
  const alerts = useSettings((s) => s.alerts);
  const setAlerts = useSettings((s) => s.setAlerts);
  const watched = useSettings((s) => s.watched.length);
  const clearWatched = useSettings((s) => s.clearWatched);
  const [blocked, setBlocked] = useState(false);
  const { bottom } = useSafeAreaInsets();

  const changeHaptics = (on: boolean) => {
    setHaptics(on);
    // A small tap confirms what "on" feels like.
    if (on && onPhone) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const changeAlerts = async (on: boolean) => {
    setAlerts(on);
    if (on && notificationsSupported) setBlocked(!(await ensureNotificationPermission()));
  };

  let alertNote = `A notification when a match you follow crosses ${TENSE_AT}.`;
  if (alerts && blocked) alertNote = 'Notifications are off for Match Pulse in your phone settings.';
  else if (!notificationsSupported) alertNote = 'On the web, alerts show inside the app while it is open.';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel="Back to matches"
          hitSlop={8}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <BackIcon />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Settings
        </Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space.xxl + bottom }]}>
        <Section title="Your voice">
          <Text style={styles.cardNote}>
            Used for alerts, briefs and answers everywhere. You can still change them on any match.
          </Text>
          <VoicePicker />
        </Section>

        <Section title="Alerts">
          <ToggleRow
            label="Tension alerts"
            note={alertNote}
            value={alerts}
            onChange={(on) => void changeAlerts(on)}
          />
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Matches you follow</Text>
              <Text style={styles.rowNote}>
                {watched === 0
                  ? 'None yet. Turn on "Alert me if it gets tense" on any match.'
                  : `${watched} match${watched === 1 ? '' : 'es'}`}
              </Text>
            </View>
            {watched > 0 && (
              <Pressable
                onPress={clearWatched}
                accessibilityRole="button"
                accessibilityLabel="Stop following all matches"
                style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
              >
                <Text style={styles.smallButtonText}>Clear</Text>
              </Pressable>
            )}
          </View>
        </Section>

        <Section title="Feel">
          <ToggleRow
            label="Haptics"
            note={onPhone ? 'A buzz on sixes and wickets.' : 'A buzz on sixes and wickets, on phones only.'}
            value={haptics}
            onChange={changeHaptics}
          />
        </Section>

        <Section title="About">
          <Text style={styles.cardNote}>
            Match Pulse reads the match for you: how tense it is, why a moment matters and what to watch for.
            Lines marked as written by AI come only from the match facts.
          </Text>
          {SOURCES.map((source) => (
            <Pressable
              key={source.name}
              onPress={() => void Linking.openURL(source.url)}
              accessibilityRole="link"
              accessibilityLabel={`${source.name}: ${source.what}`}
              style={({ pressed }) => [styles.source, pressed && styles.pressed]}
            >
              <Text style={styles.sourceName}>{source.name}</Text>
              <Text style={styles.rowNote}>{source.what}</Text>
            </Pressable>
          ))}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  back: { width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.title, fontSize: 24, lineHeight: 30, color: colors.text },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  section: { gap: space.sm },
  sectionTitle: { ...type.label, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  cardNote: { ...type.body, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TAP_TARGET },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  rowNote: { ...type.small, color: colors.muted },
  divider: { height: 1, backgroundColor: colors.border },
  smallButton: {
    minHeight: TAP_TARGET,
    paddingHorizontal: space.lg,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  smallButtonText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  source: { minHeight: TAP_TARGET, justifyContent: 'center', gap: 2 },
  sourceName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.info },
  pressed: { opacity: 0.75 },
});
