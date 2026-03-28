import { Bold, Code2, Italic, Link2, ListChecks, Quote } from "lucide-react";
import { useMemo, useRef } from "react";
import { GlassCard } from "../ui/GlassCard";
import type { ComposerFolderOption } from "../types";
import { cn } from "../utils";

interface NoteEditorProps {
  title: string;
  content: string;
  tags: string[];
  folderId?: string | null;
  folders: ComposerFolderOption[];
  isPinned: boolean;
  canPin?: boolean;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onTagsChange: (tags: string[]) => void;
  onFolderChange: (folderId: string) => void;
  onTogglePin?: () => void;
  onSave?: () => void;
  onDelete?: () => void;
  className?: string;
}

const toolbarActions = [
  { label: "Bold", token: "**", icon: Bold },
  { label: "Italic", token: "*", icon: Italic },
  { label: "Code", token: "`", icon: Code2 },
  { label: "List", token: "- ", icon: ListChecks },
  { label: "Quote", token: "> ", icon: Quote },
  { label: "Link", token: "[Text](url)", icon: Link2 },
] as const;

function wrapSelection(element: HTMLTextAreaElement | null, before: string, after = before): string | null {
  if (!element) return null;

  const { selectionStart, selectionEnd, value } = element;
  const selectedText = value.slice(selectionStart, selectionEnd);

  if (!selectedText && before === "[Text](url)") {
    return `${value.slice(0, selectionStart)}[Text](url)${value.slice(selectionEnd)}`;
  }

  if (selectionStart === selectionEnd && (before === "- " || before === "> ")) {
    return `${value.slice(0, selectionStart)}${before}${value.slice(selectionEnd)}`;
  }

  return `${value.slice(0, selectionStart)}${before}${selectedText}${after}${value.slice(selectionEnd)}`;
}

export function NoteEditor({
  title,
  content,
  tags,
  folderId,
  folders,
  isPinned,
  canPin = true,
  onTitleChange,
  onContentChange,
  onTagsChange,
  onFolderChange,
  onTogglePin,
  onSave,
  onDelete,
  className,
}: NoteEditorProps) {
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const tagString = useMemo(() => tags.join(", "), [tags]);

  return (
    <GlassCard className={cn("space-y-5", className)} padding="lg">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Note bearbeiten</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Markdown-light Editor für schnelle, saubere Notizen.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onTogglePin ? (
            <button
              type="button"
              onClick={onTogglePin}
              disabled={!canPin}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-medium transition",
                isPinned
                  ? "border-amber-400/20 bg-amber-400/10 text-amber-800 dark:text-amber-200"
                  : "border-white/[0.12] bg-white/10 text-slate-700 hover:bg-white/[0.15] dark:text-slate-200",
                !canPin && "cursor-not-allowed opacity-50",
              )}
            >
              {isPinned ? "Gepinnt" : "Pinnen"}
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="rounded-full border border-rose-400/20 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-400/15 dark:text-rose-200"
            >
              Löschen
            </button>
          ) : null}
          {onSave ? (
            <button
              type="button"
              onClick={onSave}
              className="rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
            >
              Speichern
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4">
        <input
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder="Notiztitel"
          className="h-12 rounded-2xl border border-white/[0.12] bg-white/10 px-4 text-base font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[color:var(--sf-accent)] dark:text-white"
        />

        <div className="flex flex-wrap items-center gap-2">
          {toolbarActions.map(({ label, token, icon: Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                const next = wrapSelection(contentRef.current, token, token);
                if (next !== null) onContentChange(next);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/10 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-white/[0.15] dark:text-slate-200"
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <textarea
          ref={contentRef}
          value={content}
          onChange={(event) => onContentChange(event.target.value)}
          placeholder="Schreibe hier in leichtem Markdown ..."
          rows={14}
          className="min-h-[280px] rounded-[24px] border border-white/[0.12] bg-white/[0.08] px-4 py-4 text-sm leading-7 text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[color:var(--sf-accent)] dark:text-white"
        />

        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <label className="grid gap-2">
            <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              Tags
            </span>
            <input
              value={tagString}
              onChange={(event) =>
                onTagsChange(
                  event.target.value
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                )
              }
              placeholder="z. B. Mathe, Prüfung, Zusammenfassung"
              className="h-11 rounded-2xl border border-white/[0.12] bg-white/10 px-4 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[color:var(--sf-accent)] dark:text-white"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              Ordner
            </span>
            <select
              value={folderId ?? ""}
              onChange={(event) => onFolderChange(event.target.value)}
              className="h-11 rounded-2xl border border-white/[0.12] bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
            >
              <option value="">Kein Ordner</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </GlassCard>
  );
}
