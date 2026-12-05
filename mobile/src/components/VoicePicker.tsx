import { StyleSheet, Text, View } from 'react-native';

import { LANGUAGES, TONES, useSettings } from '../state/settings';
import { colors } from '../theme/colors';
import { space, type } from '../theme/tokens';
import { Chip } from './Chip';

/** Language and tone chips. Both are app-wide settings, so every tab speaks the same way. */
export function VoicePicker({ showTone = true }: { showTone?: boolean }) {
  const language = useSettings((s) => s.language);
  const tone = useSettings((s) => s.tone);
  const setLanguage = useSettings((s) => s.setLanguage);
  const setTone = useSettings((s) => s.setTone);
  return (
    <View style={styles.wrap}>
      <View style={styles.group}>
        <Text style={styles.label}>LANGUAGE</Text>
        <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Language">
          {LANGUAGES.map((l) => (
            <Chip
              key={l.value}
              label={l.label}
              selected={language === l.value}
              onPress={() => setLanguage(l.value)}
            />
          ))}
        </View>
      </View>
      {showTone && (
        <View style={styles.group}>
          <Text style={styles.label}>TONE</Text>
          <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Tone">
            {TONES.map((t) => (
              <Chip
                key={t.value}
                label={t.label}
                selected={tone === t.value}
                onPress={() => setTone(t.value)}
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  group: { gap: space.sm },
  label: { ...type.label, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
