import { FolderPlus, MoreVertical } from "lucide-react";
import { cn } from "../utils";
import { GlassCard } from "../ui/GlassCard";
import type { FolderItem } from "../types";
import { EmptyState } from "../ui/EmptyState";

interface FolderListProps {
  folders: FolderItem[];
  activeFolderId?: string | null;
  onSelect?: (folderId: string) => void;
  onCreate?: () => void;
  onEdit?: (folder: FolderItem) => void;
  onDelete?: (folder: FolderItem) => void;
  className?: string;
}

export function FolderList({
  folders,
  activeFolderId,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
  className,
}: FolderListProps) {
  if (folders.length === 0) {
    return (
      <EmptyState
        className={className}
        title="Noch keine Ordner"
        description="Lege einen ersten Ordner an, um Notes und Tasks sauber zu organisieren."
        action={
          onCreate ? (
            <button
              type="button"
              onClick={onCreate}
              className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
            >
              <FolderPlus className="h-4 w-4" />
              Ordner erstellen
            </button>
          ) : null
        }
      />
    );
  }

  return (
    <div className={cn("grid gap-3", className)}>
      {folders.map((folder) => {
        const active = folder.id === activeFolderId;
        return (
          <GlassCard
            key={folder.id}
            className={cn("group transition", active && "ring-2 ring-[color:var(--sf-accent)]")}
            interactive
            padding="none"
          >
            <div className="flex items-center gap-4 p-4">
              <button
                type="button"
                onClick={() => onSelect?.(folder.id)}
                className="flex min-w-0 flex-1 items-center gap-4 text-left"
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full shadow-sm ring-4 ring-black/5"
                  style={{ backgroundColor: folder.color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-950 dark:text-white">{folder.title}</span>
                    {folder.isDefault ? (
                      <span className="rounded-full border border-white/[0.12] bg-white/[0.12] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Standard
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {folder.noteCount ?? 0} Notes · {folder.taskCount ?? 0} Tasks
                  </span>
                </span>
              </button>

              <div className="flex items-center gap-2">
                {onEdit ? (
                  <button
                    type="button"
                    onClick={() => onEdit(folder)}
                    className="rounded-full border border-white/10 bg-white/10 p-2 text-slate-600 transition hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                ) : null}
                {onDelete ? (
                  <button
                    type="button"
                    onClick={() => onDelete(folder)}
                    className="rounded-full border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-400/15 dark:text-rose-200"
                  >
                    Löschen
                  </button>
                ) : null}
              </div>
            </div>
          </GlassCard>
        );
      })}
    </div>
  );
}
