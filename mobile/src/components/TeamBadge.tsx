import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Team } from '../api/types';
import { colors, darken } from '../theme/colors';
import { fonts } from '../theme/tokens';

/** Nations show their flag (flagcdn.com), franchises a colour monogram. Never a team or league logo. */
export const TeamBadge = memo(function TeamBadge({ team, size = 56 }: { team: Team; size?: number }) {
  const ring = { width: size, height: size, borderRadius: size / 2, borderColor: team.color };
  return (
    <View style={[styles.ring, ring]} accessibilityLabel={team.name} accessible>
      {team.flag ? (
        <Image
          source={{ uri: `https://flagcdn.com/w160/${team.flag}.png` }}
          style={{ width: size - 6, height: size - 6, borderRadius: (size - 6) / 2 }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View
          style={[
            styles.monogram,
            {
              width: size - 6,
              height: size - 6,
              borderRadius: (size - 6) / 2,
              backgroundColor: darken(team.color, 0.25),
            },
          ]}
        >
          <Text
            style={[styles.code, { fontSize: Math.round(size * 0.32) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {size < 30 ? team.code.charAt(0) : team.code}
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  ring: { borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  monogram: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  code: { color: colors.white, fontFamily: fonts.scoreBold, letterSpacing: 0.5 },
});
