import { Gem, Lock, Sparkles, Trophy } from 'lucide-react';
import { toast } from 'sonner';

import { DashboardStats, GlassCard, Header, ThemeSelector, type DashboardStat } from '@/components';
import { usePointEventsQuery, useProfileMutation, useProfileQuery, useRewardUnlocks } from '@/hooks/use-studyflow';
import { rewardThemes } from '@/lib/constants/themes';
import { formatRelativeDate } from '@/lib/utils/date';

export const RewardsPage = () => {
  const profileQuery = useProfileQuery();
  const profileMutation = useProfileMutation();
  const pointEventsQuery = usePointEventsQuery();
  const unlocks = useRewardUnlocks(profileQuery.data ?? null);

  const stats: DashboardStat[] = [
    {
      label: 'Points Balance',
      value: `${profileQuery.data?.points_balance ?? 0}`,
      helper: 'Gesamtstand aus Notes und erledigten Tasks',
      tone: 'accent',
    },
    {
      label: 'Current Streak',
      value: `${profileQuery.data?.current_streak ?? 0}`,
      helper: 'Aktuelle Lernserie',
      tone: 'positive',
    },
    {
      label: 'Longest Streak',
      value: `${profileQuery.data?.longest_streak ?? 0}`,
      helper: 'Bisher bester Lauf',
      tone: 'warning',
    },
    {
      label: 'Themes',
      value: `${unlocks.filter((entry) => entry.unlocked).length}/${rewardThemes.length}`,
      helper: 'Freigeschaltete Visuals',
      tone: 'default',
    },
  ];

  const themeOptions = rewardThemes.map((theme) => {
    const unlock = unlocks.find((entry) => entry.theme === theme.id);

    return {
      key: theme.id,
      title: theme.name,
      description: theme.description,
      accent: `linear-gradient(90deg, rgba(255,255,255,0.35), rgba(255,255,255,0.08)), var(--sf-accent)`,
      cost: theme.unlockAt || undefined,
      locked: !unlock?.unlocked,
    };
  });

  const handleSelectTheme = async (theme: (typeof rewardThemes)[number]['id']) => {
    const unlock = unlocks.find((entry) => entry.theme === theme);

    if (!unlock?.unlocked) {
      toast.error(`Dieses Theme wird ab ${unlock?.unlockAt ?? 0} Punkten freigeschaltet.`);
      return;
    }

    try {
      await profileMutation.mutateAsync({
        active_theme: theme,
        display_name: profileQuery.data?.display_name ?? null,
        username: profileQuery.data?.username ?? null,
      });
      toast.success('Theme aktualisiert.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Theme konnte nicht gespeichert werden.');
    }
  };

  return (
    <div className="space-y-6">
      <Header
        title="Rewards"
        subtitle="Punkte, Themes und sichtbarer Fortschritt ohne Gamification-Overkill."
      />

      <DashboardStats stats={stats} />

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Theme Unlocks</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Minimaler Reward-Layer für den MVP. Neue Themes können später an mehr Inhalte gekoppelt werden.
              </p>
            </div>
            <Gem className="h-5 w-5 text-[color:var(--sf-accent)]" />
          </div>
          <ThemeSelector
            themes={themeOptions}
            activeTheme={profileQuery.data?.active_theme ?? 'default'}
            onSelect={(theme) => handleSelectTheme(theme as 'default' | 'ocean' | 'sunset')}
          />
        </GlassCard>

        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Unlock Roadmap</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Im MVP bleiben Freischaltungen bewusst klein und nachvollziehbar.
              </p>
            </div>
            <Trophy className="h-5 w-5 text-[color:var(--sf-accent)]" />
          </div>

          <div className="grid gap-3">
            {rewardThemes.map((theme) => {
              const unlocked = (profileQuery.data?.points_balance ?? 0) >= theme.unlockAt;
              return (
                <div
                  key={theme.id}
                  className="flex items-center justify-between gap-4 rounded-[24px] border border-white/15 bg-white/10 px-4 py-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                      {unlocked ? (
                        <Sparkles className="h-4 w-4 text-[color:var(--sf-accent)]" />
                      ) : (
                        <Lock className="h-4 w-4 text-slate-500 dark:text-slate-300" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-950 dark:text-white">{theme.name}</div>
                      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{theme.description}</p>
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {theme.unlockAt === 0 ? 'Start' : `${theme.unlockAt} pts`}
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      <GlassCard className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Punkteverlauf</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            `point_events` speichert jede Vergabe nachvollziehbar. Doppelte Vergabe wird über die Datenbank abgefangen.
          </p>
        </div>
        <div className="grid gap-3">
          {(pointEventsQuery.data ?? []).map((event) => (
            <div
              key={event.id}
              className="flex items-center justify-between gap-4 rounded-[24px] border border-white/15 bg-white/10 px-4 py-4"
            >
              <div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">{event.source_type}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {formatRelativeDate(event.created_at)}
                </div>
              </div>
              <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                +{event.points}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
};
