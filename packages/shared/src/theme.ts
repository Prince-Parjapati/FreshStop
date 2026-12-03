// Design tokens: "ink & brass on warm paper". Warm neutral surfaces, a near-black ink as the primary action colour,
// antique brass for emphasis and a deep claret for money-out / danger. Deliberately no green, blue or orange.
// Body text keeps >= 4.5:1 contrast in both light and dark.
export const palette = {
  light: {
    bg: '#F4F1EC', surface: '#FFFFFF', surfaceAlt: '#FAF8F5', text: '#1C1A18', muted: '#6B655D', border: '#E3DED6',
    primary: '#2B2724', onPrimary: '#FFFFFF', primaryDark: '#1C1A18', soft: '#EEEAE3',
    accent: '#8A6A2F', accentSoft: '#F3EBD9', danger: '#9A2F3C', dangerSoft: '#F6E8EA',
    hero: '#2A2320', heroText: '#FFFFFF', heroMuted: '#FFFFFFB3', heroAccent: '#D8BE86',
  },
  dark: {
    bg: '#121110', surface: '#1B1917', surfaceAlt: '#211E1B', text: '#EFEAE2', muted: '#A39C91', border: '#2D2926',
    primary: '#E2D3B3', onPrimary: '#1C1A18', primaryDark: '#C9B88F', soft: '#26221F',
    accent: '#C9A75E', accentSoft: '#2E261A', danger: '#E58A94', dangerSoft: '#341D21',
    hero: '#241E1B', heroText: '#FFFFFF', heroMuted: '#FFFFFFB3', heroAccent: '#D8BE86',
  },
  // Muted, desaturated tints for icon badges: ink, brass, claret, umber, plum, slate.
  tint: { ink: '#2B2724', brass: '#8A6A2F', claret: '#9A2F3C', umber: '#6F4E37', plum: '#5E3A55', slate: '#585B66' },
  tintDark: { ink: '#E2D3B3', brass: '#C9A75E', claret: '#E58A94', umber: '#C79A78', plum: '#C79AB8', slate: '#A9ACB8' },
} as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 10, lg: 14, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 13, md: 15, lg: 17, xl: 21, xxl: 28 } as const;
