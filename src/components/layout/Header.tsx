import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { GlassCard } from "../ui/GlassCard";
import { cn } from "../utils";

interface HeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  className?: string;
}

export function Header({ title, subtitle, actions, searchValue, onSearchChange, className }: HeaderProps) {
  const { text } = useI18n();

  return (
    <GlassCard className={cn("sticky top-4 z-20", className)} tone="hero" padding="none">
      <div className="flex flex-col gap-4 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{subtitle}</p> : null}
        </div>
        <div className="flex flex-col gap-3 xl:min-w-[420px] xl:flex-row xl:items-center xl:justify-end">
          {onSearchChange ? (
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchValue ?? ""}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={text.common.searchPlaceholder}
                className="h-11 w-full rounded-2xl border border-white/[0.12] bg-white/[0.12] pl-11 pr-4 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[color:var(--sf-accent)] focus:bg-white/[0.18] dark:text-white"
              />
            </label>
          ) : null}
          {actions ? <div className="flex items-center justify-end gap-2">{actions}</div> : null}
        </div>
      </div>
    </GlassCard>
  );
}
