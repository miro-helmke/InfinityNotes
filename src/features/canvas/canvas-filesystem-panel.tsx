import { useMemo, useState } from 'react';
import type { DragEvent, KeyboardEvent, MouseEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Heading1,
  PenSquare,
  Plus,
  Settings,
  Target,
  Type,
} from 'lucide-react';

import { cn } from '@/components';
import { useI18n } from '@/lib/i18n';
import type { Folder as StudyFolder, Workspace } from '@/types/domain';

import type { CanvasNodeSnapshot } from './types';

interface CanvasFilesystemPanelProps {
  activeWorkspaceId: string | null;
  activeWorkspaceTitle: string;
  collapsed: boolean;
  collections: Array<StudyFolder & { noteCount: number; taskCount: number }>;
  noteNodes: CanvasNodeSnapshot[];
  onCollectionContextMenu: (
    collectionId: string,
    position: { x: number; y: number },
  ) => void;
  onMoveNodeToCollection: (nodeId: string, collectionId: string) => void;
  onCreateCollection: () => void;
  onCreateHeading: () => void;
  onCreateNote: () => void;
  onCreateTask: () => void;
  onCreateText: () => void;
  onCreateWorkspace: () => void;
  onNodeContextMenu: (nodeId: string, position: { x: number; y: number }) => void;
  onOpenSettings: () => void;
  onRenameCollection: (collectionId: string, nextTitle: string) => void;
  onUpdateCollectionColor: (collectionId: string, nextColor: string) => void;
  onWorkspaceContextMenu: (
    workspaceId: string,
    position: { x: number; y: number },
  ) => void;
  onRenameWorkspace: (workspaceId: string) => void;
  onSelectCollection: (collectionId: string) => void;
  onSelectNode: (nodeId: string) => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onToggleCollapse: () => void;
  selectedCollectionId: string | null;
  selectedNodeId: string | null;
  taskNodes: CanvasNodeSnapshot[];
  textNodes: CanvasNodeSnapshot[];
  workspaces: Workspace[];
}

const itemClass =
  'group flex w-full items-center gap-2 rounded-[11px] border border-transparent px-2.5 py-1.5 text-left text-[12px] transition hover:border-white/[0.08] hover:bg-white/[0.04]';

const railButtonClass =
  'flex h-9 w-9 items-center justify-center rounded-[12px] border border-transparent text-muted transition hover:border-white/[0.08] hover:bg-white/[0.05] hover:text-foreground';

const collectionColorOptions = ['#3559f6', '#2aa889', '#d97706', '#7c3aed', '#e11d48', '#06b6d4', '#84cc16', '#f97316'];

