import { useEffect, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useProfileQuery } from '@/hooks/use-studyflow';
import { accentColorMap, rewardThemePalettes } from '@/lib/constants/themes';
import { usePreferencesStore } from '@/store/preferences-store';

const darkTokens = {
  background: '9 13 24',
  card: '15 23 42',
  field: '8 14 28',
  foreground: '226 232 240',
  line: '51 65 85',
  muted: '148 163 184',
  pageBottom: '#040812',
  pageTop: '#0a1020',
  panelBg: 'rgba(10, 16, 30, 0.82)',
  panelHero:
    'linear-gradient(135deg, rgba(21, 33, 59, 0.96), rgba(10, 16, 30, 0.92) 58%, rgba(8, 12, 23, 0.96))',
  panelMuted: 'rgba(8, 13, 25, 0.72)',
  shadow: '0 34px 90px -54px rgba(0, 0, 0, 0.82)',
  shadowSoft: '0 18px 50px -36px rgba(0, 0, 0, 0.65)',
};

const lightTokens = {
  background: '241 245 249',
  card: '255 255 255',
  field: '248 250 252',
  foreground: '15 23 42',
  line: '203 213 225',
  muted: '100 116 139',
  pageBottom: '#dfe8f2',
  pageTop: '#eef4fb',
  panelBg: 'rgba(255, 255, 255, 0.86)',
  panelHero:
    'linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(245, 248, 252, 0.94) 58%, rgba(236, 242, 249, 0.94))',
  panelMuted: 'rgba(244, 247, 251, 0.76)',
  shadow: '0 28px 80px -54px rgba(15, 23, 42, 0.32)',
  shadowSoft: '0 18px 46px -32px rgba(15, 23, 42, 0.16)',
};

export const ThemeController = () => {
  const { user } = useAuth();
  const accentColor = usePreferencesStore((state) => state.accentColor);
  const themeMode = usePreferencesStore((state) => state.themeMode);
  const profileQuery = useProfileQuery();
  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', listener);

    return () => query.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const rewardTheme = user ? profileQuery.data?.active_theme ?? 'default' : 'default';
    const rewardPalette = rewardThemePalettes[rewardTheme];
    const accentPalette = accentColorMap[accentColor];
    const isDark = themeMode === 'dark' || (themeMode === 'system' && systemDark);
    const modeTokens = isDark ? darkTokens : lightTokens;

    root.dataset.themeMode = themeMode;
    root.dataset.rewardTheme = rewardTheme;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    root.style.setProperty('--sf-page-top', modeTokens.pageTop);
    root.style.setProperty('--sf-page-bottom', modeTokens.pageBottom);
    root.style.setProperty('--sf-accent', accentPalette.accent);
    root.style.setProperty('--sf-accent-soft', accentPalette.accentSoft);
    root.style.setProperty('--color-accent', accentPalette.accentRgb);
    root.style.setProperty('--color-accent-soft', accentPalette.accentSoftRgb);
    root.style.setProperty('--color-background', modeTokens.background);
    root.style.setProperty('--color-card', modeTokens.card);
    root.style.setProperty('--sf-field-bg', modeTokens.field);
    root.style.setProperty('--color-foreground', modeTokens.foreground);
    root.style.setProperty('--color-line', modeTokens.line);
    root.style.setProperty('--color-muted', modeTokens.muted);
    root.style.setProperty('--sf-panel-bg', modeTokens.panelBg);
    root.style.setProperty('--sf-panel-bg-muted', modeTokens.panelMuted);
    root.style.setProperty('--sf-panel-bg-hero', modeTokens.panelHero);
    root.style.setProperty('--sf-shadow', modeTokens.shadow);
    root.style.setProperty('--sf-shadow-soft', modeTokens.shadowSoft);

    if (themeMode === 'system' && !isDark) {
      root.style.setProperty('--sf-accent', rewardPalette.accent);
      root.style.setProperty('--sf-accent-soft', rewardPalette.accentSoft);
      root.style.setProperty('--color-accent', rewardPalette.accentRgb);
      root.style.setProperty('--color-accent-soft', rewardPalette.accentSoftRgb);
      root.style.setProperty('--sf-page-top', rewardPalette.pageTop);
      root.style.setProperty('--sf-page-bottom', rewardPalette.pageBottom);
    }
  }, [accentColor, profileQuery.data?.active_theme, systemDark, themeMode, user]);

  return null;
};
