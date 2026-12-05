import { useNetInfo } from '@react-native-community/netinfo';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import { radius, space, type } from '../theme/tokens';
import { WifiOffIcon } from './icons';

/** Shown only when the device reports no connection (unknown at start-up counts as online). */
export function OfflineBanner() {
  const { isConnected } = useNetInfo();
  if (isConnected !== false) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <WifiOffIcon size={18} color={colors.tensionMid} />
      <Text style={styles.text}>You are offline. Showing the last scores we had.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.small,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  text: { ...type.small, color: colors.text, flexShrink: 1 },
});
