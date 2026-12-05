import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ensureNotificationPermission, notificationsSupported } from '../alerts/notify';
import { LANGUAGES, useSettings } from '../state/settings';
import { colors } from '../theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../theme/tokens';
import { BellIcon, SlidersIcon } from './icons';

const symbol = require('../../assets/icon.png') as number;

export function HomeHeader() {
  const language = useSettings((s) => s.language);
  const cycleLanguage = useSettings((s) => s.cycleLanguage);
  const alerts = useSettings((s) => s.alerts);
  const setAlerts = useSettings((s) => s.setAlerts);
  const toggleAlerts = () => {
    setAlerts(!alerts);
    if (!alerts && notificationsSupported) void ensureNotificationPermission();
  };
  const current = LANGUAGES.find((l) => l.value === language) ?? LANGUAGES[0];
  const next = LANGUAGES[(LANGUAGES.indexOf(current) + 1) % LANGUAGES.length];

  return (
    <View style={styles.row}>
      <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="Match Pulse">
        <Image source={symbol} style={styles.symbol} contentFit="cover" />
        <Text style={styles.wordmark}>Match Pulse</Text>
      </View>
      <View style={styles.actions}>
        <Pressable
          onPress={cycleLanguage}
          accessibilityRole="button"
          accessibilityLabel={`Language: ${current.label}. Double tap to switch to ${next.label}.`}
          style={({ pressed }) => [styles.langChip, pressed && styles.pressed]}
        >
          <Text style={styles.langText}>{current.short}</Text>
        </Pressable>
        <Pressable
          onPress={toggleAlerts}
          accessibilityRole="switch"
          accessibilityState={{ checked: alerts }}
          accessibilityLabel="Tension alerts"
          accessibilityHint="Alerts you when a match gets tense"
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <BellIcon filled={alerts} color={alerts ? colors.tensionMid : colors.text} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Settings"
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <SlidersIcon />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  symbol: { width: 32, height: 32, borderRadius: 9 },
  wordmark: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, letterSpacing: 0.2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  langChip: {
    minWidth: TAP_TARGET,
    height: 32,
    marginVertical: (TAP_TARGET - 32) / 2,
    paddingHorizontal: space.md,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: { ...type.label, fontSize: 12, color: colors.text },
  iconButton: { width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
