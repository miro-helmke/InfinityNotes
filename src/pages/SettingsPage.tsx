import {
  ArrowLeft,
  Database,
  Monitor,
  MoonStar,
  Palette,
  Play,
  Save,
  SunMedium,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useI18n } from '@/lib/i18n';
import { resolveAiModelOptions } from '@/lib/constants/ai-models';
import { getLocalDbPath, openExternalUrl } from '@/lib/local-db';
import { checkLocalOrchestratorHealth, ensureLocalOrchestratorReady } from '@/lib/orchestrator';
import { useAppConfigMutation, useAppConfigQuery, useProfileMutation, useProfileQuery } from '@/hooks/use-studyflow';
import { usePreferencesStore } from '@/store/preferences-store';
import type { AccentColor, AppThemeMode } from '@/types/domain';

const settingsCardClass =
  'sf-canvas-panel relative overflow-hidden rounded-[30px] p-5 md:p-6';

const fieldLabelClass = 'text-[11px] font-medium uppercase tracking-[0.24em] text-muted';

const themeOptions: Array<{
  description: string;
  icon: typeof Monitor;
  value: AppThemeMode;
}> = [
  {
    description: 'Follow your device preference.',
    icon: Monitor,
    value: 'system',
  },
  {
    description: 'Bright canvas and glass surfaces.',
    icon: SunMedium,
    value: 'light',
  },
  {
    description: 'Low-glare workspace for focus.',
    icon: MoonStar,
    value: 'dark',
  },
];