export const CanvasFilesystemPanel = ({
  activeWorkspaceId,
  activeWorkspaceTitle,
  collapsed,
  collections,
  noteNodes,
  onCollectionContextMenu,
  onMoveNodeToCollection,
  onCreateCollection,
  onCreateHeading,
  onCreateNote,
  onCreateTask,
  onCreateText,
  onCreateWorkspace,
  onNodeContextMenu,
  onOpenSettings,
  onRenameCollection,
  onUpdateCollectionColor,
  onWorkspaceContextMenu,
  onRenameWorkspace,
  onSelectCollection,
  onSelectNode,
  onSelectWorkspace,
  onToggleCollapse,
  selectedCollectionId,
  selectedNodeId,
  taskNodes,
  textNodes,
  workspaces,
}: CanvasFilesystemPanelProps) => {
  const { text, formatTaskStatus } = useI18n();
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dropTargetCollectionId, setDropTargetCollectionId] = useState<string | null>(null);
  const [renamingCollectionId, setRenamingCollectionId] = useState<string | null>(null);
  const [colorPickerCollectionId, setColorPickerCollectionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const collectionTitleById = useMemo(
    () => new Map(collections.map((collection) => [collection.id, collection.title])),
    [collections],
  );

  const handleCollectionContextMenu = (
    event: MouseEvent<HTMLButtonElement>,
    collectionId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onCollectionContextMenu(collectionId, { x: event.clientX, y: event.clientY });
  };

  const handleNodeContextMenu = (event: MouseEvent<HTMLButtonElement>, nodeId: string) => {
    event.preventDefault();
    event.stopPropagation();
    onNodeContextMenu(nodeId, { x: event.clientX, y: event.clientY });
  };

  const handleWorkspaceContextMenu = (
    event: MouseEvent<HTMLButtonElement | HTMLDivElement>,
    workspaceId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    onWorkspaceContextMenu(workspaceId, { x: event.clientX, y: event.clientY });
  };

  const startRenamingCollection = (collectionId: string) => {
    const collection = collections.find((entry) => entry.id === collectionId);
    if (!collection) {
      return;
    }

    setRenamingCollectionId(collectionId);
    setRenameDraft(collection.title);
    setColorPickerCollectionId(null);
  };

  const commitCollectionRename = () => {
    if (!renamingCollectionId) {
      return;
    }

    const nextTitle = renameDraft.trim();
    const currentTitle = collectionTitleById.get(renamingCollectionId) ?? '';
    setRenamingCollectionId(null);

    if (!nextTitle || nextTitle === currentTitle) {
      setRenameDraft('');
      return;
    }

    onRenameCollection(renamingCollectionId, nextTitle);
    setRenameDraft('');
  };

  const cancelCollectionRename = () => {
    setRenamingCollectionId(null);
    setRenameDraft('');
  };

  const toggleCollectionColorPicker = (collectionId: string) => {
    setColorPickerCollectionId((current) => (current === collectionId ? null : collectionId));
    setRenamingCollectionId(null);
    setRenameDraft('');
  };

  const handleCollectionColorSelect = (collectionId: string, nextColor: string) => {
    onUpdateCollectionColor(collectionId, nextColor);
    setColorPickerCollectionId(null);
  };

  const handleCollectionRenameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitCollectionRename();
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      cancelCollectionRename();
    }
  };

  const handleNodeDragStart = (event: DragEvent<HTMLButtonElement>, nodeId: string) => {
    event.dataTransfer.setData('application/infinitynotes-node-id', nodeId);
    event.dataTransfer.effectAllowed = 'move';
    setDraggingNodeId(nodeId);
  };

  const handleCollectionDragOver = (
    event: DragEvent<HTMLDivElement>,
    collectionId: string,
  ) => {
    const draggedNode = event.dataTransfer.getData('application/infinitynotes-node-id') || event.dataTransfer.getData('application/studyflow-node-id');
    if (!draggedNode) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTargetCollectionId(collectionId);
  };

  const handleCollectionDrop = (event: DragEvent<HTMLDivElement>, collectionId: string) => {
    const draggedNode = event.dataTransfer.getData('application/infinitynotes-node-id') || event.dataTransfer.getData('application/studyflow-node-id');
    if (!draggedNode) {
      return;
    }

    event.preventDefault();
    setDropTargetCollectionId(null);
    setDraggingNodeId(null);
    onMoveNodeToCollection(draggedNode, collectionId);
  };

  const handleDragEnd = () => {
    setDraggingNodeId(null);
    setDropTargetCollectionId(null);
  };

  const previewText = (node: CanvasNodeSnapshot) =>
    node.kind === 'text' && node.variant === 'h1'
      ? text.canvas.filesystem.heading
      : node.content
        ? node.content.replace(/\s+/g, ' ').slice(0, 40)
        : node.kind === 'task'
          ? text.canvas.filesystem.taskItem
          : text.canvas.filesystem.canvasBlock;

  const noteSubtitle = (node: CanvasNodeSnapshot) =>
    collectionTitleById.get(node.folderId ?? '') || previewText(node);

  return (
    <aside
      className={cn(
        'sf-canvas-panel absolute left-4 top-4 z-20 flex h-[calc(100vh-8rem)] overflow-hidden rounded-[22px] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
        collapsed ? 'w-[68px]' : 'w-[252px]',
      )}
    >
      <div className="flex w-[68px] shrink-0 flex-col items-center border-r border-white/[0.06] px-3 py-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-white/[0.08] bg-white/[0.04] text-foreground transition hover:border-white/[0.14]"
          title={collapsed ? text.canvas.filesystem.expandSidebar : text.canvas.filesystem.collapseSidebar}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        <div className="mt-4 flex flex-1 flex-col items-center gap-2 overflow-y-auto pb-2">
          {workspaces.map((workspace) => {
            const isActive = workspace.id === activeWorkspaceId;

            return (
              <button
                key={workspace.id}
                type="button"
                onClick={() => onSelectWorkspace(workspace.id)}
                onDoubleClick={() => onRenameWorkspace(workspace.id)}
                onContextMenu={(event) => handleWorkspaceContextMenu(event, workspace.id)}
                title={workspace.title}
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-[14px] border text-[12px] font-semibold uppercase tracking-[0.12em] transition',
                  isActive
                    ? 'border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] text-foreground shadow-[0_16px_34px_-22px_rgba(var(--color-accent),0.55)]'
                    : 'border-white/[0.12] bg-white/[0.12] text-foreground hover:border-white/[0.22] hover:bg-white/[0.18]',
                )}
              >
                {workspace.title.trim().slice(0, 2) || 'W'}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCreateWorkspace}
          className={cn(railButtonClass, 'border border-white/[0.08] bg-white/[0.04]')}
          title={text.canvas.filesystem.newCanvasTab}
        >
          <Plus className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className={cn(railButtonClass, 'mt-2 border border-white/[0.08] bg-white/[0.04]')}
          title={text.common.settings}
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          collapsed ? 'pointer-events-none translate-x-2 opacity-0' : 'translate-x-0 opacity-100',
        )}
      >
        <div className="border-b border-white/[0.06] px-3 py-3">
          <div className="text-[10px] uppercase tracking-[0.2em] text-muted">{text.canvas.filesystem.workspaceFiles}</div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div
              className="min-w-0 flex-1"
              onContextMenu={
                activeWorkspaceId
                  ? (event) => handleWorkspaceContextMenu(event, activeWorkspaceId)
                  : undefined
              }
            >
              <div className="truncate text-sm font-medium text-foreground">{activeWorkspaceTitle}</div>
              <div className="text-[11px] text-muted">{text.canvas.filesystem.autoSavedInfinityCanvas}</div>
            </div>
            {activeWorkspaceId ? (
              <button
                type="button"
                onClick={() => onRenameWorkspace(activeWorkspaceId)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/[0.08] bg-white/[0.04] text-muted transition hover:text-foreground"
                title={text.canvas.filesystem.renameCanvasTab}
              >
                <PenSquare className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="sf-scrollbar flex-1 space-y-4 overflow-y-auto px-2 py-3">
          <section>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted">{text.canvas.filesystem.collections}</div>
              <button
                type="button"
                onClick={onCreateCollection}
                className="text-muted transition hover:text-foreground"
                title={text.canvas.filesystem.addCollection}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {collections.length ? (
                collections.map((collection) => (
                  <div
                    key={collection.id}
                    className="rounded-[12px] transition"
                    style={
                      dropTargetCollectionId === collection.id
                        ? {
                            backgroundColor: `${collection.color}14`,
                            boxShadow: `inset 0 0 0 1px ${collection.color}55`,
                          }
                        : undefined
                    }
                    onDragOver={(event) => handleCollectionDragOver(event, collection.id)}
                    onDragLeave={() => {
                      setDropTargetCollectionId((current) =>
                        current === collection.id ? null : current,
                      );
                    }}
                    onDrop={(event) => handleCollectionDrop(event, collection.id)}
                  >
                    {renamingCollectionId === collection.id ? (
                      <div className="flex items-center gap-2 rounded-[11px] border border-white/[0.1] bg-white/[0.05] px-2.5 py-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: collection.color }}
                        />
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <input
                          value={renameDraft}
                          autoFocus
                          onBlur={commitCollectionRename}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onKeyDown={handleCollectionRenameKeyDown}
                          className="min-w-0 flex-1 bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted"
                        />
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div
                          className={cn(
                            itemClass,
                            selectedCollectionId === collection.id && 'border-white/[0.1] bg-white/[0.05]',
                          )}
                          style={
                            selectedCollectionId === collection.id
                              ? {
                                  boxShadow: `inset 0 0 0 1px ${collection.color}22`,
                                }
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              toggleCollectionColorPicker(collection.id);
                            }}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition hover:scale-105"
                            title={text.canvas.filesystem.changeCollectionColor}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shadow-[0_0_16px_rgba(255,255,255,0.12)]"
                              style={{ backgroundColor: collection.color }}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectCollection(collection.id)}
                            onDoubleClick={() => startRenamingCollection(collection.id)}
                            onContextMenu={(event) => handleCollectionContextMenu(event, collection.id)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-foreground">{collection.title}</div>
                              <div className="truncate text-[11px] text-muted">
                                {text.canvas.filesystem.collectionSummary(
                                  collection.noteCount,
                                  collection.taskCount,
                                )}
                              </div>
                            </div>
                          </button>
                        </div>
                        {colorPickerCollectionId === collection.id ? (
                          <div
                            className="sf-canvas-panel-soft ml-7 flex flex-wrap gap-1.5 rounded-[12px] p-2"
                            onClick={(event) => event.stopPropagation()}
                            onPointerDown={(event) => event.stopPropagation()}
                          >
                            {collectionColorOptions.map((color) => {
                              const isActive = color.toLowerCase() === collection.color.toLowerCase();

                              return (
                                <button
                                  key={color}
                                  type="button"
                                  onClick={() => handleCollectionColorSelect(collection.id, color)}
                                  className={cn(
                                    'h-5 w-5 rounded-full border transition hover:scale-105',
                                    isActive ? 'border-white/60' : 'border-white/10',
                                  )}
                                  style={{
                                    backgroundColor: color,
                                    boxShadow: isActive
                                      ? `0 0 0 2px ${color}44, 0 0 22px ${color}55`
                                      : `0 0 18px ${color}22`,
                                  }}
                                  title={text.canvas.filesystem.setCollectionColor(color)}
                                />
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="px-2.5 py-2 text-[12px] text-muted">{text.canvas.filesystem.noCollectionsYet}</div>
              )}
            </div>
          </section>

          <section>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted">{text.canvas.filesystem.notes}</div>
              <button
                type="button"
                onClick={onCreateNote}
                className="text-muted transition hover:text-foreground"
                title={text.canvas.filesystem.addNote}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {noteNodes.length ? (
                noteNodes.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    draggable
                    onClick={() => onSelectNode(node.id)}
                    onContextMenu={(event) => handleNodeContextMenu(event, node.id)}
                    onDragStart={(event) => handleNodeDragStart(event, node.id)}
                    onDragEnd={handleDragEnd}
                    className={cn(
                      itemClass,
                      'cursor-grab active:cursor-grabbing',
                      draggingNodeId === node.id && 'opacity-55',
                      selectedNodeId === node.id && 'border-white/[0.1] bg-white/[0.05]',
                    )}
                  >
                    <FileText
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: node.folderColor ?? 'rgba(148, 163, 184, 0.88)' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-foreground">{node.title || text.canvas.filesystem.untitledNote}</div>
                      <div className="truncate text-[11px] text-muted">{noteSubtitle(node)}</div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="px-2.5 py-2 text-[12px] text-muted">{text.canvas.filesystem.noNotesYet}</div>
              )}
            </div>
          </section>

          <section>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted">{text.canvas.filesystem.tasks}</div>
              <button
                type="button"
                onClick={onCreateTask}
                className="text-muted transition hover:text-foreground"
                title={text.canvas.filesystem.addTask}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {taskNodes.length ? (
                taskNodes.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    draggable
                    onClick={() => onSelectNode(node.id)}
                    onContextMenu={(event) => handleNodeContextMenu(event, node.id)}
                    onDragStart={(event) => handleNodeDragStart(event, node.id)}
                    onDragEnd={handleDragEnd}
                    className={cn(
                      itemClass,
                      'cursor-grab active:cursor-grabbing',
                      draggingNodeId === node.id && 'opacity-55',
                      selectedNodeId === node.id && 'border-white/[0.1] bg-white/[0.05]',
                    )}
                  >
                    <Target
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: node.folderColor ?? 'rgba(148, 163, 184, 0.88)' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-foreground">{node.title || text.canvas.filesystem.untitledTask}</div>
                      <div className="truncate text-[11px] text-muted">
                        {(() => {
                          const collectionTitle = collectionTitleById.get(node.folderId ?? '');
                          const statusLabel = formatTaskStatus(node.status ?? 'open');
                          return collectionTitle ? `${statusLabel} · ${collectionTitle}` : statusLabel;
                        })()}
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="px-2.5 py-2 text-[12px] text-muted">{text.canvas.filesystem.noTasksYet}</div>
              )}
            </div>
          </section>

          <section>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted">{text.canvas.filesystem.text}</div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onCreateText}
                  className="text-muted transition hover:text-foreground"
                  title={text.canvas.filesystem.addTextBlock}
                >
                  <Type className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onCreateHeading}
                  className="text-muted transition hover:text-foreground"
                  title={text.canvas.filesystem.addHeading}
                >
                  <Heading1 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="space-y-0.5">
              {textNodes.length ? (
                textNodes.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => onSelectNode(node.id)}
                    onContextMenu={(event) => handleNodeContextMenu(event, node.id)}
                    className={cn(
                      itemClass,
                      selectedNodeId === node.id && 'border-white/[0.1] bg-white/[0.05]',
                    )}
                  >
                    {node.variant === 'h1' ? (
                      <Heading1 className="h-3.5 w-3.5 shrink-0 text-muted" />
                    ) : (
                      <Type className="h-3.5 w-3.5 shrink-0 text-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-foreground">{node.title || text.canvas.filesystem.untitledText}</div>
                      <div className="truncate text-[11px] text-muted">{previewText(node)}</div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="px-2.5 py-2 text-[12px] text-muted">{text.canvas.filesystem.noTextBlocksYet}</div>
              )}
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
};
