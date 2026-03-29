import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AccentColor, AppLocale, AppThemeMode } from '@/types/domain';

interface PreferencesState {
  accentColor: AccentColor;
  locale: AppLocale;
  sidebarCollapsed: boolean;
  themeMode: AppThemeMode;
  setAccentColor: (accentColor: AccentColor) => void;
  setLocale: (locale: AppLocale) => void;
  setSidebarCollapsed: (sidebarCollapsed: boolean) => void;
  setThemeMode: (themeMode: AppThemeMode) => void;
}

const getDefaultLocale = (): AppLocale => 'en';

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      accentColor: 'green',
      locale: getDefaultLocale(),
      sidebarCollapsed: false,
      themeMode: 'dark',
      setAccentColor: (accentColor) => set({ accentColor }),
      setLocale: (locale) => set({ locale }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setThemeMode: (themeMode) => set({ themeMode }),
    }),
    {
      name: 'infinitynotes-preferences',
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (persistedState) => {
        if (!persistedState || typeof persistedState !== 'object') {
          return {
            accentColor: 'green',
            locale: 'en',
            sidebarCollapsed: false,
            themeMode: 'dark',
          };
        }

        const state = persistedState as Partial<PreferencesState>;
        return {
          accentColor: state.accentColor ?? 'green',
          locale: 'en',
          sidebarCollapsed: state.sidebarCollapsed ?? false,
          themeMode: state.themeMode ?? 'dark',
        };
      },
      partialize: ({ accentColor, locale, sidebarCollapsed, themeMode }) => ({
        accentColor,
        locale,
        sidebarCollapsed,
        themeMode,
      }),
    },
  ),
);
