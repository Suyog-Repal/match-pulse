import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { usePlayers } from '../../../src/api/queries';
import type { PlayerCard } from '../../../src/api/types';
import { Chip } from '../../../src/components/Chip';
import { PlayersIcon, StumpsIcon } from '../../../src/components/icons';
import { KeyDuelCard } from '../../../src/components/players/KeyDuelCard';
import { PlayerCardView } from '../../../src/components/players/PlayerCardView';
import { MatchLoadError } from '../../../src/components/MatchLoadError';
import { OfflineBanner } from '../../../src/components/OfflineBanner';
import { SkeletonBlock } from '../../../src/components/Skeleton';
import { StateMessage } from '../../../src/components/StateMessage';
import { useMatchId } from '../../../src/match/MatchIdContext';
import { useMatchFeed } from '../../../src/match/useMatchFeed';
import { colors } from '../../../src/theme/colors';
import { radius, space, type } from '../../../src/theme/tokens';

type Filter = 'all' | string;

export default function PlayersTab() {
  const id = useMatchId();
  const feed = useMatchFeed(id);
  const ready =
    Boolean(feed.info) && feed.mode !== 'upcoming' && !(feed.ballLevel && feed.ballIndex === undefined);
  const players = usePlayers(id, feed.ballIndex, feed.balls[0]?.i, ready, feed.mode === 'live');
  const [filter, setFilter] = useState<Filter>('all');

  const teams = useMemo(() => feed.info?.teams.map((t) => t.code) ?? [], [feed.info]);
  const list = useMemo(() => {
    const all = players.data?.players ?? [];
    return filter === 'all' ? all : all.filter((p) => p.team === filter);
  }, [players.data, filter]);

  if (!feed.info && !feed.isPending) return <MatchLoadError error={feed.error} onRetry={feed.refetch} />;
  if (feed.info && feed.mode === 'upcoming') {
    return (
      <View style={styles.content}>
        <StateMessage
          icon={<PlayersIcon color={colors.info} />}
          title="Players appear at the first ball"
          body="Impact and form lines are built from this match only, so there is nothing to show yet."
        />
      </View>
    );
  }
  if (players.error && !players.data) {
    return (
      <View style={styles.content}>
        <StateMessage
          icon={<StumpsIcon color={colors.tensionHigh} />}
          title="Could not load the players"
          body="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void players.refetch() }}
        />
      </View>
    );
  }

  const scoreLevel = players.data?.coverage === 'score';
  if (scoreLevel && players.data?.players.length === 0) {
    return (
      <View style={styles.content}>
        <StateMessage
          icon={<PlayersIcon color={colors.info} />}
          title="No player detail for this match"
          body="This match has score updates but no ball-by-ball feed, so we cannot rank players yet. Catch up still tells you the story."
        />
      </View>
    );
  }
  const header = (
    <View style={styles.header}>
      <OfflineBanner />
      <Text style={styles.title} accessibilityRole="header">
        Players
      </Text>
      <Text style={styles.subtitle}>Ranked by impact on this match so far.</Text>
      {players.data?.key_duel && (
        <KeyDuelCard
          duel={players.data.key_duel}
          batter={players.data.players.find((p) => p.name === players.data?.key_duel?.batter)}
          bowler={players.data.players.find((p) => p.name === players.data?.key_duel?.bowler)}
        />
      )}
      {scoreLevel && (
        <Text style={styles.note}>
          This match has no ball-by-ball feed, so player numbers are not available yet.
        </Text>
      )}
      {teams.length === 2 && !scoreLevel && (
        <View style={styles.filters} accessibilityRole="radiogroup" accessibilityLabel="Filter by team">
          <Chip label="Both teams" selected={filter === 'all'} onPress={() => setFilter('all')} />
          {teams.map((code) => (
            <Chip key={code} label={code} selected={filter === code} onPress={() => setFilter(code)} />
          ))}
        </View>
      )}
    </View>
  );

  if (!players.data) {
    return (
      <View style={styles.content} accessible accessibilityLabel="Loading players">
        {header}
        {[0, 1, 2].map((k) => (
          <SkeletonBlock key={k} width="100%" height={150} rounded={radius.card} />
        ))}
      </View>
    );
  }

  return (
    <FlatList
      data={list}
      keyExtractor={(p) => p.id}
      renderItem={renderItem}
      ListHeaderComponent={header}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={Gap}
      initialNumToRender={6}
      windowSize={7}
    />
  );
}

const renderItem: ListRenderItem<PlayerCard> = ({ item }) => <PlayerCardView player={item} />;

function Gap() {
  return <View style={{ height: space.md }} />;
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  header: { gap: space.md, marginBottom: space.md },
  title: { ...type.title, fontSize: 26, lineHeight: 32, color: colors.text },
  subtitle: { ...type.body, color: colors.muted, marginTop: -space.sm },
  note: { ...type.small, color: colors.muted },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
