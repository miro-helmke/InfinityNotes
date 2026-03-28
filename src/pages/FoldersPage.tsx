import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { FolderList, GlassCard, Header } from '@/components';
import { useWorkspaceQuery } from '@/hooks/use-canvas';
import { useFolderMutations, useFoldersQuery, useNotesQuery, useTasksQuery } from '@/hooks/use-studyflow';

const folderColors = ['#0f766e', '#0ea5e9', '#f97316', '#8b5cf6', '#e11d48', '#22c55e'];

interface FolderDraft {
  color: string;
  title: string;
}

const defaultDraft: FolderDraft = {
  color: folderColors[0],
  title: '',
};

export const FoldersPage = () => {
  const workspaceQuery = useWorkspaceQuery();
  const projectId = workspaceQuery.data?.id;
  const foldersQuery = useFoldersQuery(projectId);
  const notesQuery = useNotesQuery(projectId);
  const tasksQuery = useTasksQuery(projectId);
  const folderMutations = useFolderMutations();
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FolderDraft>(defaultDraft);

  const counts = useMemo(() => {
    const noteCounts = new Map<string, number>();
    const taskCounts = new Map<string, number>();

    for (const note of notesQuery.data ?? []) {
      noteCounts.set(note.folder_id, (noteCounts.get(note.folder_id) ?? 0) + 1);
    }

    for (const task of tasksQuery.data ?? []) {
      taskCounts.set(task.folder_id, (taskCounts.get(task.folder_id) ?? 0) + 1);
    }

    return { noteCounts, taskCounts };
  }, [notesQuery.data, tasksQuery.data]);

  const selectedFolder = useMemo(
    () => (foldersQuery.data ?? []).find((folder) => folder.id === selectedFolderId) ?? null,
    [foldersQuery.data, selectedFolderId],
  );

  useEffect(() => {
    if (!selectedFolderId && foldersQuery.data?.[0]) {
      setSelectedFolderId(foldersQuery.data[0].id);
    }
  }, [foldersQuery.data, selectedFolderId]);

  useEffect(() => {
    if (selectedFolder) {
      setDraft({
        color: selectedFolder.color,
        title: selectedFolder.title,
      });
      return;
    }

    setDraft(defaultDraft);
  }, [selectedFolder]);

  const folderItems = (foldersQuery.data ?? []).map((folder) => ({
    id: folder.id,
    title: folder.title,
    color: folder.color,
    noteCount: counts.noteCounts.get(folder.id) ?? 0,
    taskCount: counts.taskCounts.get(folder.id) ?? 0,
    isDefault: ['General', 'School / Study', 'Personal', 'Allgemein', 'Schule / Studium', 'Privat'].includes(folder.title),
    parentId: folder.parent_id,
  }));

  const handleCreate = () => {
    setSelectedFolderId(null);
    setDraft(defaultDraft);
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      toast.error('Bitte gib dem Ordner einen Titel.');
      return;
    }

    try {
      if (selectedFolder) {
        await folderMutations.updateFolder.mutateAsync({
          folderId: selectedFolder.id,
          values: {
            color: draft.color,
            title: draft.title.trim(),
          },
        });
        toast.success('Ordner gespeichert.');
      } else {
        const created = await folderMutations.createFolder.mutateAsync({
          color: draft.color,
          parent_id: null,
          project_id: projectId!,
          title: draft.title.trim(),
        });
        setSelectedFolderId(created.id);
        toast.success('Ordner erstellt.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Ordner konnte nicht gespeichert werden.');
    }
  };

  const handleDelete = async (folderId: string) => {
    const fallback = (foldersQuery.data ?? []).find((folder) => folder.id !== folderId);

    if (!fallback) {
      toast.error('Mindestens ein Ordner muss erhalten bleiben.');
      return;
    }

    try {
      await folderMutations.deleteFolder.mutateAsync({
        folderId,
        fallbackFolderId: fallback.id,
        projectId: projectId!,
      });
      if (selectedFolderId === folderId) {
        setSelectedFolderId(fallback.id);
      }
      toast.success(`Ordner gelöscht. Inhalte wurden nach ${fallback.title} verschoben.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Ordner konnte nicht gelöscht werden.');
    }
  };

  if (foldersQuery.isLoading || notesQuery.isLoading || tasksQuery.isLoading) {
    return (
      <GlassCard className="p-10 text-center text-sm text-slate-600 dark:text-slate-300">
        Ordner werden geladen...
      </GlassCard>
    );
  }

  return (
    <div className="space-y-6">
      <Header
        title="Folders"
        subtitle="Desktop-orientierte Struktur für Notes und Tasks. Unterordner sind im Datenmodell vorbereitet."
        actions={
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            Neuer Ordner
          </button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
        <GlassCard className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Ordnerübersicht</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Notes und Tasks lassen sich später über `parent_id` auch in echte Hierarchien erweitern.
            </p>
          </div>
          <FolderList
            folders={folderItems}
            activeFolderId={selectedFolderId}
            onCreate={handleCreate}
            onSelect={setSelectedFolderId}
            onEdit={(folder) => {
              setSelectedFolderId(folder.id);
            }}
            onDelete={(folder) => handleDelete(folder.id)}
          />
        </GlassCard>

        <GlassCard className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
                {selectedFolder ? 'Ordner bearbeiten' : 'Ordner erstellen'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Farbe, Titel und spätere Hierarchie werden hier vorbereitet.
              </p>
            </div>
            {selectedFolder ? (
              <button
                type="button"
                onClick={() => handleDelete(selectedFolder.id)}
                className="inline-flex items-center gap-2 rounded-full border border-rose-400/20 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-400/15 dark:text-rose-200"
              >
                <Trash2 className="h-4 w-4" />
                Löschen
              </button>
            ) : null}
          </div>

          <div className="grid gap-4">
            <label className="grid gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                Titel
              </span>
              <input
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                placeholder="z. B. Klausurenphase"
                className="h-12 rounded-2xl border border-white/15 bg-white/10 px-4 text-sm text-slate-950 outline-none transition focus:border-[color:var(--sf-accent)] dark:text-white"
              />
            </label>

            <div className="grid gap-3">
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                Farbe
              </span>
              <div className="flex flex-wrap gap-3">
                {folderColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setDraft((current) => ({ ...current, color }))}
                    className={`h-10 w-10 rounded-full border-4 transition ${
                      draft.color === color ? 'border-white shadow-lg' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <div className="rounded-[24px] border border-white/15 bg-white/10 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Notes</div>
                <div className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">
                  {selectedFolder ? counts.noteCounts.get(selectedFolder.id) ?? 0 : 0}
                </div>
              </div>
              <div className="rounded-[24px] border border-white/15 bg-white/10 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Tasks</div>
                <div className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">
                  {selectedFolder ? counts.taskCounts.get(selectedFolder.id) ?? 0 : 0}
                </div>
              </div>
              <div className="rounded-[24px] border border-white/15 bg-white/10 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                  Parent
                </div>
                <div className="mt-2 text-sm font-medium text-slate-950 dark:text-white">
                  {selectedFolder?.parent_id ?? 'Für MVP nicht genutzt'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={handleCreate}
              className="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-white/15 dark:text-slate-200"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
            >
              <Save className="h-4 w-4" />
              {selectedFolder ? 'Änderungen speichern' : 'Ordner erstellen'}
            </button>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
