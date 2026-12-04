import { useColorScheme } from 'react-native';
import { palette, spacing, radius, fontSize } from '@mandimart/shared';
export const useTheme = () => {
  const dark = useColorScheme() === 'dark';
  const base = dark ? palette.dark : palette.light;
  // hairline border + very light shadow instead of floating cards
  const shadow = { borderWidth: 1, borderColor: base.border, ...(dark ? {} : { shadowColor: '#000000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 1 }, elevation: 1 }) };
  const c = { ...base, tint: dark ? palette.tintDark : palette.tint };
  return { dark, shadow, c, spacing, radius, fontSize };
};
export type Colors = ReturnType<typeof useTheme>['c'];
