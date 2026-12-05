import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import type { MatchStatus } from '../../api/types';
import { SPEEDS } from '../../match/replayClock';
import type { ReplayControls, Scoreboard as Board } from '../../match/useMatchFeed';
import { colors } from '../../theme/colors';
import { TAP_TARGET, fonts, radius, space, type } from '../../theme/tokens';
import { StatusBadge } from '../StatusBadge';

function PlayPauseIcon({ playing }: { playing: boolean }) {
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {playing ? (
        <>
          <Rect x={6} y={5} width={4} height={14} rx={1.2} fill={colors.onLight} />
          <Rect x={14} y={5} width={4} height={14} rx={1.2} fill={colors.onLight} />
        </>
      ) : (
        <Path
          d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"
          fill={colors.onLight}
        />
      )}
    </Svg>
  );
}

function Controls({ replay }: { replay: ReplayControls }) {
  return (
    <View style={styles.controls}>
      <Pressable
        onPress={replay.atEnd ? replay.restart : replay.toggle}
        accessibilityRole="button"
        accessibilityLabel={replay.atEnd ? 'Watch again' : replay.playing ? 'Pause replay' : 'Play replay'}
        style={({ pressed }) => [styles.play, pressed && styles.pressed]}
      >
        <PlayPauseIcon playing={replay.playing} />
      </Pressable>
      <View style={styles.speeds} accessibilityRole="radiogroup" accessibilityLabel="Replay speed">
        {SPEEDS.map((speed) => {
          const selected = replay.speed === speed;
          return (
            <Pressable
              key={speed}
              onPress={() => replay.setSpeed(speed)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${speed} times speed`}
              style={({ pressed }) => [styles.speed, selected && styles.speedOn, pressed && styles.pressed]}
            >
              <Text style={[styles.speedText, selected && styles.speedTextOn]}>{speed}x</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface Props {
  board: Board;
  status: MatchStatus;
  replay: ReplayControls | null;
  stale: boolean;
}

/** Sticky stadium scoreboard: "ENG 148/5", overs, target, the need line and the replay controls. */
export function Scoreboard({ board, status, replay, stale }: Props) {
  const scoreLabel = `${board.batting} ${board.score} for ${board.wickets}, ${board.overs} overs${
    board.target ? `, chasing ${board.target}` : ''
  }`;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.scoreBlock} accessible accessibilityLabel={scoreLabel}>
          <Text style={styles.score}>
            <Text style={styles.code}>{board.batting} </Text>
            {board.score}/{board.wickets}
          </Text>
          <Text style={styles.meta}>
            {board.overs} ov{board.target ? `  ·  Target ${board.target}` : ''}
          </Text>
        </View>
        <StatusBadge status={status} />
      </View>
      <Text style={styles.status} accessibilityLiveRegion="polite" numberOfLines={1}>
        {board.result ?? board.statusLine}
        {stale ? '  ·  last known score' : ''}
      </Text>
      {replay && <Controls replay={replay} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: 4,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  scoreBlock: { flexShrink: 1 },
  score: { ...type.number, fontSize: 44, lineHeight: 48, color: colors.text },
  code: { ...type.number, fontSize: 44, lineHeight: 48, color: colors.muted },
  meta: { ...type.number, fontSize: 18, color: colors.muted },
  status: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.text, marginTop: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  play: {
    width: TAP_TARGET,
    height: TAP_TARGET,
    borderRadius: TAP_TARGET / 2,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speeds: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
  },
  speed: {
    minWidth: TAP_TARGET + 8,
    height: TAP_TARGET - 4,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedOn: { backgroundColor: colors.surfaceRaised },
  speedText: { ...type.number, fontSize: 17, color: colors.muted },
  speedTextOn: { color: colors.text },
  pressed: { opacity: 0.75 },
});
