import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BallIcon } from '../../../src/components/icons';
import { startsAtLabel } from '../../../src/components/MatchCard';
import { MatchLoadError } from '../../../src/components/MatchLoadError';
import { MatchOverview } from '../../../src/components/MatchOverview';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { SixBurst, WicketFlash } from '../../../src/components/pulse/Celebrations';
import { MomentsFeed } from '../../../src/components/pulse/MomentsFeed';
import { NextMoment } from '../../../src/components/pulse/NextMoment';
import { OverStrip } from '../../../src/components/pulse/OverStrip';
import { RunsChart } from '../../../src/components/pulse/RunsChart';
import { Scoreboard } from '../../../src/components/pulse/Scoreboard';
import { TensionGauge } from '../../../src/components/pulse/TensionGauge';
import { WhyItMatters } from '../../../src/components/pulse/WhyItMatters';
import { WinBar } from '../../../src/components/pulse/WinBar';
import { WinChart } from '../../../src/components/pulse/WinChart';
import { WormChart } from '../../../src/components/pulse/WormChart';
import { SkeletonBlock } from '../../../src/components/Skeleton';
import { StateMessage } from '../../../src/components/StateMessage';
import { isDecisive } from '../../../src/match/format';
import { useMatchId } from '../../../src/match/MatchIdContext';
import { useMatchFeed } from '../../../src/match/useMatchFeed';
import { useSettings } from '../../../src/state/settings';
import { colors } from '../../../src/theme/colors';
import { radius, space } from '../../../src/theme/tokens';

function PulseSkeleton() {
  return (
    <View style={styles.content} accessibilityLabel="Loading match" accessible>
      <SkeletonBlock width="70%" height={48} />
      <SkeletonBlock width={260} height={170} rounded={130} />
      <SkeletonBlock width="100%" height={110} rounded={radius.card} />
      <SkeletonBlock width="100%" height={180} rounded={radius.card} />
    </View>
  );
}

export default function PulseTab() {
  const id = useMatchId();
  const feed = useMatchFeed(id);
  const language = useSettings((s) => s.language);
  const haptics = useSettings((s) => s.haptics);
  const { info, board } = feed;

  if (!info || (feed.isPending && !board)) {
    if (feed.isPending) return <PulseSkeleton />;
    return <MatchLoadError error={feed.error} onRetry={feed.refetch} />;
  }

  const refresh = (
    <RefreshControl
      refreshing={false}
      onRefresh={feed.refetch}
      tintColor={colors.text}
      colors={[colors.tensionHigh]}
    />
  );

  if (feed.mode === 'upcoming' || !board) {
    return (
      <ScrollView contentContainerStyle={styles.content} refreshControl={refresh}>
        <OfflineBanner />
        <StateMessage
          icon={<BallIcon color={colors.info} />}
          title={startsAtLabel(info.starts_at) ?? 'Starting soon'}
          body="The Tension Meter wakes up with the first ball. Come back then, or set an alert from Catch up."
        />
        <MatchOverview info={info} />
      </ScrollView>
    );
  }

  const decisive = [...feed.moments].reverse().find(isDecisive);
  const battingFirst = info.teams.find((t) => t.code === info.batting_first);
  const chasing = info.teams.find((t) => t.code === info.chasing);
  const jumps = feed.replay?.jumps ?? 0;
  return (
    <View style={styles.screen}>
      <ScrollView stickyHeaderIndices={[0]} refreshControl={feed.mode === 'live' ? refresh : undefined}>
        <Scoreboard board={board} status={feed.mode} replay={feed.replay} stale={feed.stale} />
        <View style={styles.content}>
          <OfflineBanner />
          <View style={styles.gaugeWrap}>
            <SixBurst ball={feed.ball} jumps={jumps} haptics={haptics} />
            <TensionGauge tension={feed.tension} label={feed.tensionLabel} shimmerKey={decisive?.i ?? -1} />
            <WinBar teams={info.teams} batting={board.batting} winProb={feed.winProb} />
          </View>
          {feed.ballLevel && feed.ball && <OverStrip balls={feed.balls} current={feed.ball} />}
          <WhyItMatters
            moment={feed.latestMoment}
            language={language}
            tension={feed.tension}
            statusLine={board.statusLine}
          />
          {feed.replay && <NextMoment next={feed.nextMoment} replay={feed.replay} />}
          {feed.ballLevel && feed.balls.length > 0 && (
            <WormChart balls={feed.balls} moments={feed.moments} language={language} />
          )}
          {battingFirst && chasing && feed.firstInnings.length > 0 && (
            <>
              <WinChart
                first={battingFirst}
                second={chasing}
                firstInnings={feed.firstInnings}
                chase={feed.balls}
              />
              <RunsChart
                first={battingFirst}
                second={chasing}
                firstInnings={feed.firstInnings}
                chase={feed.balls}
                target={info.target}
              />
            </>
          )}
          <MomentsFeed moments={feed.moments} language={language} />
          <MatchOverview info={info} />
        </View>
      </ScrollView>
      <WicketFlash ball={feed.ball} jumps={jumps} haptics={haptics} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  gaugeWrap: { alignItems: 'center', paddingTop: space.sm, gap: space.xs },
});
