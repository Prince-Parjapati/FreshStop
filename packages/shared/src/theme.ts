// Design tokens: "red, black & white". Clean cool-white surfaces, true-black ink for text and headers, one vivid red for actions
// and emphasis, and a darker crimson reserved for errors / money owed so the brand red never reads as a warning.
// Every text pair is checked: body text >= 7:1, muted and button text >= 4.5:1, in both light and dark.
export const palette = {
  light: {
    bg: '#F6F6F7', surface: '#FFFFFF', surfaceAlt: '#FAFAFB', text: '#0B0B0C', muted: '#5B5B63', border: '#E6E6EA',
    primary: '#D71920', onPrimary: '#FFFFFF', primaryDark: '#B01218', soft: '#F1F1F3',
    accent: '#C4121A', accentSoft: '#FDECEC', danger: '#9E1520', dangerSoft: '#FBE9EA',
    hero: '#0E0E10', heroText: '#FFFFFF', heroMuted: '#FFFFFFB3', heroAccent: '#FF7A82',
  },
  dark: {
    bg: '#0A0A0B', surface: '#151517', surfaceAlt: '#1B1B1E', text: '#F5F5F6', muted: '#A3A3AB', border: '#2A2A2E',
    primary: '#FF4D57', onPrimary: '#0A0A0B', primaryDark: '#E03843', soft: '#232326',
    accent: '#FF6B73', accentSoft: '#2A1416', danger: '#FF8A91', dangerSoft: '#2E1416',
    hero: '#16161A', heroText: '#FFFFFF', heroMuted: '#FFFFFFB3', heroAccent: '#FF7A82',
  },
  // Icon-badge tints: only reds, black and greys. (Key names are historical: ink=black, brass=red, claret=crimson, umber=rose, plum=maroon, slate=zinc.)
  tint: { ink: '#111113', brass: '#D71920', claret: '#9E1520', umber: '#C4414C', plum: '#6B1F2B', slate: '#52525B' },
  tintDark: { ink: '#F5F5F6', brass: '#FF4D57', claret: '#FF8A91', umber: '#F08A92', plum: '#D98A95', slate: '#A1A1AA' },
} as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 12, lg: 18, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 13, md: 15, lg: 17, xl: 21, xxl: 28 } as const;