export const SettingsPage = () => {
  const navigate = useNavigate();
  const { text } = useI18n();
  const profileQuery = useProfileQuery();
  const profileMutation = useProfileMutation();
  const appConfigQuery = useAppConfigQuery();
  const appConfigMutation = useAppConfigMutation();
  const accentColor = usePreferencesStore((state) => state.accentColor);
  const setAccentColor = usePreferencesStore((state) => state.setAccentColor);
  const themeMode = usePreferencesStore((state) => state.themeMode);
  const setThemeMode = usePreferencesStore((state) => state.setThemeMode);
  const [dbPath, setDbPath] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash-lite');
  const [orchestratorUrl, setOrchestratorUrl] = useState('http://localhost:8787');
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'offline' | 'online' | 'starting'>('checking');
  const modelOptions = resolveAiModelOptions(geminiModel);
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

  useEffect(() => {
    if (!appConfigQuery.data) {
      return;
    }

    setGeminiApiKey(appConfigQuery.data.gemini_api_key ?? '');
    setGeminiModel(appConfigQuery.data.gemini_model ?? 'gemini-2.5-flash-lite');
    setOrchestratorUrl(appConfigQuery.data.orchestrator_url ?? 'http://localhost:8787');
  }, [appConfigQuery.data]);

  useEffect(() => {
    let isMounted = true;
    const normalizedOrchestratorUrl = orchestratorUrl.trim();

    if (!normalizedOrchestratorUrl) {
      setServiceStatus('offline');
      return;
    }

    setServiceStatus('checking');
    void checkLocalOrchestratorHealth(normalizedOrchestratorUrl).then((isOnline) => {
      if (!isMounted) {
        return;
      }

      setServiceStatus(isOnline ? 'online' : 'offline');
    });

    return () => {
      isMounted = false;
    };
  }, [orchestratorUrl]);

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
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate('/workspace');
  };

  const handleSaveAiSetup = async () => {
    if (!orchestratorUrl.trim() || !geminiApiKey.trim()) {
      toast.error('Please add both the local orchestrator URL and your Gemini API key.');
      return;
    }

    try {
      await appConfigMutation.mutateAsync({
        gemini_api_key: geminiApiKey,
        gemini_model: geminiModel,
        onboarding_seen: true,
        orchestrator_url: orchestratorUrl,
      });
      toast.success('AI setup saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'AI setup could not be saved.');
    }
  };

  const handleStartAiService = async () => {
    if (!orchestratorUrl.trim()) {
      toast.error('Please enter a valid local orchestrator URL first.');
      return;
    }

    setServiceStatus('starting');
    try {
      const started = await ensureLocalOrchestratorReady(orchestratorUrl.trim());
      if (!started) {
        setServiceStatus('offline');
        toast.error('The local AI service could not be installed or started.');
        return;
      }

      setServiceStatus('online');
      toast.success('Local AI service is installed and running.');
    } catch (error) {
      setServiceStatus('offline');
      toast.error(
        error instanceof Error
          ? error.message
          : 'The local AI service could not be installed or started.',
      );
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden px-4 pb-10 pt-6 text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-[-8%] top-[-10%] h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,rgba(var(--color-accent),0.18)_0%,transparent_70%)] blur-3xl" />
        <div className="absolute bottom-[-18%] right-[-10%] h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.14)_0%,transparent_72%)] blur-3xl" />
      </div>

      <div className="relative mx-auto flex max-w-[1180px] flex-col gap-4">
        <section className="sf-canvas-panel overflow-hidden rounded-[34px]">
          <div className="grid gap-6 px-5 py-5 md:grid-cols-[1.1fr_auto] md:items-start md:px-6 md:py-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[color:var(--sf-border)] bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-muted">
                <Palette className="h-3.5 w-3.5" />
                {text.common.settings}
              </div>
              <div>
                <h1 className="text-3xl font-semibold tracking-tight text-foreground">{text.settings.title}</h1>
                <p className="mt-2 max-w-[720px] text-sm leading-6 text-muted">{text.settings.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="sf-canvas-panel-soft inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-foreground transition hover:-translate-y-px"
              >
                <ArrowLeft className="h-4 w-4" />
                {text.common.back}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="sf-canvas-panel-soft inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground transition hover:-translate-y-px"
                title={text.common.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        <div className="grid gap-4 xl:grid-cols-[0.92fr_1.08fr]">
          <section className={settingsCardClass}>
            <div className="mb-5 flex items-start gap-3">
              <div className="sf-canvas-panel-soft flex h-11 w-11 items-center justify-center rounded-2xl text-[color:var(--sf-accent)]">
                <UserRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">{text.settings.localProfileTitle}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">{text.settings.localProfileDescription}</p>
              </div>
            </div>

            <div className="space-y-4">
              <label className="grid gap-2.5">
                <span className={fieldLabelClass}>{text.settings.displayName}</span>
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={text.settings.displayNamePlaceholder}
                  className="sf-canvas-input h-12 rounded-[18px] px-4 text-sm"
                />
              </label>

              <div className="sf-canvas-panel-soft rounded-[22px] p-4 text-sm leading-6 text-muted">
                {text.settings.localProfileHint}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_32px_-18px_rgba(var(--color-accent),0.78)] transition hover:-translate-y-px hover:opacity-95"
                >
                  <Save className="h-4 w-4" />
                  {text.settings.saveName}
                </button>
              </div>
            </div>
          </section>

          <section className={settingsCardClass}>
            <div className="mb-5 flex items-start gap-3">
              <div className="sf-canvas-panel-soft flex h-11 w-11 items-center justify-center rounded-2xl text-[color:var(--sf-accent)]">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">{text.settings.appearanceTitle}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">{text.settings.appearanceDescription}</p>
              </div>
            </div>

            <div className="space-y-5">
              <div className="grid gap-2.5">
                <span className={fieldLabelClass}>{text.settings.themeMode}</span>
                <div className="grid gap-2 md:grid-cols-3">
                  {themeOptions.map((option) => {
                    const Icon = option.icon;
                    const isActive = themeMode === option.value;
                    const label = text.settings.themeModeOptions[option.value];

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setThemeMode(option.value)}
                        className={`rounded-[22px] border p-4 text-left transition ${
                          isActive
                            ? 'border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] shadow-[0_18px_44px_-28px_rgba(var(--color-accent),0.55)]'
                            : 'sf-canvas-panel-soft hover:-translate-y-px'
                        }`}
                      >
                        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-[color:var(--sf-accent)]">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="text-sm font-semibold text-foreground">{label}</div>
                        <div className="mt-1 text-xs leading-5 text-muted">{option.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2.5">
                <span className={fieldLabelClass}>{text.settings.accent}</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {accentOptions.map((option) => {
                    const isActive = accentColor === option.value;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setAccentColor(option.value)}
                        className={`flex items-center gap-3 rounded-[18px] border px-4 py-3 text-left transition ${
                          isActive
                            ? 'border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)]'
                            : 'sf-canvas-panel-soft'
                        }`}
                      >
                        <span
                          className="h-4 w-4 rounded-full shadow-[0_0_0_4px_rgba(255,255,255,0.05)]"
                          style={{ backgroundColor: option.swatch }}
                        />
                        <div>
                          <div className="text-sm font-medium text-foreground">{option.label}</div>
                          <div className="text-xs text-muted">Applied instantly across the app.</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="sf-canvas-panel-soft rounded-[22px] p-4 text-sm leading-6 text-muted">
                  {text.settings.activeRewardsTheme}:
                  <span className="ml-2 font-semibold text-foreground">
                    {profileQuery.data?.active_theme ?? 'default'}
                  </span>
                </div>
                <div className="sf-canvas-panel-soft rounded-[22px] p-4 text-sm leading-6 text-muted">
                  {text.settings.instantApply}
                </div>
              </div>
            </div>
          </section>

          <section className={settingsCardClass}>
            <div className="mb-5 flex items-start gap-3">
              <div className="sf-canvas-panel-soft flex h-11 w-11 items-center justify-center rounded-2xl text-[color:var(--sf-accent)]">
                <Monitor className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">AI setup</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Review or update the local Gemini orchestrator setup that powers the prompt bar.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <label className="grid gap-2.5">
                <span className={fieldLabelClass}>Local orchestrator URL</span>
                <input
                  value={orchestratorUrl}
                  onChange={(event) => setOrchestratorUrl(event.target.value)}
                  placeholder="http://localhost:8787"
                  className="sf-canvas-input h-12 rounded-[18px] px-4 text-sm"
                />
              </label>

              <label className="grid gap-2.5">
                <span className={fieldLabelClass}>Gemini API key</span>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(event) => setGeminiApiKey(event.target.value)}
                  placeholder="AIza..."
                  className="sf-canvas-input h-12 rounded-[18px] px-4 text-sm sf-allow-select"
                />
                <button
                  type="button"
                  onClick={() => void openExternalUrl('https://aistudio.google.com/api-keys')}
                  className="inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-[color:var(--sf-accent)] transition hover:-translate-y-px hover:border-[color:var(--sf-accent)]/40 hover:bg-white/[0.05]"
                >
                  Get your Gemini API key
                </button>
              </label>

              <label className="grid gap-2.5">
                <span className={fieldLabelClass}>Gemini model</span>
                <select
                  value={geminiModel}
                  onChange={(event) => setGeminiModel(event.target.value)}
                  className="sf-canvas-input h-12 rounded-[18px] px-4 text-sm"
                >
                  {modelOptions.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="sf-canvas-panel-soft rounded-[22px] p-4 text-sm leading-6 text-muted">
                Service status:{' '}
                <span className="font-semibold text-foreground">
                  {serviceStatus === 'online'
                    ? 'Running'
                    : serviceStatus === 'starting'
                      ? 'Starting...'
                      : serviceStatus === 'checking'
                        ? 'Checking...'
                        : 'Offline'}
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void handleStartAiService()}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-foreground transition hover:-translate-y-px"
                >
                  <Play className="h-4 w-4 text-[color:var(--sf-accent)]" />
                  Install or start AI service
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveAiSetup()}
                  className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_32px_-18px_rgba(var(--color-accent),0.78)] transition hover:-translate-y-px hover:opacity-95"
                >
                  <Save className="h-4 w-4" />
                  Save AI setup
                </button>
              </div>

              <div className="sf-canvas-panel-soft rounded-[22px] p-4 text-sm leading-6 text-muted">
                Saved locally to:
                <span className="ml-2 break-all font-mono text-xs text-foreground">
                  {appConfigQuery.data?.env_path ?? 'Loading...'}
                </span>
              </div>
            </div>
          </section>

          <section className={`${settingsCardClass} xl:col-span-2`}>
            <div className="mb-5 flex items-start gap-3">
              <div className="sf-canvas-panel-soft flex h-11 w-11 items-center justify-center rounded-2xl text-[color:var(--sf-accent)]">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">{text.settings.dbTitle}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">{text.settings.dbDescription}</p>
              </div>
            </div>

            <div className="grid gap-3">
              <div className="sf-canvas-panel-soft rounded-[22px] p-4">
                <div className={fieldLabelClass}>{text.settings.dbPath}</div>
                <div className="mt-3 break-all rounded-[18px] border border-white/10 bg-black/10 px-4 py-3 font-mono text-xs text-foreground">
                  {dbPath || text.settings.loadingPath}
                </div>
              </div>

              <div className="sf-canvas-panel-soft rounded-[22px] p-4 text-sm leading-6 text-muted">
                {text.settings.dbLocalNote}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

