import { useNetInfo } from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItem,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiveTenseWatch } from '../src/alerts/LiveTenseWatch';
import { ApiError } from '../src/api/client';
import { useMatches } from '../src/api/queries';
import type { MatchStatus, MatchSummary } from '../src/api/types';
import { Chip } from '../src/components/Chip';
import { HomeHeader } from '../src/components/HomeHeader';
import { BallIcon, StumpsIcon, WifiOffIcon } from '../src/components/icons';
import { MatchCard } from '../src/components/MatchCard';
import { OfflineBanner } from '../src/components/OfflineBanner';
import { MatchCardSkeleton } from '../src/components/Skeleton';
import { StateMessage } from '../src/components/StateMessage';
import { colors } from '../src/theme/colors';
import { space, type } from '../src/theme/tokens';

const FILTERS: { value: MatchStatus; label: string }[] = [
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'replay', label: 'Replays' },
];
const CAROUSEL_GAP = space.md;
const SLOW_LOAD_MS = 4000;

const EMPTY_COPY: Record<MatchStatus, { title: string; body: string }> = {
  live: { title: 'Nothing live right now', body: 'Relive a classic from Replays while you wait.' },
  upcoming: { title: 'No matches scheduled yet', body: 'Check back soon, or relive a classic from Replays.' },
  replay: { title: 'No replays yet', body: 'Pull down to try again.' },
};

function openMatch(id: string) {
  router.push({ pathname: '/match/[id]', params: { id } });
}

