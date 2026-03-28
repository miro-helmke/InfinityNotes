import { ArrowLeft, Database, Palette, Save, UserRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { GlassCard, Header } from '@/components';
import { useI18n } from '@/lib/i18n';
import { getLocalDbPath } from '@/lib/local-db';
import { useProfileMutation, useProfileQuery } from '@/hooks/use-studyflow';
import { usePreferencesStore } from '@/store/preferences-store';
import type { AccentColor, AppThemeMode } from '@/types/domain';

export const SettingsPage = () => {
  const navigate = useNavigate();
  const { text } = useI18n();
  const profileQuery = useProfileQuery();
  const profileMutation = useProfileMutation();
  const accentColor = usePreferencesStore((state) => state.accentColor);
  const setAccentColor = usePreferencesStore((state) => state.setAccentColor);
  const themeMode = usePreferencesStore((state) => state.themeMode);
  const setThemeMode = usePreferencesStore((state) => state.setThemeMode);
  const [dbPath, setDbPath] = useState('');
  const [displayName, setDisplayName] = useState('');
  const accentOptions: { label: string; value: AccentColor; swatch: string }[] = [
    { label: text.settings.accentOptions.green, value: 'green', swatch: '#26a170' },
    { label: text.settings.accentOptions.blue, value: 'blue', swatch: '#4d7aff' },
    { label: text.settings.accentOptions.amber, value: 'amber', swatch: '#d18512' },
    { label: text.settings.accentOptions.rose, value: 'rose', swatch: '#d64f7d' },
  ];

  useEffect(() => {
    setDisplayName(profileQuery.data?.display_name ?? '');
  }, [profileQuery.data?.display_name]);

  useEffect(() => {
    void getLocalDbPath()
      .then(setDbPath)
      .catch(() => setDbPath(''));
  }, []);

  const handleSaveProfile = async () => {
    try {
      await profileMutation.mutateAsync({
        active_theme: profileQuery.data?.active_theme ?? 'default',
        display_name: displayName.trim() || null,
        username: profileQuery.data?.username ?? null,
      });
      toast.success(text.settings.savedName);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text.settings.saveNameError);
    }
  };

  const handleClose = () => {
    navigate('/');
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-4 pb-10">
      <Header
        title={text.settings.title}
        subtitle={text.settings.subtitle}
        className="top-3"
        actions={
          <>
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/10 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-white/20 hover:bg-white/15 dark:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              {text.common.back}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/10 text-slate-700 transition hover:border-white/20 hover:bg-white/15 dark:text-white"
              title={text.common.close}
            >
              <X className="h-4 w-4" />
            </button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <GlassCard className="rounded-[22px] space-y-4" padding="sm">
          <div className="flex items-center gap-3">
            <UserRound className="h-5 w-5 text-[color:var(--sf-accent)]" />
            <div>
              <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                {text.settings.localProfileTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {text.settings.localProfileDescription}
              </p>
            </div>
          </div>

          <div className="grid gap-3">
            <label className="grid gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                {text.settings.displayName}
              </span>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder={text.settings.displayNamePlaceholder}
                className="h-11 rounded-[18px] border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
              />
            </label>

            <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {text.settings.localProfileHint}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveProfile}
              className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
            >
              <Save className="h-4 w-4" />
              {text.settings.saveName}
            </button>
          </div>
        </GlassCard>

        <GlassCard className="rounded-[22px] space-y-4" padding="sm">
          <div className="flex items-center gap-3">
            <Palette className="h-5 w-5 text-[color:var(--sf-accent)]" />
            <div>
              <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                {text.settings.appearanceTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {text.settings.appearanceDescription}
              </p>
            </div>
          </div>

          <div className="grid gap-3">
            <label className="grid gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                {text.settings.themeMode}
              </span>
              <select
                value={themeMode}
                onChange={(event) => setThemeMode(event.target.value as AppThemeMode)}
                className="h-11 rounded-[18px] border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
              >
                <option value="system">{text.settings.themeModeOptions.system}</option>
                <option value="light">{text.settings.themeModeOptions.light}</option>
                <option value="dark">{text.settings.themeModeOptions.dark}</option>
              </select>
            </label>

            <div className="grid gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                {text.settings.accent}
              </span>
              <div className="grid gap-2 sm:grid-cols-2">
                {accentOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setAccentColor(option.value)}
                    className={`flex items-center gap-3 rounded-[18px] border px-3.5 py-2.5 text-left transition ${
                      accentColor === option.value
                        ? 'border-[color:var(--sf-accent)] bg-white/15'
                        : 'border-white/15 bg-white/10'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: option.swatch }}
                    />
                    <span className="text-sm font-medium text-slate-950 dark:text-white">
                      {option.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {text.settings.activeRewardsTheme}:
            <span className="ml-2 font-semibold text-slate-950 dark:text-white">
              {profileQuery.data?.active_theme ?? 'default'}
            </span>
          </div>

          <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {text.settings.instantApply}
          </div>
        </GlassCard>

        <GlassCard className="rounded-[22px] space-y-4 xl:col-span-2" padding="sm">
          <div className="flex items-center gap-3">
            <Database className="h-5 w-5 text-[color:var(--sf-accent)]" />
            <div>
              <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                {text.settings.dbTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {text.settings.dbDescription}
              </p>
            </div>
          </div>

          <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {text.settings.dbPath}:
            <div className="mt-2 break-all font-mono text-xs text-slate-950 dark:text-white">
              {dbPath || text.settings.loadingPath}
            </div>
          </div>

          <div className="rounded-[18px] border border-white/15 bg-white/10 p-3.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {text.settings.dbLocalNote}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
