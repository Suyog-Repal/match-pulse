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
