import { Save, SquareCheckBig, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  EmptyState,
  GlassCard,
  Header,
  TaskComposer,
  TaskList,
  type ComposerFolderOption,
} from '@/components';
import { useWorkspaceQuery } from '@/hooks/use-canvas';
import { useFoldersQuery, useTaskMutations, useTasksQuery } from '@/hooks/use-studyflow';
import { toDateInputValue } from '@/lib/utils/date';

interface TaskDraft {
  description: string;
  due_date: string;
  folder_id: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'done';
  title: string;
}

const toIsoFromDateInput = (value: string) => {
  if (!value) {
    return null;
  }

  return new Date(`${value}T12:00:00`).toISOString();
};

export const TasksPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTaskParam = searchParams.get('task');
  const workspaceQuery = useWorkspaceQuery();
  const projectId = workspaceQuery.data?.id;
  const foldersQuery = useFoldersQuery(projectId);
  const tasksQuery = useTasksQuery(projectId);
  const taskMutations = useTaskMutations();
  const [searchValue, setSearchValue] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(currentTaskParam);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const folderLookup = useMemo(
    () => new Map((foldersQuery.data ?? []).map((folder) => [folder.id, folder.title])),
    [foldersQuery.data],
  );

  const filteredTasks = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    return (tasksQuery.data ?? []).filter((task) => {
      if (!query) {
        return true;
      }

      return [task.title, task.description ?? '', folderLookup.get(task.folder_id) ?? '']
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [folderLookup, searchValue, tasksQuery.data]);

  const selectedTask = useMemo(
    () =>
      filteredTasks.find((task) => task.id === selectedTaskId) ??
      (tasksQuery.data ?? []).find((task) => task.id === selectedTaskId) ??
      null,
    [filteredTasks, selectedTaskId, tasksQuery.data],
  );

  useEffect(() => {
    if (!selectedTaskId && filteredTasks[0]) {
      setSelectedTaskId(filteredTasks[0].id);
      return;
    }

    if (selectedTaskId && !selectedTask && filteredTasks[0]) {
      setSelectedTaskId(filteredTasks[0].id);
    }
  }, [filteredTasks, selectedTask, selectedTaskId]);

  useEffect(() => {
    if ((selectedTaskId ?? null) === (currentTaskParam ?? null)) {
      return;
    }

    const next = new URLSearchParams(searchParams);

    if (selectedTaskId) {
      next.set('task', selectedTaskId);
    } else {
      next.delete('task');
    }

    setSearchParams(next, { replace: true });
  }, [currentTaskParam, searchParams, selectedTaskId, setSearchParams]);

  useEffect(() => {
    if (!selectedTask) {
      setDraft(null);
      return;
    }

    setDraft({
      description: selectedTask.description ?? '',
      due_date: toDateInputValue(selectedTask.due_date),
      folder_id: selectedTask.folder_id,
      priority: selectedTask.priority,
      status: selectedTask.status,
      title: selectedTask.title,
    });
  }, [selectedTask]);

  const folderOptions: ComposerFolderOption[] = (foldersQuery.data ?? []).map((folder) => ({
    color: folder.color,
    id: folder.id,
    title: folder.title,
  }));

  const taskItems = filteredTasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    dueDate: task.due_date,
    folderId: task.folder_id,
    folderTitle: folderLookup.get(task.folder_id),
    priority: task.priority,
    status: task.status,
    pointsAwarded: task.points_awarded,
    completedAt: task.completed_at,
  }));

  const handleCreateTask = async (values: {
    title: string;
    description: string;
    dueDate: string;
    priority: 'low' | 'medium' | 'high';
    folderId: string;
  }) => {
    if (!values.title.trim()) {
      toast.error('Bitte gib dem Task einen Titel.');
      return;
    }

    const fallbackFolderId = values.folderId || foldersQuery.data?.[0]?.id;

    if (!fallbackFolderId) {
      toast.error('Bitte lege zuerst einen Ordner an.');
      return;
    }

    try {
      const created = await taskMutations.createTask.mutateAsync({
        title: values.title.trim(),
        description: values.description.trim() || null,
        due_date: toIsoFromDateInput(values.dueDate),
        folder_id: fallbackFolderId,
        priority: values.priority,
        project_id: projectId!,
        status: 'open',
      });
      setSelectedTaskId(created.id);
      toast.success('Task erstellt.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Task konnte nicht erstellt werden.');
    }
  };

  const handleToggleStatus = async (taskId: string) => {
    const target = (tasksQuery.data ?? []).find((task) => task.id === taskId);

    if (!target) {
      return;
    }

    try {
      await taskMutations.updateTask.mutateAsync({
        taskId,
        values: {
          status: target.status === 'done' ? 'open' : 'done',
        },
      });
      toast.success(target.status === 'done' ? 'Task wieder geöffnet.' : 'Task abgeschlossen.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Task konnte nicht aktualisiert werden.');
    }
  };

  const handleSaveTask = async () => {
    if (!selectedTask || !draft) {
      return;
    }

    if (!draft.title.trim()) {
      toast.error('Bitte gib dem Task einen Titel.');
      return;
    }

    try {
      await taskMutations.updateTask.mutateAsync({
        taskId: selectedTask.id,
        values: {
          description: draft.description.trim() || null,
          due_date: toIsoFromDateInput(draft.due_date.slice(0, 10)),
          folder_id: draft.folder_id,
          priority: draft.priority,
          status: draft.status,
          title: draft.title.trim(),
        },
      });
      toast.success('Task gespeichert.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Task konnte nicht gespeichert werden.');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await taskMutations.deleteTask.mutateAsync(taskId);
      if (selectedTaskId === taskId) {
        setSelectedTaskId(null);
      }
      toast.success('Task gelöscht.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Task konnte nicht gelöscht werden.');
    }
  };

  if (foldersQuery.isLoading || tasksQuery.isLoading) {
    return (
      <GlassCard className="p-10 text-center text-sm text-slate-600 dark:text-slate-300">
        Tasks werden geladen...
      </GlassCard>
    );
  }

  if (!foldersQuery.data?.length) {
    return (
      <EmptyState
        title="Noch keine Ordner verfügbar"
        description="Tasks müssen einem Ordner zugeordnet sein. Lege zuerst im Bereich Folders einen Ordner an."
        icon={<SquareCheckBig className="h-6 w-6" />}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Header
        title="Tasks"
        subtitle="Aufgaben mit Priorität, Fälligkeit, Status und sauberer Punktevergabe."
        searchValue={searchValue}
        onSearchChange={setSearchValue}
      />

      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-6">
          <TaskComposer
            folders={folderOptions}
            onSubmit={handleCreateTask}
          />
          <GlassCard className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Task Queue</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Ein Task vergibt genau einmal Punkte, auch wenn der Status später erneut geändert wird.
              </p>
            </div>
            <TaskList
              tasks={taskItems}
              selectedTaskId={selectedTaskId}
              onSelect={setSelectedTaskId}
              onToggleStatus={handleToggleStatus}
              onDelete={handleDeleteTask}
            />
          </GlassCard>
        </div>

        {selectedTask && draft ? (
          <GlassCard className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Task bearbeiten</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Status, Priorität, Fälligkeit und Ordner lassen sich hier feinjustieren.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteTask(selectedTask.id)}
                className="inline-flex items-center gap-2 rounded-full border border-rose-400/20 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-400/15 dark:text-rose-200"
              >
                <Trash2 className="h-4 w-4" />
                Löschen
              </button>
            </div>

            <div className="grid gap-4">
              <label className="grid gap-2">
                <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                  Titel
                </span>
                <input
                  value={draft.title}
                  onChange={(event) => setDraft((current) => ({ ...current!, title: event.target.value }))}
                  className="h-12 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
                />
              </label>

              <label className="grid gap-2">
                <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                  Beschreibung
                </span>
                <textarea
                  rows={6}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current!, description: event.target.value }))
                  }
                  className="rounded-[24px] border border-white/15 bg-white/10 px-4 py-4 text-sm leading-6 text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
                />
              </label>

              <div className="grid gap-4 xl:grid-cols-2">
                <label className="grid gap-2">
                  <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                    Fälligkeitsdatum
                  </span>
                  <input
                    type="date"
                    value={draft.due_date.slice(0, 10)}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current!, due_date: event.target.value }))
                    }
                    className="h-11 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
                  />
                </label>

                <label className="grid gap-2">
                  <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                    Status
                  </span>
                  <select
                    value={draft.status}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current!,
                        status: event.target.value as TaskDraft['status'],
                      }))
                    }
                    className="h-11 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
                  >
                    <option value="open">open</option>
                    <option value="in_progress">in_progress</option>
                    <option value="done">done</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                <label className="grid gap-2">
                  <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                    Priorität
                  </span>
                  <select
                    value={draft.priority}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current!,
                        priority: event.target.value as TaskDraft['priority'],
                      }))
                    }
                    className="h-11 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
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
                    value={draft.folder_id}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current!, folder_id: event.target.value }))
                    }
                    className="h-11 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
                  >
                    {folderOptions.map((folder) => (
                      <option
                        key={folder.id}
                        value={folder.id}
                      >
                        {folder.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveTask}
                  className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
                >
                  <Save className="h-4 w-4" />
                  Änderungen speichern
                </button>
              </div>
            </div>
          </GlassCard>
        ) : (
          <EmptyState
            title="Wähle einen Task"
            description="Links findest du alle offenen und erledigten Aufgaben. Ein Klick öffnet die Bearbeitung."
            icon={<SquareCheckBig className="h-6 w-6" />}
          />
        )}
      </div>
    </div>
  );
};
