import { Tabs, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTenseAlert } from '../../../src/alerts/notify';
import { AlertBanner } from '../../../src/components/pulse/AlertBanner';
import { AskIcon, PlayersIcon, PulseIcon, StoryIcon } from '../../../src/components/icons';
import { MatchHeader } from '../../../src/components/MatchHeader';
import { MatchIdContext } from '../../../src/match/MatchIdContext';
import { ReplayTicker } from '../../../src/match/ReplayTicker';
import { useMatchFeed } from '../../../src/match/useMatchFeed';
import { useSettings } from '../../../src/state/settings';
import { colors } from '../../../src/theme/colors';
import { fonts } from '../../../src/theme/tokens';

export default function MatchLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const feed = useMatchFeed(id);
  const language = useSettings((s) => s.language);
  const [home, away] = feed.info?.teams ?? [];
  useTenseAlert(
    id,
    feed.board ? feed.tension : undefined,
    home && away ? `${home.code} vs ${away.code} is getting tense` : 'A match is getting tense',
    feed.board?.result ?? feed.board?.statusLine ?? 'Tension just crossed 70.',
  );

  return (
    <MatchIdContext value={id}>
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <ReplayTicker matchId={id} />
        <MatchHeader info={feed.info} loading={feed.isPending && !feed.info} />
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
        <AlertBanner moment={feed.latestMoment} language={language} />
      </SafeAreaView>
    </MatchIdContext>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
