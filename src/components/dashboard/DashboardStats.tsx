import { cn } from "../utils";
import { GlassCard } from "../ui/GlassCard";
import type { DashboardStat } from "../types";

interface DashboardStatsProps {
  stats: DashboardStat[];
  className?: string;
}

const toneMap: Record<NonNullable<DashboardStat["tone"]>, string> = {
  default: "from-slate-500/10 to-slate-400/10 text-slate-950 dark:text-white",
  positive: "from-emerald-500/[0.12] to-emerald-400/[0.10] text-emerald-800 dark:text-emerald-200",
  warning: "from-amber-500/[0.12] to-amber-400/[0.10] text-amber-800 dark:text-amber-200",
  accent: "from-cyan-500/[0.12] to-cyan-400/[0.10] text-cyan-800 dark:text-cyan-200",
};

export function DashboardStats({ stats, className }: DashboardStatsProps) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {stats.map((stat) => (
        <GlassCard key={stat.label} className={cn("bg-gradient-to-br", toneMap[stat.tone ?? "default"])} padding="md">
          <div className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              {stat.label}
            </div>
            <div className="text-3xl font-semibold tracking-tight">{stat.value}</div>
            {stat.helper ? <div className="text-sm text-slate-600 dark:text-slate-300">{stat.helper}</div> : null}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
