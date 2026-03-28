import { FilePlus2, NotebookText, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  EmptyState,
  GlassCard,
  Header,
  NoteEditor,
  NoteList,
  type ComposerFolderOption,
} from '@/components';
import { useWorkspaceQuery } from '@/hooks/use-canvas';
import { useFoldersQuery, useNoteMutations, useNotesQuery } from '@/hooks/use-studyflow';

interface NoteDraft {
  content: string;
  folder_id: string;
  is_pinned: boolean;
  tags: string[];
  title: string;
}

const createBlankDraft = (folderId: string): NoteDraft => ({
  content: '',
  folder_id: folderId,
  is_pinned: false,
  tags: [],
  title: '',
});

export const NotesPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const workspaceQuery = useWorkspaceQuery();
  const projectId = workspaceQuery.data?.id;
  const foldersQuery = useFoldersQuery(projectId);
  const notesQuery = useNotesQuery(projectId);
  const noteMutations = useNoteMutations();
  const [searchValue, setSearchValue] = useState('');
  const defaultFolderId = foldersQuery.data?.[0]?.id ?? '';
  const [draft, setDraft] = useState<NoteDraft>(createBlankDraft(defaultFolderId));

  const folderLookup = useMemo(
    () => new Map((foldersQuery.data ?? []).map((folder) => [folder.id, folder.title])),
    [foldersQuery.data],
  );

  const filteredNotes = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    return (notesQuery.data ?? []).filter((note) => {
      if (!query) {
        return true;
      }

      return [note.title, note.content, ...note.tags, folderLookup.get(note.folder_id) ?? '']
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [folderLookup, notesQuery.data, searchValue]);

  const selectedNote = useMemo(
    () => filteredNotes.find((note) => note.id === id) ?? (notesQuery.data ?? []).find((note) => note.id === id),
    [filteredNotes, id, notesQuery.data],
  );

  const pinnedCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();

    for (const note of notesQuery.data ?? []) {
      if (!note.is_pinned) {
        continue;
      }

      counts.set(note.folder_id, (counts.get(note.folder_id) ?? 0) + 1);
    }

    return counts;
  }, [notesQuery.data]);

  const canPin = useMemo(() => {
    const currentCount = pinnedCountByFolder.get(draft.folder_id) ?? 0;
    const noteWasPinnedInSameFolder =
      selectedNote?.is_pinned && selectedNote.folder_id === draft.folder_id;

    return draft.is_pinned || noteWasPinnedInSameFolder || currentCount < 3;
  }, [draft.folder_id, draft.is_pinned, pinnedCountByFolder, selectedNote]);

  useEffect(() => {
    if (selectedNote) {
      setDraft({
        content: selectedNote.content,
        folder_id: selectedNote.folder_id,
        is_pinned: selectedNote.is_pinned,
        tags: selectedNote.tags,
        title: selectedNote.title,
      });
      return;
    }

    if (defaultFolderId) {
      setDraft(createBlankDraft(defaultFolderId));
    }
  }, [defaultFolderId, selectedNote]);

  const folderOptions: ComposerFolderOption[] = (foldersQuery.data ?? []).map((folder) => ({
    color: folder.color,
    id: folder.id,
    title: folder.title,
  }));

  const noteItems = filteredNotes.map((note) => ({
    id: note.id,
    title: note.title,
    content: note.content,
    folderId: note.folder_id,
    folderTitle: folderLookup.get(note.folder_id),
    isPinned: note.is_pinned,
    tags: note.tags,
    updatedAt: note.updated_at,
  }));

  const resetToNewDraft = () => {
    if (!defaultFolderId) {
      toast.error('Lege zuerst einen Ordner an.');
      return;
    }

    navigate('/notes');
    setDraft(createBlankDraft(defaultFolderId));
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      toast.error('Bitte gib der Note einen Titel.');
      return;
    }

    if (!draft.folder_id) {
      toast.error('Bitte wähle einen Ordner.');
      return;
    }

    try {
      if (selectedNote) {
        await noteMutations.updateNote.mutateAsync({
          noteId: selectedNote.id,
          values: {
            content: draft.content,
            folder_id: draft.folder_id,
            is_pinned: draft.is_pinned,
            tags: draft.tags,
            title: draft.title.trim(),
          },
        });
        toast.success('Note gespeichert.');
      } else {
        const created = await noteMutations.createNote.mutateAsync({
          content: draft.content,
          folder_id: draft.folder_id,
          is_pinned: draft.is_pinned,
          project_id: projectId!,
          tags: draft.tags,
          title: draft.title.trim(),
        });
        toast.success('Note erstellt. +2 Punkte wurden lokal gutgeschrieben.');
        navigate(`/notes/${created.id}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Note konnte nicht gespeichert werden.');
    }
  };

  const handleDelete = async () => {
    if (!selectedNote) {
      return;
    }

    try {
      await noteMutations.deleteNote.mutateAsync(selectedNote.id);
      toast.success('Note gelöscht.');
      navigate('/notes');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Note konnte nicht gelöscht werden.');
    }
  };

  const handleQuickTogglePin = async (noteId: string) => {
    const target = (notesQuery.data ?? []).find((note) => note.id === noteId);

    if (!target) {
      return;
    }

    try {
      await noteMutations.updateNote.mutateAsync({
        noteId,
        values: {
          is_pinned: !target.is_pinned,
        },
      });
      toast.success(target.is_pinned ? 'Pin entfernt.' : 'Note gepinnt.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Pin konnte nicht geändert werden.');
    }
  };

  if (foldersQuery.isLoading || notesQuery.isLoading) {
    return (
      <GlassCard className="p-10 text-center text-sm text-slate-600 dark:text-slate-300">
        Notes werden geladen...
      </GlassCard>
    );
  }

  if (!foldersQuery.data?.length) {
    return (
      <EmptyState
        title="Noch keine Ordner verfügbar"
        description="Notizen müssen einem Ordner zugeordnet sein. Lege zuerst im Bereich Folders einen Ordner an."
        icon={<NotebookText className="h-6 w-6" />}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Header
        title="Notes"
        subtitle="Notizen mit Ordnerzuordnung, Tags, Pins und schneller Suche."
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        actions={
          <button
            type="button"
            onClick={resetToNewDraft}
            className="inline-flex items-center gap-2 rounded-full bg-[color:var(--sf-accent)] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
          >
            <FilePlus2 className="h-4 w-4" />
            Neue Note
          </button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <GlassCard className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Alle Notes</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Pinned Notes sind pro Ordner auf drei limitiert.
            </p>
          </div>
          <NoteList
            notes={noteItems}
            selectedNoteId={selectedNote?.id ?? null}
            onSelect={(noteId) => navigate(`/notes/${noteId}`)}
            onTogglePin={handleQuickTogglePin}
          />
        </GlassCard>

        <div className="space-y-4">
          <NoteEditor
            title={draft.title}
            content={draft.content}
            tags={draft.tags}
            folderId={draft.folder_id}
            folders={folderOptions}
            isPinned={draft.is_pinned}
            canPin={canPin}
            onTitleChange={(value) => setDraft((current) => ({ ...current, title: value }))}
            onContentChange={(value) => setDraft((current) => ({ ...current, content: value }))}
            onTagsChange={(tags) => setDraft((current) => ({ ...current, tags }))}
            onFolderChange={(folderId) => setDraft((current) => ({ ...current, folder_id: folderId }))}
            onTogglePin={() => {
              if (!canPin && !draft.is_pinned) {
                toast.error('Maximal drei Pins pro Ordner.');
                return;
              }

              setDraft((current) => ({ ...current, is_pinned: !current.is_pinned }));
            }}
            onSave={handleSave}
            onDelete={selectedNote ? handleDelete : undefined}
          />

          {!selectedNote ? (
            <GlassCard className="flex items-center justify-between gap-4" padding="md">
              <div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">Neue Note im Draft-Modus</div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Beim Speichern wird automatisch ein Point Event für die Notizerstellung angelegt.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-white/15 dark:text-slate-200"
              >
                <Save className="h-4 w-4" />
                Speichern
              </button>
            </GlassCard>
          ) : (
            <GlassCard className="flex items-center justify-between gap-4" padding="md">
              <div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">Aktive Notiz</div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Änderungen werden gezielt gespeichert. Löschen entfernt die Note endgültig.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-2 rounded-full border border-rose-400/20 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-400/15 dark:text-rose-200"
              >
                <Trash2 className="h-4 w-4" />
                Löschen
              </button>
            </GlassCard>
          )}
        </div>
      </div>
    </div>
  );
};
