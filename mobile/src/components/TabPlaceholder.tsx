import { StyleSheet, View } from 'react-native';

import { colors } from '../theme/colors';
import { space } from '../theme/tokens';
import { BallIcon } from './icons';
import { StateMessage } from './StateMessage';

/** Temporary body for tabs built in a later phase (Catch up, Players, Explain arrive in phase 6). */
export function TabPlaceholder({ title }: { title: string }) {
  return (
    <View style={styles.wrap}>
      <StateMessage
        icon={<BallIcon color={colors.muted} />}
        title={title}
        body="Coming in the next update."
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { padding: space.lg } });
