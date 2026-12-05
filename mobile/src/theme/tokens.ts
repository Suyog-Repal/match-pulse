import type { TextStyle } from 'react-native';

export const radius = { card: 20, chip: 999, badge: 6, small: 12 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const duration = { fast: 150, base: 300, slow: 600 } as const;
export const TAP_TARGET = 44;

/** Family names are the keys loaded with useFonts in app/_layout.tsx. */
export const fonts = {
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  score: 'BarlowCondensed_600SemiBold',
  scoreBold: 'BarlowCondensed_700Bold',
} as const;

const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

export const type = {
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  section: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 0.8 },
  code: {
    fontFamily: fonts.scoreBold,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.5,
    fontVariant: tabular,
  },
  number: { fontFamily: fonts.scoreBold, fontSize: 18, lineHeight: 22, fontVariant: tabular },
} satisfies Record<string, TextStyle>;
