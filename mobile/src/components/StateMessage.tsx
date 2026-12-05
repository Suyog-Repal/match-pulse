import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import { TAP_TARGET, radius, space, type } from '../theme/tokens';

interface Props {
  icon: ReactNode;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}

/** Friendly empty / error state with an optional single action. */
export function StateMessage({ icon, title, body, action }: Props) {
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <View style={styles.icon}>{icon}</View>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      {action && (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.buttonText}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    padding: space.xl,
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    marginBottom: space.xs,
  },
  title: { ...type.section, color: colors.text, textAlign: 'center' },
  body: { ...type.body, color: colors.muted, textAlign: 'center' },
  button: {
    marginTop: space.sm,
    minHeight: TAP_TARGET,
    paddingHorizontal: space.xl,
    borderRadius: radius.chip,
    backgroundColor: colors.text,
    justifyContent: 'center',
  },
  buttonText: { ...type.bodyStrong, color: colors.onLight },
});
