import { Pin, PinOff } from "lucide-react";
import { cn, formatRelativeTime } from "../utils";
import { GlassCard } from "../ui/GlassCard";
import type { NoteItem } from "../types";
import { EmptyState } from "../ui/EmptyState";

interface NoteListProps {
  notes: NoteItem[];
  selectedNoteId?: string | null;
  onSelect?: (noteId: string) => void;
  onTogglePin?: (noteId: string) => void;
  className?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function NoteList({
  notes,
  selectedNoteId,
  onSelect,
  onTogglePin,
  className,
  emptyTitle = "Noch keine Notes",
  emptyDescription = "Erstelle eine Note, um Gedanken, Skripte und Lerninhalte zentral abzulegen.",
}: NoteListProps) {
  if (notes.length === 0) {
    return <EmptyState className={className} title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className={cn("grid gap-3", className)}>
      {notes.map((note) => {
        const active = note.id === selectedNoteId;

        return (
          <GlassCard
            key={note.id}
            className={cn("group transition", active && "ring-2 ring-[color:var(--sf-accent)]")}
            interactive
            padding="none"
          >
            <div className="flex items-start gap-4 p-4">
              <button type="button" onClick={() => onSelect?.(note.id)} className="min-w-0 flex-1 text-left">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-950 dark:text-white">{note.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {note.content}
                    </p>
                  </div>
                  {note.isPinned ? (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-400/20 bg-amber-400/10 text-amber-700 dark:text-amber-300">
                      <Pin className="h-4 w-4" />
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {note.folderTitle ? (
                    <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {note.folderTitle}
                    </span>
                  ) : null}
                  {note.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      #{tag}
                    </span>
                  ))}
                  {note.updatedAt ? (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatRelativeTime(note.updatedAt)}
                    </span>
                  ) : null}
                </div>
              </button>

              {onTogglePin ? (
                <button
                  type="button"
                  onClick={() => onTogglePin(note.id)}
                  className="rounded-full border border-white/10 bg-white/10 p-2 text-slate-600 transition hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                >
                  {note.isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                </button>
              ) : null}
            </div>
          </GlassCard>
        );
      })}
    </div>
  );
}

