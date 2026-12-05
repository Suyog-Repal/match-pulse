import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, darken } from '../theme/colors';
import { fonts } from '../theme/tokens';

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0].charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}

interface Props {
  name: string;
  color: string;
  /** Wikipedia / Wikimedia thumbnail only. */
  photo?: string | null;
  size?: number;
}

/** Player avatar: a Wikipedia thumbnail inside a team-colour ring, or initials on the team colour. */
export const Avatar = memo(function Avatar({ name, color, photo, size = 48 }: Props) {
  const inner = size - 6;
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={{ width: inner, height: inner, borderRadius: inner / 2 }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
        />
      ) : (
        <View
          style={[
            styles.initials,
            { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: darken(color, 0.35) },
          ]}
        >
          <Text style={[styles.text, { fontSize: Math.round(size * 0.36) }]}>{initials(name)}</Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  ring: { borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  initials: { alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fonts.scoreBold, color: colors.white, letterSpacing: 0.5 },
});