/** After a few seconds of loading, tell the fan the server may be waking up. */
function useSlowLoad(loading: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), SLOW_LOAD_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading]);
  return loading && slow;
}

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const { data, error, isPending, isRefetching, refetch } = useMatches();
  // Android draws edge to edge: keep the last card clear of the navigation bar.
  const { bottom } = useSafeAreaInsets();
  const { isConnected } = useNetInfo();
  const slow = useSlowLoad(isPending);
  const [filter, setFilter] = useState<MatchStatus | null>(null);

  const matches = useMemo(() => data ?? [], [data]);
  const live = useMemo(() => matches.filter((m) => m.status === 'live'), [matches]);
  const counts = useMemo(
    () =>
      Object.fromEntries(FILTERS.map((f) => [f.value, matches.filter((m) => m.status === f.value).length])),
    [matches],
  ) as Record<MatchStatus, number>;

  // Until the fan picks a filter, open on the first one with matches, skipping Live when the carousel
  // above already shows every live match.
  const activeFilter =
    filter ??
    FILTERS.find((f) => counts[f.value] > 0 && !(f.value === 'live' && live.length > 0))?.value ??
    'live';
  const feed = useMemo(() => matches.filter((m) => m.status === activeFilter), [matches, activeFilter]);
  // No live matches: the carousel shows the hottest replays instead of an empty strip.
  const carousel = live.length > 0 ? live : matches.filter((m) => m.status === 'replay').slice(0, 5);

  // One card fills the row; several peek so the fan knows to swipe.
  const cardWidth = carousel.length === 1 ? width - space.lg * 2 : Math.min(width * 0.82, 360);
  const renderCarouselItem: ListRenderItem<MatchSummary> = useCallback(
    ({ item }) => <MatchCard match={item} onPress={openMatch} width={cardWidth} heroHeight={128} />,
    [cardWidth],
  );
  const renderFeedItem: ListRenderItem<MatchSummary> = useCallback(
    ({ item }) => <MatchCard match={item} onPress={openMatch} heroHeight={112} />,
    [],
  );

  const offlineWithoutData = isConnected === false && matches.length === 0;
  // Nothing to show at all: skip the headings and chips and let the message speak.
  const nothingLoaded = !isPending && matches.length === 0 && (error !== null || offlineWithoutData);

  const header = (
    <View style={styles.header}>
      <HomeHeader />
      {live.map((m) => (
        <LiveTenseWatch key={m.id} match={m} />
      ))}
      <OfflineBanner />
      {!nothingLoaded && (
        <View style={styles.sectionHead}>
          <Text style={styles.section} accessibilityRole="header">
            {isPending
              ? 'All Live Now'
              : live.length > 0
                ? `All Live Now (${live.length})`
                : 'Nothing live right now'}
          </Text>
          {!isPending && live.length === 0 && carousel.length > 0 && (
            <Text style={styles.sectionSub}>Relive the most gripping finishes</Text>
          )}
        </View>
      )}
      {isPending ? (
        <View style={styles.skeletonRow}>
          <MatchCardSkeleton width={cardWidth} heroHeight={128} />
          <MatchCardSkeleton width={cardWidth} heroHeight={128} />
        </View>
      ) : (
        !nothingLoaded && (
          <FlatList
            horizontal
            data={carousel}
            keyExtractor={(m) => m.id}
            renderItem={renderCarouselItem}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + CAROUSEL_GAP}
            decelerationRate="fast"
            contentContainerStyle={styles.carousel}
            ItemSeparatorComponent={CarouselGap}
            style={[styles.carouselList, { width }]}
          />
        )
      )}
      {slow && (
        <Text style={styles.hint} accessibilityLiveRegion="polite">
          Waking up the server. The first load can take a few seconds.
        </Text>
      )}
      {!nothingLoaded && (
        <View style={styles.filters} accessibilityRole="tablist">
          {FILTERS.map((f) => (
            <Chip
              key={f.value}
              label={f.label}
              count={isPending ? undefined : counts[f.value]}
              selected={activeFilter === f.value}
              onPress={() => setFilter(f.value)}
            />
          ))}
        </View>
      )}
    </View>
  );

  let empty = null;
  if (isPending) {
    empty = (
      <View style={styles.feedSkeleton}>
        <MatchCardSkeleton heroHeight={112} />
      </View>
    );
  } else if (offlineWithoutData) {
    empty = (
      <StateMessage
        icon={<WifiOffIcon color={colors.tensionMid} />}
        title="You are offline"
        body="Connect to the internet and pull down to load matches."
        action={{ label: 'Try again', onPress: () => void refetch() }}
      />
    );
  } else if (error && matches.length === 0) {
    const timeout = error instanceof ApiError && (error.code === 'timeout' || error.code === 'network');
    empty = (
      <StateMessage
        icon={<StumpsIcon color={colors.tensionHigh} />}
        title={timeout ? 'Cannot reach Match Pulse' : 'Something went wrong'}
        body={
          timeout
            ? 'The server may be waking up. Give it a moment and try again.'
            : 'We could not load matches. Try again.'
        }
        action={{ label: 'Try again', onPress: () => void refetch() }}
      />
    );
  } else {
    const copy = EMPTY_COPY[activeFilter];
    empty = (
      <StateMessage
        icon={<BallIcon color={colors.muted} />}
        title={copy.title}
        body={copy.body}
        action={
          activeFilter !== 'replay' && counts.replay > 0
            ? { label: 'Show replays', onPress: () => setFilter('replay') }
            : undefined
        }
      />
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <FlatList
        data={isPending ? [] : feed}
        keyExtractor={(m) => m.id}
        renderItem={renderFeedItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={FeedGap}
        contentContainerStyle={[styles.content, { paddingBottom: space.xxl + bottom }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.text}
            colors={[colors.tensionHigh]}
            progressBackgroundColor={colors.surface}
          />
        }
        initialNumToRender={6}
        windowSize={7}
      />
    </SafeAreaView>
  );
}

function CarouselGap() {
  return <View style={{ width: CAROUSEL_GAP }} />;
}

function FeedGap() {
  return <View style={{ height: space.lg }} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  header: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  sectionHead: { gap: 2, marginTop: space.sm },
  section: { ...type.title, color: colors.text },
  sectionSub: { ...type.small, color: colors.muted },
  carouselList: { marginHorizontal: -space.lg },
  carousel: { paddingHorizontal: space.lg },
  skeletonRow: { flexDirection: 'row', gap: CAROUSEL_GAP, overflow: 'hidden', marginRight: -space.lg },
  hint: { ...type.small, color: colors.muted },
  filters: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  feedSkeleton: { gap: space.lg },
});
