import { Flame, RotateCcw, Search, Sparkles, Star } from 'lucide-react';

interface WorkspaceHeaderProps {
  displayName: string;
  nodeCount: number;
  noteCount: number;
  onResetView: () => void;
  points: number;
  streak: number;
  taskCount: number;
  workspaceTitle: string;
}

export const WorkspaceHeader = ({
  displayName,
  nodeCount,
  noteCount,
  onResetView,
  points,
  streak,
  taskCount,
  workspaceTitle,
}: WorkspaceHeaderProps) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-white">
          <Sparkles className="h-5 w-5 text-accent" />
        </div>
        <div>
          <div className="flex items-center gap-3">
            <div className="text-lg font-semibold text-white">{workspaceTitle}</div>
            <div className="rounded-full border border-white/[0.08] bg-white/[0.05] px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-muted">
              Auto-saving
            </div>
          </div>
          <div className="mt-1 text-sm text-muted">Canvas workspace for {displayName}</div>
        </div>
      </div>

      <label className="relative min-w-[280px] flex-1 max-w-[420px]">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="text"
          placeholder="Search knowledge, tasks, and collections"
          className="sf-input h-12 w-full rounded-[20px] pl-11 pr-4 text-sm"
        />
      </label>

      <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-[18px] border border-white/[0.08] bg-white/[0.05] px-3 py-2 text-sm text-muted">
          <Star className="h-4 w-4 text-accent" />
          {points} pts
        </div>
        <div className="inline-flex items-center gap-2 rounded-[18px] border border-white/[0.08] bg-white/[0.05] px-3 py-2 text-sm text-muted">
          <Flame className="h-4 w-4 text-amber-300" />
          {streak} streak
        </div>
        <div className="hidden items-center gap-2 rounded-[18px] border border-white/[0.08] bg-white/[0.05] px-3 py-2 text-sm text-muted lg:inline-flex">
          {noteCount} notes · {taskCount} tasks · {nodeCount} cards
        </div>
        <button
          type="button"
          onClick={onResetView}
          className="inline-flex h-12 items-center gap-2 rounded-[18px] border border-white/[0.08] bg-white/[0.05] px-4 text-sm font-medium text-white transition hover:border-white/[0.14]"
        >
          <RotateCcw className="h-4 w-4" />
          Reset view
        </button>
      </div>
    </div>
  );
};
