import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { usePreferences } from '@/core/preferences/preferences-store';
import { darkColors, lightColors, type ThemeColors } from './tokens';

export interface AppTheme {
  dark: boolean;
  colors: ThemeColors;
}

const ThemeContext = createContext<AppTheme>({ dark: false, colors: lightColors });

export function AppThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const pref = usePreferences((s) => s.theme);
  const dark = pref === 'system' ? system === 'dark' : pref === 'dark';
  const value = useMemo<AppTheme>(() => ({ dark, colors: dark ? darkColors : lightColors }), [dark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useAppTheme = () => useContext(ThemeContext);
