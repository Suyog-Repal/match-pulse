import type { ColorValue } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { colors } from '../theme/colors';

/** One stroke style for every icon: 24 grid, 1.8 stroke, round caps. Decorative, so hidden from screen readers. */
interface IconProps {
  size?: number;
  color?: ColorValue;
  filled?: boolean;
}

const stroke = { strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function BellIcon({ size = 22, color = colors.text, filled = false }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"
        stroke={color}
        fill={filled ? color : 'none'}
        {...stroke}
      />
      <Path d="M10 20.5a2.2 2.2 0 0 0 4 0" stroke={color} fill="none" {...stroke} />
    </Svg>
  );
}

export function BallIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Circle cx={12} cy={12} r={8.5} stroke={color} fill="none" {...stroke} />
      <Path
        d="M8.2 5.2c2.3 4.2 2.3 9.4 0 13.6M15.8 5.2c-2.3 4.2-2.3 9.4 0 13.6"
        stroke={color}
        fill="none"
        {...stroke}
      />
    </Svg>
  );
}

export function StumpsIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Line x1={7} y1={6} x2={7} y2={20} stroke={color} {...stroke} />
      <Line x1={12} y1={6} x2={12} y2={20} stroke={color} {...stroke} />
      <Line x1={17} y1={6} x2={17} y2={20} stroke={color} {...stroke} />
      <Rect x={6} y={4} width={12} height={1.6} rx={0.8} fill={color} />
    </Svg>
  );
}

export function PulseIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path d="M3 12h4l2.5-6 5 12 2.5-6h4" stroke={color} fill="none" {...stroke} />
    </Svg>
  );
}

export function StoryIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Rect x={5} y={3.5} width={14} height={17} rx={2.5} stroke={color} fill="none" {...stroke} />
      <Path d="M8.5 8h7M8.5 12h7M8.5 16h4" stroke={color} {...stroke} />
    </Svg>
  );
}

export function PlayersIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Circle cx={9} cy={8.5} r={3.2} stroke={color} fill="none" {...stroke} />
      <Path d="M3.5 19a5.5 5.5 0 0 1 11 0" stroke={color} fill="none" {...stroke} />
      <Circle cx={16.5} cy={9.5} r={2.6} stroke={color} fill="none" {...stroke} />
      <Path d="M15.5 14.2A4.6 4.6 0 0 1 20.5 19" stroke={color} fill="none" {...stroke} />
    </Svg>
  );
}

export function AskIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d="M4.5 6.5a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H11l-4.5 4v-4h0a3 3 0 0 1-2-3v-6Z"
        stroke={color}
        fill="none"
        {...stroke}
      />
      <Path d="M10.2 8.2a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.7-.8 1.3" stroke={color} fill="none" {...stroke} />
      <Circle cx={12} cy={13.3} r={0.5} fill={color} />
    </Svg>
  );
}

export function BackIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path d="M14.5 5.5 8 12l6.5 6.5" stroke={color} fill="none" {...stroke} />
    </Svg>
  );
}

export function WifiOffIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d="M3 3l18 18M8.5 12.6a5.5 5.5 0 0 1 4.2-1.1M5 9.3a10 10 0 0 1 3.2-2M12.5 6.3A10 10 0 0 1 19 9.3"
        stroke={color}
        fill="none"
        {...stroke}
      />
      <Circle cx={12} cy={17.5} r={1.2} fill={color} />
    </Svg>
  );
}

export function SlidersIcon({ size = 22, color = colors.text }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Line x1={4} y1={7} x2={20} y2={7} stroke={color} {...stroke} />
      <Line x1={4} y1={17} x2={20} y2={17} stroke={color} {...stroke} />
      <Circle cx={9} cy={7} r={2.4} stroke={color} fill={colors.background} {...stroke} />
      <Circle cx={15} cy={17} r={2.4} stroke={color} fill={colors.background} {...stroke} />
    </Svg>
  );
}
