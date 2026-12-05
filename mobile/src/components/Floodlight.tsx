import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * Stadium-at-night backdrop: soft floodlight glows from the top corners and a faint pitch strip.
 * Purely decorative; sits behind hero content.
 */
export function Floodlight({ pitch = true, intensity = 1 }: { pitch?: boolean; intensity?: number }) {
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="flood" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.16 * intensity} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={12} cy={-6} rx={46} ry={40} fill="url(#flood)" />
        <Ellipse cx={88} cy={-6} rx={46} ry={40} fill="url(#flood)" />
        {pitch && <Rect x={45.5} y={18} width={9} height={82} fill="#E8D9A8" opacity={0.05} />}
      </Svg>
    </View>
  );
}
