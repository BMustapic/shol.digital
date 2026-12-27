import { usePathname } from 'expo-router';
import { createContext, use, useEffect, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { Palette, type Colors, type Scheme } from '@/constants/theme';

import { useStore } from './store';

type Theme = { scheme: Scheme; colors: Colors };

const ThemeContext = createContext<Theme>({ scheme: 'light', colors: Palette.light });

/** Follows the device unless Light or Dark was chosen in Settings. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { settings, name } = useStore();
  const device = useColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = settings.theme === 'system' ? device : settings.theme;
  const colors = Palette[scheme];

  // The bar behind the clock continues whatever is at the top of the screen.
  const onHome = usePathname() === '/' && name !== null;
  const barColor = onHome ? colors.heroTop : colors.background;
  useEffect(() => {
    document.documentElement.style.colorScheme = scheme;
    document.body.style.backgroundColor = colors.background;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barColor);
  }, [scheme, colors, barColor]);

  return <ThemeContext value={{ scheme, colors }}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  return use(ThemeContext);
}
