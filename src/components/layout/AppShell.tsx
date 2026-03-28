import type { ReactNode } from "react";
import { cn } from "../utils";

interface AppShellProps {
  sidebar: ReactNode;
  header: ReactNode;
  children: ReactNode;
  className?: string;
}

export function AppShell({ sidebar, header, children, className }: AppShellProps) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(125,211,252,0.24),_transparent_35%),radial-gradient(circle_at_top_right,_rgba(251,191,36,0.14),_transparent_28%),linear-gradient(180deg,_var(--sf-page-top),_var(--sf-page-bottom))] text-slate-950 dark:text-white">
      <div className="pointer-events-none absolute inset-0 opacity-[0.45] [background-image:radial-gradient(rgba(255,255,255,0.2)_1px,transparent_1px)] [background-size:22px_22px]" />
      <div className="pointer-events-none absolute -left-20 top-20 h-72 w-72 rounded-full bg-cyan-300/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-10 h-72 w-72 rounded-full bg-amber-300/15 blur-3xl" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1800px] gap-5 p-4 sm:p-5 xl:p-6">
        <aside className="w-[300px] shrink-0">{sidebar}</aside>
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {header}
          <main className={cn("min-h-0 flex-1", className)}>{children}</main>
        </div>
      </div>
    </div>
  );
}
