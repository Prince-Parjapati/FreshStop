import { useColorScheme } from 'react-native';
import { palette, spacing, radius, fontSize } from '@mandimart/shared';
export const useTheme = () => {
  const dark = useColorScheme() === 'dark';
  const c = dark ? palette.dark : palette.light;
  // hairline border + very light shadow instead of floating cards
  const shadow = { borderWidth: 1, borderColor: c.border, ...(dark ? {} : { shadowColor: '#101828', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 1 }, elevation: 1 }) };
  return { dark, shadow, c: { ...c, primary: dark ? '#1FA177' : palette.primary, primaryDark: palette.primaryDark, accent: dark ? '#E0A53A' : palette.accent, danger: dark ? '#F97066' : palette.danger, info: palette.info, purple: palette.purple, sky: palette.sky, soft: dark ? '#14281F' : palette.primarySoft, dangerSoft: dark ? '#331412' : '#FEF3F2', accentSoft: dark ? '#33280C' : palette.accentSoft }, spacing, radius, fontSize };
};
