import { CheckSquare2, FolderTree, LayoutGrid, Settings2, Sparkles, StickyNote } from 'lucide-react';

import { cn } from '@/components';

interface MiniSidebarProps {
  noteCount: number;
  points: number;
  streak: number;
  taskCount: number;
}

const navItems = [
  { icon: LayoutGrid, id: 'canvas', label: 'Canvas' },
  { icon: StickyNote, id: 'notes', label: 'Notes' },
  { icon: CheckSquare2, id: 'tasks', label: 'Tasks' },
  { icon: FolderTree, id: 'collections', label: 'Collections' },
  { icon: Sparkles, id: 'rewards', label: 'Rewards' },
] as const;

export const MiniSidebar = ({ noteCount, points, streak, taskCount }: MiniSidebarProps) => {
  return (
    <aside className="fixed left-4 top-4 z-20 flex h-[calc(100vh-2rem)] w-[68px] flex-col items-center rounded-[26px] border border-white/[0.08] bg-[#111318]/94 py-4 shadow-[0_20px_80px_-44px_rgba(0,0,0,0.95)] backdrop-blur-xl">
      <div className="flex h-11 w-11 items-center justify-center rounded-[18px] bg-[#3559f6] text-sm font-semibold text-white">
        S
      </div>

      <div className="mt-6 flex flex-1 flex-col items-center gap-3">
        {navItems.map((item, index) => {
          const Icon = item.icon;
          const active = index === 0;

          return (
            <button
              key={item.id}
              type="button"
              className={cn(
                'group relative flex h-11 w-11 items-center justify-center rounded-[18px] border transition',
                active
                  ? 'border-accent/[0.28] bg-accent/[0.12] text-white'
                  : 'border-transparent bg-transparent text-muted hover:border-white/[0.08] hover:bg-white/[0.05] hover:text-white',
              )}
              title={item.label}
            >
              <Icon className="h-[18px] w-[18px]" />
            </button>
          );
        })}
      </div>

      <div className="mb-3 space-y-2">
        <div className="flex h-11 w-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-[11px] font-medium text-muted">
          {noteCount}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-[11px] font-medium text-muted">
          {taskCount}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-[11px] font-medium text-muted">
          {points}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-[11px] font-medium text-muted">
          {streak}
        </div>
      </div>

      <button
        type="button"
        className="flex h-11 w-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-muted transition hover:border-white/[0.14] hover:text-white"
        title="Settings"
      >
        <Settings2 className="h-[18px] w-[18px]" />
      </button>
    </aside>
  );
};
