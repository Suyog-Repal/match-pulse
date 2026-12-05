import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TENSE_AT, ensureNotificationPermission, notificationsSupported } from '../../alerts/notify';
import { useSettings } from '../../state/settings';
import { colors, withAlpha } from '../../theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../theme/tokens';
import { BellIcon } from '../icons';

/** "Alert me if it gets tense": remembers the match and asks for notification permission when needed. */
export function AlertMeCard({ matchId }: { matchId: string }) {
  const watching = useSettings((s) => s.alerts && s.watched.includes(matchId));
  const setWatched = useSettings((s) => s.setWatched);
  const [blocked, setBlocked] = useState(false);

  const toggle = async () => {
    if (watching) {
      setWatched(matchId, false);
      return;
    }
    setWatched(matchId, true);
    if (notificationsSupported) setBlocked(!(await ensureNotificationPermission()));
  };

  let note = `We will let you know when tension crosses ${TENSE_AT}.`;
  if (watching && blocked)
    note = 'Notifications are off for Match Pulse in your settings. Alerts still show in the app.';
  else if (watching && !notificationsSupported)
    note = 'On the web, alerts show inside the app while it is open.';
  else if (watching) note = `On. We will ping you when tension crosses ${TENSE_AT}.`;

  return (
    <View style={[styles.card, watching && styles.on]}>
      <View style={styles.icon}>
        <BellIcon filled={watching} color={watching ? colors.tensionMid : colors.text} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>Alert me if it gets tense</Text>
        <Text style={styles.note} accessibilityLiveRegion="polite">
          {note}
        </Text>
      </View>
      <Pressable
        onPress={() => void toggle()}
        accessibilityRole="switch"
        accessibilityState={{ checked: watching }}
        accessibilityLabel="Alert me if it gets tense"
        style={({ pressed }) => [styles.button, watching && styles.buttonOn, pressed && { opacity: 0.8 }]}
      >
        <Text style={[styles.buttonText, watching && styles.buttonTextOn]}>
          {watching ? 'On' : 'Turn on'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  on: { borderColor: colors.tensionMid, backgroundColor: withAlpha(colors.tensionMid, 0.08) },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  note: { ...type.small, color: colors.muted },
  button: {
    minHeight: TAP_TARGET,
    minWidth: 76,
    paddingHorizontal: space.md,
    borderRadius: radius.chip,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonOn: { backgroundColor: colors.tensionMid },
  buttonText: { ...type.bodyStrong, color: colors.onLight },
  buttonTextOn: { color: colors.onLight },
});
