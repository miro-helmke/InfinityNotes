import { Plus } from "lucide-react";
import { useState } from "react";
import { GlassCard } from "../ui/GlassCard";
import type { ComposerFolderOption, TaskPriority } from "../types";
import { cn } from "../utils";

interface TaskComposerValues {
  title: string;
  description: string;
  dueDate: string;
  priority: TaskPriority;
  folderId: string;
}

interface TaskComposerProps {
  folders: ComposerFolderOption[];
  onSubmit: (values: TaskComposerValues) => void;
  className?: string;
}

const initialValues: TaskComposerValues = {
  title: "",
  description: "",
  dueDate: "",
  priority: "medium",
  folderId: "",
};

export function TaskComposer({ folders, onSubmit, className }: TaskComposerProps) {
  const [values, setValues] = useState<TaskComposerValues>(initialValues);

  return (
    <GlassCard className={cn("space-y-4", className)} padding="lg">
      <div>
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Task anlegen</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Kompakt, schnell und ohne unnötige Ablenkung.</p>
      </div>

      <div className="grid gap-3">
        <input
          value={values.title}
          onChange={(event) => setValues((current) => ({ ...current, title: event.target.value }))}
          placeholder="Task-Titel"
          className="h-12 rounded-2xl border border-white/[0.12] bg-white/10 px-4 text-sm font-medium text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[color:var(--sf-accent)] dark:text-white"
        />
        <textarea
          value={values.description}
          onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))}
          placeholder="Beschreibung"
          rows={4}
          className="rounded-[24px] border border-white/[0.12] bg-white/[0.08] px-4 py-4 text-sm leading-6 text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[color:var(--sf-accent)] dark:text-white"
        />

        <div className="grid gap-3 xl:grid-cols-3">
          <label className="grid gap-2">
            <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              Fällig
            </span>
            <input
              type="date"
              value={values.dueDate}
              onChange={(event) => setValues((current) => ({ ...current, dueDate: event.target.value }))}
              className="h-11 rounded-2xl border border-white/[0.12] bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              Priorität
            </span>
            <select
              value={values.priority}
              onChange={(event) =>
                setValues((current) => ({ ...current, priority: event.target.value as TaskPriority }))
              }
              className="h-11 rounded-2xl border border-white/[0.12] bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
            >
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
            </select>
          </label>

          <label className="grid gap-2">
            <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
              Ordner
            </span>
            <select
              value={values.folderId}
              onChange={(event) => setValues((current) => ({ ...current, folderId: event.target.value }))}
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

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            onSubmit(values);
            setValues(initialValues);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          Task erstellen
        </button>
      </div>
    </GlassCard>
  );
}
