import type { ThemeOption, ThemeKey } from "../types";
import { cn } from "../utils";
import { GlassCard } from "./GlassCard";

interface ThemeSelectorProps {
  themes: ThemeOption[];
  activeTheme: ThemeKey;
  onSelect: (theme: ThemeKey) => void;
}

export function ThemeSelector({ themes, activeTheme, onSelect }: ThemeSelectorProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {themes.map((theme) => {
        const active = theme.key === activeTheme;

        return (
          <button
            key={theme.key}
            type="button"
            onClick={() => onSelect(theme.key)}
            className={cn(
              "group text-left transition focus:outline-none",
              theme.locked && "cursor-not-allowed opacity-60",
            )}
            disabled={theme.locked}
          >
            <GlassCard
              className={cn(
                "relative overflow-hidden border-white/[0.12] p-5",
                active && "ring-2 ring-[color:var(--sf-accent)]",
              )}
              interactive={!theme.locked}
              padding="none"
            >
              <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: theme.accent }} />
              <div className="flex items-start justify-between gap-4 p-5">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-950 dark:text-white">{theme.title}</h3>
                    {active ? (
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        Aktiv
                      </span>
                    ) : null}
                  </div>
                  <p className="max-w-xs text-sm leading-6 text-slate-600 dark:text-slate-300">{theme.description}</p>
                </div>
                {theme.cost ? (
                  <div className="rounded-full border border-white/[0.12] bg-white/10 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    {theme.cost} pts
                  </div>
                ) : null}
              </div>
            </GlassCard>
          </button>
        );
      })}
    </div>
  );
}
