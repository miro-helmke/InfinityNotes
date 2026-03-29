import { Bot, Cable, KeyRound, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import infinityNotesLogo from '@/assets/logo-trasnparent.png';
import { useAppConfigMutation, useAppConfigQuery } from '@/hooks/use-studyflow';
import { resolveAiModelOptions } from '@/lib/constants/ai-models';
import { openExternalUrl } from '@/lib/local-db';
import { checkLocalOrchestratorHealth, ensureLocalOrchestratorReady } from '@/lib/orchestrator';

const normalizeOrchestratorUrl = (value: string) =>
  value
    .trim()
    .replace(/^(https?:\/\/localhost)(\d+)/i, '$1:$2')
    .replace(/^(https?:\/\/127\.0\.0\.1)(\d+)/i, '$1:$2');

export const OnboardingPage = () => {
  const navigate = useNavigate();
  const appConfigQuery = useAppConfigQuery();
  const appConfigMutation = useAppConfigMutation();
  const [orchestratorUrl, setOrchestratorUrl] = useState('http://localhost:8787');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash-lite');
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'offline' | 'online' | 'starting'>('checking');
  const modelOptions = resolveAiModelOptions(geminiModel);

  useEffect(() => {
    if (!appConfigQuery.data) {
      return;
    }

    setOrchestratorUrl(appConfigQuery.data.orchestrator_url || 'http://localhost:8787');
    setGeminiApiKey(appConfigQuery.data.gemini_api_key || '');
    setGeminiModel(appConfigQuery.data.gemini_model || 'gemini-2.5-flash-lite');
  }, [appConfigQuery.data]);

  useEffect(() => {
    let isMounted = true;
    const normalizedOrchestratorUrl = normalizeOrchestratorUrl(orchestratorUrl);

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

  const handleSave = async (startServiceAfterSave = true) => {
    const normalizedOrchestratorUrl = normalizeOrchestratorUrl(orchestratorUrl);

    if (!normalizedOrchestratorUrl || !geminiApiKey.trim()) {
      toast.error('Please add both the local orchestrator URL and your Gemini API key.');
      return;
    }

    try {
      new URL(normalizedOrchestratorUrl);
    } catch {
      toast.error('Please enter a valid local orchestrator URL.');
      return;
    }

    try {
      await appConfigMutation.mutateAsync({
        gemini_api_key: geminiApiKey,
        gemini_model: geminiModel,
        onboarding_seen: true,
        orchestrator_url: normalizedOrchestratorUrl,
      });

      let serviceReady = false;
      if (startServiceAfterSave) {
        setServiceStatus('starting');
        serviceReady = await ensureLocalOrchestratorReady(normalizedOrchestratorUrl);
        if (!serviceReady) {
          setServiceStatus('offline');
          toast.warning(
            'AI setup was saved, but the local AI service could not be installed or started yet. You can still continue and retry from Settings.',
          );
        } else {
          setServiceStatus('online');
          toast.success('AI setup saved and local AI service is ready.');
        }
      } else {
        toast.success('AI setup saved.');
      }

      navigate('/', {
        replace: true,
        state: {
          skipIntro: true,
          skipOnboarding: true,
        },
      });
    } catch (error) {
      setServiceStatus('offline');
      toast.error(error instanceof Error ? error.message : 'AI setup could not be saved.');
    }
  };

  const handleSkip = async () => {
    try {
      await appConfigMutation.mutateAsync({
        onboarding_seen: true,
      });
      navigate('/', {
        replace: true,
        state: {
          skipIntro: true,
          skipOnboarding: true,
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Onboarding could not be skipped.');
    }
  };

  const isLoading = appConfigQuery.isLoading;

  return (
    <div className="sf-canvas-shell relative min-h-screen overflow-hidden text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(var(--color-accent),0.12),transparent_22%),radial-gradient(circle_at_bottom_right,rgba(56,189,248,0.08),transparent_24%)]" />
        <div className="absolute inset-0 opacity-75" style={{ backgroundImage: 'var(--sf-canvas-board-aura)' }} />
        <div
          className="absolute inset-0 opacity-85"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, var(--sf-canvas-dot) 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[980px] items-center justify-center px-4 py-8">
        <div className="sf-canvas-panel grid w-full gap-5 rounded-[30px] p-5 md:grid-cols-[0.95fr_1.05fr] md:p-6">
          <div className="flex flex-col justify-between gap-5">
            <div>
              <div className="relative flex h-[4.25rem] w-[4.25rem] items-center justify-center rounded-[20px] border border-white/[0.1] bg-white/[0.04] shadow-[0_24px_80px_-36px_rgba(var(--color-accent),0.6)] backdrop-blur-2xl">
                <div className="absolute inset-0 rounded-[20px] border border-[color:var(--sf-border)]" />
                <img
                  src={infinityNotesLogo}
                  alt="infinityNotes"
                  className="relative h-11 w-11 object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
                />
              </div>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[10px] uppercase tracking-[0.26em] text-muted">
                <Sparkles className="h-3.5 w-3.5 text-[color:var(--sf-accent)]" />
                First-time setup
              </div>
              <h1 className="mt-4 text-[2.2rem] font-semibold tracking-tight text-foreground md:text-[2.7rem] md:leading-[0.98]">
                Connect infinityNotes to your local Gemini setup.
              </h1>
              <p className="mt-3 max-w-[440px] text-sm leading-6 text-muted">
                Add the local orchestrator URL and your Gemini API key once. infinityNotes will keep the
                setup locally and reuse it across the app.
              </p>
            </div>

            <div className="grid gap-2.5">
              {[
                {
                  icon: Cable,
                  text: 'Use your own local Gemini orchestrator URL.',
                },
                {
                  icon: KeyRound,
                  text: 'Store your Gemini key locally for this desktop app.',
                },
                {
                  icon: Bot,
                  text: 'Review or change everything later in Settings.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.text}
                    className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-muted"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.05] text-[color:var(--sf-accent)]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="leading-6">{item.text}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="sf-canvas-panel-soft rounded-[26px] p-4 md:p-5">
            <div className="mb-4">
              <div className="text-lg font-semibold text-foreground">AI configuration</div>
              <div className="mt-1 text-sm text-muted">
                These values are saved locally and can be viewed later in Settings.
              </div>
            </div>

            <div className="grid gap-4">
              <label className="grid gap-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-muted">Local orchestrator URL</span>
                <input
                  value={orchestratorUrl}
                  onChange={(event) => setOrchestratorUrl(event.target.value)}
                  placeholder="http://localhost:8787"
                  className="sf-canvas-input h-12 rounded-[18px] px-4 text-sm"
                />
              </label>

              <label className="grid gap-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-muted">Gemini API key</span>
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

              <label className="grid gap-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-muted">Gemini model</span>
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

              <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm leading-6 text-muted">
                The local AI service needs to be running before prompts can use Gemini. You can start it
                here once and review the setup later in Settings.
              </div>

              <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm leading-6 text-muted">
                Start the local AI service after saving this setup so the prompt bar can use Gemini immediately.
              </div>

              <div className="flex items-center justify-between gap-3 rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                <div className="text-sm text-muted">
                  Service status:{' '}
                  <span className="font-medium text-foreground">
                    {serviceStatus === 'online'
                      ? 'Running'
                      : serviceStatus === 'starting'
                        ? 'Starting...'
                        : serviceStatus === 'checking'
                          ? 'Checking...'
                          : 'Offline'}
                  </span>
                </div>
                <span className="text-xs uppercase tracking-[0.18em] text-muted">Required for AI</span>
              </div>

              <button
                type="button"
                onClick={() => void handleSave(true)}
                disabled={isLoading || appConfigMutation.isPending || serviceStatus === 'starting'}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[18px] border border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] px-4 text-sm font-semibold text-foreground transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4 text-[color:var(--sf-accent)]" />
                Save, install, and start AI service
              </button>

              <button
                type="button"
                onClick={() => void handleSkip()}
                disabled={appConfigMutation.isPending}
                className="inline-flex h-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 text-sm font-medium text-muted transition hover:-translate-y-px hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                Continue without AI for now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

