import type { ReactNode } from "react";
import { ChevronRight, CircleUserRound, Sparkles } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { cn } from "../utils";
import { GlassCard } from "../ui/GlassCard";
import type { AppNavItem } from "../types";

interface SidebarProps {
  brand: {
    title: string;
    subtitle?: string;
    mark?: ReactNode;
  };
  items: AppNavItem[];
  activeHref?: string;
  footer?: ReactNode;
  className?: string;
}

export function Sidebar({ brand, items, activeHref, footer, className }: SidebarProps) {
  const { text } = useI18n();

  return (
    <GlassCard className={cn("flex h-full flex-col gap-5 overflow-hidden p-5", className)} padding="none">
      <div className="flex items-center gap-4 rounded-[26px] border border-white/10 bg-white/[0.08] p-4 backdrop-blur-xl">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--sf-accent-soft)] text-[color:var(--sf-accent)] shadow-sm">
          {brand.mark ?? <Sparkles className="h-5 w-5" />}
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-950 dark:text-white">{brand.title}</div>
          <div className="truncate text-xs text-slate-600 dark:text-slate-300">
            {brand.subtitle ?? text.layout.desktopStudyWorkspace}
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-2">
        {items.map((item) => {
          const active = activeHref ? item.href === activeHref : false;
          const Icon = item.icon;

          return (
            <NavLink
              key={item.id}
              to={item.href}
              className={cn(
                "group flex items-center justify-between rounded-2xl border px-4 py-3 text-sm transition-all duration-200",
                active
                  ? "border-white/[0.18] bg-white/[0.15] text-slate-950 shadow-[0_14px_36px_-24px_rgba(15,23,42,0.6)] dark:text-white"
                  : "border-transparent bg-transparent text-slate-600 hover:border-white/10 hover:bg-white/[0.08] hover:text-slate-950 dark:text-slate-300 dark:hover:text-white",
              )}
              data-active={active ? "true" : "false"}
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/10">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="font-medium">{item.label}</span>
              </span>
              <span className="flex items-center gap-2">
                {item.badge ? (
                  <span className="rounded-full border border-white/[0.12] bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {item.badge}
                  </span>
                ) : null}
                <ChevronRight className="h-4 w-4 opacity-45 transition group-hover:translate-x-0.5" />
              </span>
            </NavLink>
          );
        })}
      </nav>

      <div className="rounded-[26px] border border-white/10 bg-white/[0.08] p-4 backdrop-blur-xl">
        <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
          <CircleUserRound className="h-3.5 w-3.5" />
          {text.layout.workspace}
        </div>
        {footer}
      </div>
    </GlassCard>
  );
}
