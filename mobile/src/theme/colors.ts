export const colors = {
  background: '#0B0F14',
  surface: '#151B23',
  surfaceRaised: '#1B232D',
  border: '#2B3540',
  text: '#F2F5F8',
  muted: '#9AA6B2',
  tensionHigh: '#FF5A36',
  tensionMid: '#FFC857',
  tensionLow: '#3DDC97',
  info: '#7DB7FF',
  ballRed: '#E5322D',
  white: '#FFFFFF',
  onLight: '#0B0F14',
} as const;

/** Tension bands match the backend labels: under 40 quiet, 40 to 69 warming up, 70+ edge of your seat. */
export function tensionColor(tension: number): string {
  if (tension >= 70) return colors.tensionHigh;
  if (tension >= 40) return colors.tensionMid;
  return colors.tensionLow;
}

/** `#RRGGBB` plus an alpha between 0 and 1, as `rgba()`. */
export function withAlpha(hex: string, alpha: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Mixes a team colour toward the background so white text on it stays readable. */
export function darken(hex: string, amount: number): string {
  const value = parseInt(hex.replace('#', ''), 16);
  const base = parseInt(colors.background.replace('#', ''), 16);
  const mix = (shift: number) => {
    const c = (value >> shift) & 255;
    const bg = (base >> shift) & 255;
    return Math.round(c + (bg - c) * amount);
  };
  return `#${[16, 8, 0].map((s) => mix(s).toString(16).padStart(2, '0')).join('')}`;
}

function channels(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

/** WCAG relative luminance. */
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const MIN_CONTRAST = 3;
const MIN_DISTANCE = 90;

/** Lifts a dark team colour toward white until it stands out on the background (3:1, as for chart marks). */
function readable(hex: string): string {
  const bg = luminance(colors.background);
  let rgb = channels(hex);
  for (let step = 0; step < 10 && (luminance(toHex(rgb)) + 0.05) / (bg + 0.05) < MIN_CONTRAST; step++) {
    rgb = rgb.map((c) => c + (255 - c) * 0.15) as [number, number, number];
  }
  return toHex(rgb);
}

/** Colours for two teams in a chart: each visible on the dark background, and never two near-identical reds. */
export function teamChartColors(first: string, second: string): [string, string] {
  const a = readable(first);
  const b = readable(second);
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const close = Math.hypot(ar - br, ag - bg, ab - bb) < MIN_DISTANCE;
  return [a, close ? (a === colors.info ? colors.tensionMid : colors.info) : b];
}
