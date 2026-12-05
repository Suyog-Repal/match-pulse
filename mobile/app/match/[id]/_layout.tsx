import { Tabs, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useMatchInfo } from '../../../src/api/queries';
import { AskIcon, PlayersIcon, PulseIcon, StoryIcon } from '../../../src/components/icons';
import { MatchHeader } from '../../../src/components/MatchHeader';
import { colors } from '../../../src/theme/colors';
import { fonts } from '../../../src/theme/tokens';

export default function MatchLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: info, isPending } = useMatchInfo(id);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <MatchHeader info={info} loading={isPending} />
      <Tabs
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.background },
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
          tabBarActiveTintColor: colors.text,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: 'Pulse', tabBarIcon: ({ color }) => <PulseIcon color={color} /> }}
        />
        <Tabs.Screen
          name="catchup"
          options={{ title: 'Catch up', tabBarIcon: ({ color }) => <StoryIcon color={color} /> }}
        />
        <Tabs.Screen
          name="players"
          options={{ title: 'Players', tabBarIcon: ({ color }) => <PlayersIcon color={color} /> }}
        />
        <Tabs.Screen
          name="explain"
          options={{ title: 'Explain', tabBarIcon: ({ color }) => <AskIcon color={color} /> }}
        />
      </Tabs>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
