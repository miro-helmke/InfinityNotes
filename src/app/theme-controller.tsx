import { useEffect, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useProfileQuery } from '@/hooks/use-studyflow';
import { accentColorMap, rewardThemePalettes } from '@/lib/constants/themes';
import { usePreferencesStore } from '@/store/preferences-store';

const darkTokens = {
  background: '9 13 24',
  canvasBoard: '#0a0d11',
  canvasBoardAura:
    'radial-gradient(circle at top left, rgba(38,161,112,0.08), transparent 18%), radial-gradient(circle at bottom right, rgba(96,165,250,0.06), transparent 22%)',
  canvasDot: 'rgba(255,255,255,0.09)',
  canvasInput: 'rgba(16, 21, 28, 0.72)',
  canvasNodeAi: '#171c1b',
  canvasNodeBoard: '#161a1f',
  canvasNodeFolder: '#1b1a16',
  canvasNodeNote: '#17191d',
  canvasNodeTask: '#171920',
  canvasPanel: 'rgba(15, 19, 25, 0.92)',
  canvasPanelSoft: 'rgba(11, 16, 22, 0.72)',
  canvasShell: '#080b10',
  canvasText: 'rgba(255,255,255,0.96)',
  canvasTextMuted: 'rgba(203,213,225,0.7)',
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
  canvasBoard: '#edf3f8',
  canvasBoardAura:
    'radial-gradient(circle at top left, rgba(77,122,255,0.10), transparent 20%), radial-gradient(circle at bottom right, rgba(38,161,112,0.08), transparent 22%)',
  canvasDot: 'rgba(15,23,42,0.08)',
  canvasInput: 'rgba(255, 255, 255, 0.92)',
  canvasNodeAi: 'rgba(237, 250, 245, 0.96)',
  canvasNodeBoard: 'rgba(244, 248, 252, 0.96)',
  canvasNodeFolder: 'rgba(252, 247, 237, 0.96)',
  canvasNodeNote: 'rgba(255, 255, 255, 0.96)',
  canvasNodeTask: 'rgba(246, 249, 253, 0.96)',
  canvasPanel: 'rgba(255, 255, 255, 0.88)',
  canvasPanelSoft: 'rgba(248, 250, 252, 0.82)',
  canvasShell: '#e5edf6',
  canvasText: 'rgba(15,23,42,0.96)',
  canvasTextMuted: 'rgba(71,85,105,0.78)',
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
    root.style.setProperty('--sf-canvas-board', modeTokens.canvasBoard);
    root.style.setProperty('--sf-canvas-board-aura', modeTokens.canvasBoardAura);
    root.style.setProperty('--sf-canvas-dot', modeTokens.canvasDot);
    root.style.setProperty('--sf-canvas-input', modeTokens.canvasInput);
    root.style.setProperty('--sf-canvas-node-ai', modeTokens.canvasNodeAi);
    root.style.setProperty('--sf-canvas-node-board', modeTokens.canvasNodeBoard);
    root.style.setProperty('--sf-canvas-node-folder', modeTokens.canvasNodeFolder);
    root.style.setProperty('--sf-canvas-node-note', modeTokens.canvasNodeNote);
    root.style.setProperty('--sf-canvas-node-task', modeTokens.canvasNodeTask);
    root.style.setProperty('--sf-canvas-panel', modeTokens.canvasPanel);
    root.style.setProperty('--sf-canvas-panel-soft', modeTokens.canvasPanelSoft);
    root.style.setProperty('--sf-canvas-shell', modeTokens.canvasShell);
    root.style.setProperty('--sf-canvas-text', modeTokens.canvasText);
    root.style.setProperty('--sf-canvas-text-muted', modeTokens.canvasTextMuted);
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
