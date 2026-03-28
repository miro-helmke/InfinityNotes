import { CalendarDays, CheckCircle2, Circle, Clock3 } from "lucide-react";
import { cn, formatDateLabel } from "../utils";
import { GlassCard } from "../ui/GlassCard";
import type { TaskItem } from "../types";
import { EmptyState } from "../ui/EmptyState";

interface TaskListProps {
  tasks: TaskItem[];
  selectedTaskId?: string | null;
  onSelect?: (taskId: string) => void;
  onToggleStatus?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  className?: string;
}

const priorityStyles: Record<TaskItem["priority"], string> = {
  low: "border-slate-400/15 bg-slate-400/10 text-slate-600 dark:text-slate-200",
  medium: "border-amber-400/20 bg-amber-400/10 text-amber-700 dark:text-amber-200",
  high: "border-rose-400/20 bg-rose-400/10 text-rose-700 dark:text-rose-200",
};

export function TaskList({
  tasks,
  selectedTaskId,
  onSelect,
  onToggleStatus,
  onDelete,
  className,
}: TaskListProps) {
  if (tasks.length === 0) {
    return (
      <EmptyState
        className={className}
        title="Noch keine Tasks"
        description="Plane Lernaufgaben und markiere sie Schritt für Schritt als erledigt."
      />
    );
  }

  return (
    <div className={cn("grid gap-3", className)}>
      {tasks.map((task) => {
        const active = task.id === selectedTaskId;
        const done = task.status === "done";

        return (
          <GlassCard
            key={task.id}
            className={cn("group transition", active && "ring-2 ring-[color:var(--sf-accent)]")}
            interactive
            padding="none"
          >
            <div className="flex items-start gap-4 p-4">
              <button
                type="button"
                onClick={() => onToggleStatus?.(task.id)}
                className={cn(
                  "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition",
                  done
                    ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-700 dark:text-emerald-200"
                    : "border-white/10 bg-white/10 text-slate-600 dark:text-slate-300",
                )}
              >
                {done ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
              </button>

              <button type="button" onClick={() => onSelect?.(task.id)} className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className={cn("text-sm font-semibold", done && "text-slate-400 line-through dark:text-slate-500")}>
                    {task.title}
                  </h3>
                  <span className={cn("rounded-full border px-2.5 py-1 text-[11px] font-medium", priorityStyles[task.priority])}>
                    {task.priority}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {task.status}
                  </span>
                </div>

                {task.description ? (
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {task.description}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {task.folderTitle ? (
                    <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1">{task.folderTitle}</span>
                  ) : null}
                  {task.dueDate ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/10 px-2.5 py-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDateLabel(task.dueDate)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/10 px-2.5 py-1">
                      <Clock3 className="h-3.5 w-3.5" />
                      Kein Fälligkeitsdatum
                    </span>
                  )}
                </div>
              </button>

              {onDelete ? (
                <button
                  type="button"
                  onClick={() => onDelete(task.id)}
                  className="rounded-full border border-white/10 bg-white/10 px-3 py-2 text-xs font-medium text-rose-600 transition hover:text-rose-500 dark:text-rose-300"
                >
                  Löschen
                </button>
              ) : null}
            </div>
          </GlassCard>
        );
      })}
    </div>
  );
}

