// Design tokens: calm, finance-grade. Neutral slate surfaces, deep forest green as the single brand colour,
// semantic red/amber only for money-out and warnings. Light + dark are kept at >= 4.5:1 for body text.
export const palette = {
  primary: '#0B6E4F', primaryDark: '#085A41', primarySoft: '#E6F2EC',
  accent: '#B7791F', accentSoft: '#FBF3E0',
  receivable: '#0B6E4F', payable: '#B42318',
  light: { bg: '#F6F7F8', surface: '#FFFFFF', text: '#101828', muted: '#5B6573', border: '#E4E7EC', hero: '#0B3B2E', heroText: '#FFFFFF' },
  dark: { bg: '#0B0F0E', surface: '#141A18', text: '#ECF0EE', muted: '#9AA6A1', border: '#232C29', hero: '#0F3B2E', heroText: '#FFFFFF' },
  danger: '#B42318', warning: '#B7791F', info: '#1D4ED8', purple: '#6D28D9', sky: '#0369A1',
} as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 10, lg: 14, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 13, md: 15, lg: 17, xl: 21, xxl: 28 } as const;
