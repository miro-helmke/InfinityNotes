import type { ReactNode } from "react";
import { GlassCard } from "./GlassCard";
import { cn } from "../utils";

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <GlassCard className={cn("flex min-h-[260px] items-center justify-center", className)} padding="lg">
      <div className="mx-auto flex max-w-md flex-col items-center gap-5 text-center">
        {icon ? (
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.15] bg-white/10 text-slate-700 shadow-sm dark:text-slate-100">
            {icon}
          </div>
        ) : null}
        <div className="space-y-2">
          <h3 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h3>
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      </div>
    </GlassCard>
  );
}
