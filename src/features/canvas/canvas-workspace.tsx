import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns3,
  FilePlus2,
  FolderPlus,
  Link2,
  PenSquare,
  Sparkles,
  SquareCheckBig,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  useCanvasConnectionMutations,
  useCanvasConnectionsQuery,
  useCanvasItemMutations,
  useCanvasItemsQuery,
  usePromptMutations,
  useWorkspacesQuery,
  useWorkspaceMutations,
  useWorkspaceQuery,
} from '@/hooks/use-canvas';
import { useAuth } from '@/hooks/use-auth';
import {
  useAppConfigQuery,
  useFolderMutations,
  useFoldersQuery,
  useNoteMutations,
  useNotesQuery,
  useTaskMutations,
  useTasksQuery,
} from '@/hooks/use-studyflow';
import {
  useChatContextPinsQuery,
  useChatMessagesQuery,
  useChatThreadsQuery,
  useProjectAssistantMutations,
  useProjectOverviewQuery,
} from '@/hooks/use-project-assistant';
import { ConfirmDialog } from '@/components';
import { useI18n } from '@/lib/i18n';
import type { CanvasItem, Note, Task } from '@/types/domain';

import { CanvasAgentRateLimitError, getCanvasAssistantRuntime, runCanvasAgent } from './agent';
import { CanvasAssistantPanel } from './canvas-assistant-panel';
import { CanvasBoard } from './canvas-board';
import { CanvasContextMenu, type CanvasContextMenuItem } from './canvas-context-menu';
import { CanvasFilesystemPanel } from './canvas-filesystem-panel';
import { CanvasSearchBar } from './canvas-search-bar';
import { CanvasZoomDock } from './canvas-zoom-dock';
import type {
  CanvasAllowedNodeType,
  CanvasAgentAction,
  CanvasChatMessage,
  CanvasMentionableNode,
  CanvasNodeSnapshot,
  CanvasPlaybackSection,
  CanvasPlaybackStep,
  CanvasViewport,
} from './types';

type SearchResult = {
  id: string;
  subtitle: string;
  title: string;
  type: 'collection' | 'item';
};

type CanvasNodeHistorySnapshot = {
  content: string;
  height: number;
  historyId: string;
  kind: CanvasNodeSnapshot['kind'];
  meta: CanvasItem['meta'];
  noteData?: Pick<Note, 'folder_id' | 'is_pinned' | 'tags'>;
  priority?: Task['priority'];
  status?: Task['status'];
  taskData?: Pick<Task, 'description' | 'due_date' | 'folder_id' | 'priority' | 'status'>;
  title: string;
  variant?: CanvasNodeSnapshot['variant'];
  width: number;
  x: number;
  y: number;
};

type CanvasConnectionHistorySnapshot = {
  connectionId: string;
  label: string | null;
  sourceHistoryId: string;
  targetHistoryId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isUuid = (value: string | null | undefined): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value.trim());

const isAutoLayoutCanvasAction = (action: CanvasAgentAction) =>
  action.type === 'create_ai_result' ||
  action.type === 'create_board' ||
  action.type === 'create_note' ||
  action.type === 'create_task' ||
  action.type === 'create_text';

type CanvasHistoryEntry = {
  redo: () => Promise<void>;
  undo: () => Promise<void>;
};

type ContextMenuState =
  | {
      canvasX: number;
      canvasY: number;
      clientX: number;
      clientY: number;
      kind: 'canvas';
    }
  | {
      clientX: number;
      clientY: number;
      collectionId: string;
      kind: 'collection';
    }
  | {
      clientX: number;
      clientY: number;
      kind: 'workspace';
      workspaceId: string;
    }
  | {
      clientX: number;
      clientY: number;
      connectionId: string;
      kind: 'connection';
    }
  | {
      clientX: number;
      clientY: number;
      kind: 'node';
      nodeId: string;
    };

const INITIAL_VIEWPORT: CanvasViewport = {
  scale: 1,
  x: 140,
  y: 100,
};
const AI_STEP_DELAY_MS = 180;
const AI_HIGHLIGHT_CLEAR_DELAY_MS = 900;
const AUTO_CONNECT_STORAGE_KEY = 'infinitynotes.canvas.autoConnect';
const LEGACY_AUTO_CONNECT_STORAGE_KEY = 'studyflow.canvas.autoConnect';
const ALLOWED_NODE_TYPES_STORAGE_KEY = 'infinitynotes.canvas.allowedNodeTypes';
const LEGACY_ALLOWED_NODE_TYPES_STORAGE_KEY = 'studyflow.canvas.allowedNodeTypes';

const VIEWPORT_TRANSITION_MS = 520;
const DEFAULT_FOLDER_COLORS = ['#3559f6', '#2aa889', '#d97706', '#7c3aed', '#e11d48'];

const clampScale = (value: number) => Math.min(1.8, Math.max(0.25, value));

const isDuplicateCanvasBindingError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('canvas_items_workspace_note_unique') ||
    message.includes('canvas_items_workspace_task_unique')
  );
};

const isDuplicateFolderTitleError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('folders_owner_title_unique') ||
    message.includes('folders_owner_project_title_unique')
  );
};

const isDuplicateConnectionError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('canvas_connections_workspace_pair_unique');
};

const createNextTitle = (desiredTitle: string, existingTitles: string[]) => {
  const trimmedTitle = desiredTitle.trim();
  if (!trimmedTitle) {
    return desiredTitle;
  }

  const normalizedDesiredTitle = trimmedTitle.toLowerCase();
  const normalizedTitles = new Set(existingTitles.map((title) => title.trim().toLowerCase()));
  if (!normalizedTitles.has(normalizedDesiredTitle)) {
    return trimmedTitle;
  }

  const baseTitle = trimmedTitle.replace(/\s+\d+$/, '').trim() || trimmedTitle;
  const escapedBaseTitle = baseTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedBaseTitle}(?:\\s+(\\d+))?$`, 'i');
  let nextNumber = 2;

  existingTitles.forEach((title) => {
    const match = title.trim().match(pattern);
    if (!match) {
      return;
    }

    const number = match[1] ? Number(match[1]) : 1;
    nextNumber = Math.max(nextNumber, number + 1);
  });

  return `${baseTitle} ${nextNumber}`;
};

const readMetaString = (meta: CanvasItem['meta'], key: string) => {
  if (!meta || Array.isArray(meta) || typeof meta !== 'object') {
    return null;
  }

  const value = (meta as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : null;
};

const readMetaVariant = (meta: CanvasItem['meta']) => {
  const value = readMetaString(meta, 'variant');
  return value === 'h1' ? 'h1' : 'body';
};

const previewText = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, 72);

const cloneCanvasMeta = (meta: CanvasItem['meta']) =>
  JSON.parse(JSON.stringify(meta ?? {})) as CanvasItem['meta'];

const toSerializableJson = (value: unknown) => JSON.parse(JSON.stringify(value ?? []));

const createMessage = (
  role: CanvasChatMessage['role'],
  content: string,
  pending = false,
): CanvasChatMessage => ({
  content,
  createdAt: new Date().toISOString(),
  id: crypto.randomUUID(),
  pending,
  role,
});

const rectanglesOverlap = (
  a: { height: number; width: number; x: number; y: number },
  b: { height: number; width: number; x: number; y: number },
) =>
  a.x < b.x + b.width &&
  a.x + a.width > b.x &&
  a.y < b.y + b.height &&
  a.y + a.height > b.y;

const estimateAgentActionSize = (action: CanvasAgentAction) => {
  switch (action.type) {
    case 'create_text':
      return action.variant === 'h1'
        ? { height: 120, width: 560 }
        : { height: 180, width: 420 };
    case 'create_board':
      return { height: 260, width: 360 };
    case 'create_ai_result':
      return { height: 220, width: 340 };
    case 'create_note':
    case 'create_task':
      return { height: 220, width: 320 };
    default:
      return { height: 220, width: 320 };
  }
};

const inferPlaybackSectionFromText = (
  value: string,
  fallback: CanvasPlaybackSection,
): CanvasPlaybackSection => {
  const normalized = value.toLowerCase();

  if (/\b(feature|features|core function|core functions)\b/.test(normalized)) {
    return 'features';
  }

  if (/\b(roadmap|phase|phases|mvp|launch)\b/.test(normalized)) {
    return 'roadmap';
  }

  if (/\b(risk|risks)\b/.test(normalized)) {
    return 'risks';
  }

  if (/\b(question|questions|open question|open questions)\b/.test(normalized)) {
    return 'questions';
  }

  if (/\b(overview|summary|description|product)\b/.test(normalized)) {
    return 'overview';
  }

  return fallback;
};

const actionToPlaybackStep = (action: CanvasAgentAction): CanvasPlaybackStep | null => {
  switch (action.type) {
    case 'create_note': {
      const content = action.content ?? '';
      const title = action.title.trim();
      return {
        content,
        folderId: action.folderId,
        section: inferPlaybackSectionFromText(`${title} ${content}`, 'notes'),
        title,
        type: 'note',
      };
    }
    case 'create_task': {
      const content = action.description ?? '';
      return {
        content,
        folderId: action.folderId,
        priority: action.priority,
        section: 'tasks',
        status: 'open',
        title: action.title.trim(),
        type: 'task',
      };
    }
    case 'create_text':
      return {
        content: action.content ?? '',
        section:
          action.variant === 'h1'
            ? 'header'
            : inferPlaybackSectionFromText(`${action.title} ${action.content ?? ''}`, 'custom'),
        title: action.title.trim(),
        type: action.variant === 'h1' ? 'heading' : 'text',
      };
    case 'create_board':
    case 'create_ai_result':
      return {
        content: action.content ?? '',
        section: 'custom',
        title: action.title.trim(),
        type: 'text',
      };
    default:
      return null;
  }
};

const estimatePlaybackStepSize = (
  step: CanvasPlaybackStep,
  overrides?: { content?: string; title?: string },
) => {
  const title = (overrides?.title ?? step.title).trim();
  const content = (overrides?.content ?? step.content ?? '').trim();
  const contentLines = Math.max(1, content.split('\n').length);
  const contentDensity = Math.ceil(Math.max(content.length - 120, 0) / 64);

  if (step.type === 'heading') {
    return {
      height: Math.max(128, 120 + Math.ceil(content.length / 80) * 18),
      width: Math.max(520, Math.min(760, 500 + title.length * 4)),
    };
  }

  if (step.type === 'text') {
    return {
      height: Math.max(180, 150 + contentLines * 18 + contentDensity * 10),
      width: 440,
    };
  }

  return {
    height: Math.max(220, 168 + contentLines * 18 + contentDensity * 12),
    width: 320,
  };
};

const playbackStepKind = (step: CanvasPlaybackStep): CanvasNodeSnapshot['kind'] => {
  switch (step.type) {
    case 'note':
      return 'note';
    case 'task':
      return 'task';
    case 'heading':
    case 'text':
      return 'text';
  }
};

const createDraftNodeFromPlaybackStep = (
  step: CanvasPlaybackStep,
  position: { x: number; y: number },
  overrides?: { content?: string; title?: string },
): CanvasNodeSnapshot => {
  const title = overrides?.title ?? step.title;
  const content = overrides?.content ?? step.content ?? '';
  const size = estimatePlaybackStepSize(step, { content, title });

  return {
    content,
    entityId: '__ai-draft__',
    height: size.height,
    id: '__ai-draft__',
    kind: playbackStepKind(step),
    priority: step.type === 'task' ? step.priority : undefined,
    status: step.type === 'task' ? step.status ?? 'open' : undefined,
    title,
    variant: step.type === 'heading' ? 'h1' : step.type === 'text' ? 'body' : undefined,
    width: size.width,
    x: position.x,
    y: position.y,
  };
};

const isAutoConnectPlaybackSection = (section: CanvasPlaybackSection) =>
  section === 'roadmap' || section === 'tasks';

const DEFAULT_ALLOWED_NODE_TYPES: CanvasAllowedNodeType[] = ['heading', 'note', 'task', 'text'];

const isPlaybackStepAllowed = (
  step: CanvasPlaybackStep,
  allowedNodeTypes: CanvasAllowedNodeType[],
) => allowedNodeTypes.includes(step.type);

const isCanvasActionAllowed = (
  action: CanvasAgentAction,
  allowedNodeTypes: CanvasAllowedNodeType[],
) => {
  switch (action.type) {
    case 'create_note':
      return allowedNodeTypes.includes('note');
    case 'create_task':
      return allowedNodeTypes.includes('task');
    case 'create_text':
      return allowedNodeTypes.includes(action.variant === 'h1' ? 'heading' : 'text');
    case 'create_ai_result':
    case 'create_board':
      return allowedNodeTypes.includes('text');
    default:
      return true;
  }
};

const focusScaleForBounds = (width: number, height: number) => {
  if (typeof window === 'undefined') {
    return 1;
  }

  const availableWidth = Math.max(window.innerWidth - 360, 560);
  const availableHeight = Math.max(window.innerHeight - 280, 420);
  return clampScale(Math.min(1.08, availableWidth / width, availableHeight / height));
};

const focusScaleForSize = (width: number, height: number) =>
  focusScaleForBounds(Math.max(width + 220, 420), Math.max(height + 180, 320));

const getViewportCenterSpawn = (viewport: CanvasViewport, index: number) => {
  const windowWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const windowHeight = typeof window === 'undefined' ? 900 : window.innerHeight;
  const offset = (index % 6) * 26;

  return {
    x: (windowWidth * 0.5 - viewport.x) / viewport.scale - 150 + offset,
    y: (windowHeight * 0.44 - viewport.y) / viewport.scale - 110 + offset,
  };
};

const workspaceStorageKey = (userId: string) => `infinitynotes:active-canvas-workspace:${userId}`;
const legacyWorkspaceStorageKey = (userId: string) => `studyflow:active-canvas-workspace:${userId}`;

export const CanvasWorkspace = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { text, formatCanvasKindLower, untitledCanvasNode } = useI18n();
  const workspaceQuery = useWorkspaceQuery();
  const workspacesQuery = useWorkspacesQuery();
  const workspaceMutations = useWorkspaceMutations();
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const workspaceList = workspacesQuery.data ?? (workspaceQuery.data ? [workspaceQuery.data] : []);
  const workspaceId = activeWorkspaceId ?? workspaceQuery.data?.id;
  const activeWorkspace =
    workspaceList.find((workspace) => workspace.id === workspaceId) ?? workspaceQuery.data ?? null;

  const canvasItemsQuery = useCanvasItemsQuery(workspaceId);
  const canvasConnectionsQuery = useCanvasConnectionsQuery(workspaceId);
  const foldersQuery = useFoldersQuery(workspaceId);
  const notesQuery = useNotesQuery(workspaceId);
  const tasksQuery = useTasksQuery(workspaceId);
  const chatThreadsQuery = useChatThreadsQuery(workspaceId);

  const canvasItemMutations = useCanvasItemMutations();
  const canvasConnectionMutations = useCanvasConnectionMutations();
  const folderMutations = useFolderMutations();
  const noteMutations = useNoteMutations();
  const projectAssistantMutations = useProjectAssistantMutations();
  const promptMutations = usePromptMutations();
  const taskMutations = useTaskMutations();

  const [animateViewport, setAnimateViewport] = useState(false);
  const [connectionDraftStartId, setConnectionDraftStartId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [assistantExpanded, setAssistantExpanded] = useState(false);
  const [assistantDockCollapsed, setAssistantDockCollapsed] = useState(false);
  const [assistantCooldownUntil, setAssistantCooldownUntil] = useState<number | null>(null);
  const [assistantAutoConnect, setAssistantAutoConnect] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return true;
    }

    const saved = window.localStorage.getItem(AUTO_CONNECT_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_AUTO_CONNECT_STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  });
  const [allowedNodeTypes, setAllowedNodeTypes] = useState<CanvasAllowedNodeType[]>(() => {
    if (typeof window === 'undefined') {
      return DEFAULT_ALLOWED_NODE_TYPES;
    }

    const saved = window.localStorage.getItem(ALLOWED_NODE_TYPES_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_ALLOWED_NODE_TYPES_STORAGE_KEY);
    if (!saved) {
      return DEFAULT_ALLOWED_NODE_TYPES;
    }

    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        return DEFAULT_ALLOWED_NODE_TYPES;
      }

      const normalized = parsed.filter((entry): entry is CanvasAllowedNodeType =>
        DEFAULT_ALLOWED_NODE_TYPES.includes(entry),
      );

      return normalized.length ? normalized : DEFAULT_ALLOWED_NODE_TYPES;
    } catch {
      return DEFAULT_ALLOWED_NODE_TYPES;
    }
  });
  const [aiTouchedNodeIds, setAiTouchedNodeIds] = useState<string[]>([]);
  const [aiDraftNode, setAiDraftNode] = useState<CanvasNodeSnapshot | null>(null);
  const [isAiPlaybackActive, setIsAiPlaybackActive] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [positionDrafts, setPositionDrafts] = useState<Record<string, { x: number; y: number }>>({});
  const [prompt, setPrompt] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [workspaceDeleteTarget, setWorkspaceDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [workspaceRenameTarget, setWorkspaceRenameTarget] = useState<{ draft: string; id: string; title: string } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [viewport, setViewport] = useState<CanvasViewport>(INITIAL_VIEWPORT);

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const clipboardSnapshotRef = useRef<CanvasNodeHistorySnapshot | null>(null);
  const workspaceRenameInputRef = useRef<HTMLInputElement | null>(null);
  const historyStackRef = useRef<CanvasHistoryEntry[]>([]);
  const redoStackRef = useRef<CanvasHistoryEntry[]>([]);
  const historyBusyRef = useRef(false);
  const historyReplayRef = useRef(false);
  const historyIdByCanvasIdRef = useRef<Record<string, string>>({});
  const canvasIdByHistoryIdRef = useRef<Record<string, string | null>>({});
  const manualCanvasMutationRef = useRef(0);
  const viewportAnimationTimeoutRef = useRef<number | null>(null);
  const aiHighlightTimeoutRef = useRef<number | null>(null);
  const aiPlaybackRunIdRef = useRef(0);
  const syncInFlightRef = useRef(false);

  const chatThreads = chatThreadsQuery.data ?? [];
  const chatMessagesQuery = useChatMessagesQuery(activeThreadId ?? undefined);
  const chatMessages = chatMessagesQuery.data ?? [];
  const chatPinsQuery = useChatContextPinsQuery(activeThreadId ?? undefined);
  const chatPins = chatPinsQuery.data ?? [];
  const projectOverviewQuery = useProjectOverviewQuery(workspaceId);
  const appConfigQuery = useAppConfigQuery();
  const assistantRuntime = getCanvasAssistantRuntime(appConfigQuery.data);
  const requestedWorkspaceId = searchParams.get('project');
  const [cooldownNow, setCooldownNow] = useState(() => Date.now());
  const cooldownRemainingMs = assistantCooldownUntil
    ? Math.max(assistantCooldownUntil - cooldownNow, 0)
    : 0;
  const cooldownRemainingSeconds = Math.ceil(cooldownRemainingMs / 1000);
  const isAssistantCoolingDown = cooldownRemainingMs > 0;

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(AUTO_CONNECT_STORAGE_KEY, assistantAutoConnect ? 'true' : 'false');
  }, [assistantAutoConnect]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(ALLOWED_NODE_TYPES_STORAGE_KEY, JSON.stringify(allowedNodeTypes));
  }, [allowedNodeTypes]);

  useEffect(() => {
    return () => {
      if (aiHighlightTimeoutRef.current) {
        window.clearTimeout(aiHighlightTimeoutRef.current);
      }
    };
  }, []);
  useEffect(() => {
    if (!workspaceRenameTarget) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      workspaceRenameInputRef.current?.focus();
      workspaceRenameInputRef.current?.select();
    }, 20);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [workspaceRenameTarget]);


  useEffect(() => {
    if (!assistantCooldownUntil) {
      return;
    }

    setCooldownNow(Date.now());

    if (assistantCooldownUntil <= Date.now()) {
      setAssistantCooldownUntil(null);
      return;
    }

    const intervalId = window.setInterval(() => {
      setCooldownNow(Date.now());
    }, 250);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [assistantCooldownUntil]);

  useEffect(() => {
    if (assistantCooldownUntil && cooldownNow >= assistantCooldownUntil) {
      setAssistantCooldownUntil(null);
    }
  }, [assistantCooldownUntil, cooldownNow]);

  useEffect(() => {
    if (
      requestedWorkspaceId &&
      workspaceList.some((workspace) => workspace.id === requestedWorkspaceId) &&
      (!activeWorkspaceId || !workspaceList.some((workspace) => workspace.id === activeWorkspaceId)) &&
      activeWorkspaceId !== requestedWorkspaceId
    ) {
      setActiveWorkspaceId(requestedWorkspaceId);
    }
  }, [activeWorkspaceId, requestedWorkspaceId, workspaceList]);

  useEffect(() => {
    if (!user) {
      return;
    }

    if (activeWorkspaceId && workspaceList.some((workspace) => workspace.id === activeWorkspaceId)) {
      return;
    }

    const storedWorkspaceId = window.localStorage.getItem(workspaceStorageKey(user.id)) ?? window.localStorage.getItem(legacyWorkspaceStorageKey(user.id));
    if (storedWorkspaceId && workspaceList.some((workspace) => workspace.id === storedWorkspaceId)) {
      setActiveWorkspaceId(storedWorkspaceId);
      return;
    }

    if (workspaceQuery.data?.id) {
      setActiveWorkspaceId(workspaceQuery.data.id);
      return;
    }

    if (workspaceList[0]?.id) {
      setActiveWorkspaceId(workspaceList[0].id);
    }
  }, [activeWorkspaceId, user, workspaceList, workspaceQuery.data]);

  useEffect(() => {
    if (!user || !activeWorkspaceId) {
      return;
    }

    window.localStorage.setItem(workspaceStorageKey(user.id), activeWorkspaceId);
  }, [activeWorkspaceId, user]);

  useEffect(() => {
    if (!activeWorkspaceId) {
      return;
    }

    if (requestedWorkspaceId === activeWorkspaceId) {
      return;
    }

    const nextSearchParams = new URLSearchParams(searchParams.toString());
    nextSearchParams.set('project', activeWorkspaceId);
    setSearchParams(nextSearchParams, { replace: true });
  }, [activeWorkspaceId, requestedWorkspaceId, searchParams, setSearchParams]);

  const handleSelectWorkspaceTab = (nextWorkspaceId: string) => {
    setActiveWorkspaceId(nextWorkspaceId);

    const nextSearchParams = new URLSearchParams(searchParams.toString());
    nextSearchParams.set('project', nextWorkspaceId);
    setSearchParams(nextSearchParams, { replace: true });
  };

  useEffect(() => {
    setAnimateViewport(false);
    setConnectionDraftStartId(null);
    setContextMenu(null);
    setEditingNodeId(null);
    setActiveThreadId(null);
    setAssistantCooldownUntil(null);
    setAssistantExpanded(false);
    setAssistantDockCollapsed(false);
    setAiDraftNode(null);
    setIsAiPlaybackActive(false);
    setPositionDrafts({});
    setPrompt('');
    setSearchQuery('');
    setSelectedCollectionId(null);
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    setViewport(INITIAL_VIEWPORT);
    clipboardSnapshotRef.current = null;
    historyStackRef.current = [];
    redoStackRef.current = [];
    historyIdByCanvasIdRef.current = {};
    canvasIdByHistoryIdRef.current = {};
    aiPlaybackRunIdRef.current += 1;
  }, [workspaceId]);

  useEffect(() => {
    if (!chatThreads.length) {
      setActiveThreadId(null);
      return;
    }

    if (activeThreadId && chatThreads.some((thread) => thread.id === activeThreadId)) {
      return;
    }

    setActiveThreadId(chatThreads[0]?.id ?? null);
  }, [activeThreadId, chatThreads]);

  const canvasItems = canvasItemsQuery.data ?? [];
  const folders = foldersQuery.data ?? [];
  const notes = notesQuery.data ?? [];
  const tasks = tasksQuery.data ?? [];
  const connections = canvasConnectionsQuery.data ?? [];

  const runWithManualCanvasMutation = async <T,>(action: () => Promise<T>) => {
    manualCanvasMutationRef.current += 1;

    try {
      return await action();
    } finally {
      manualCanvasMutationRef.current = Math.max(0, manualCanvasMutationRef.current - 1);
    }
  };

  const notesById = useMemo(() => new Map(notes.map((note) => [note.id, note])), [notes]);
  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const foldersById = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders]);

  const defaultFolderId = useMemo(() => {
    if (selectedCollectionId && folders.some((folder) => folder.id === selectedCollectionId)) {
      return selectedCollectionId;
    }

    return folders[0]?.id ?? null;
  }, [folders, selectedCollectionId]);

  const noteCanvasItemByNoteId = useMemo(() => {
    const map = new Map<string, CanvasItem>();

    canvasItems.forEach((item) => {
      if (item.type !== 'note') {
        return;
      }

      const noteId = readMetaString(item.meta, 'note_id');
      if (noteId) {
        map.set(noteId, item);
      }
    });

    return map;
  }, [canvasItems]);

  const taskCanvasItemByTaskId = useMemo(() => {
    const map = new Map<string, CanvasItem>();

    canvasItems.forEach((item) => {
      if (item.type !== 'task') {
        return;
      }

      const taskId = readMetaString(item.meta, 'task_id');
      if (taskId) {
        map.set(taskId, item);
      }
    });

    return map;
  }, [canvasItems]);

  const collectionNodeIds = useMemo(() => {
    const map = new Map<string, string[]>();

    notes.forEach((note) => {
      const canvasItem = noteCanvasItemByNoteId.get(note.id);
      if (!canvasItem) {
        return;
      }

      const current = map.get(note.folder_id) ?? [];
      current.push(canvasItem.id);
      map.set(note.folder_id, current);
    });

    tasks.forEach((task) => {
      const canvasItem = taskCanvasItemByTaskId.get(task.id);
      if (!canvasItem) {
        return;
      }

      const current = map.get(task.folder_id) ?? [];
      current.push(canvasItem.id);
      map.set(task.folder_id, current);
    });

    return map;
  }, [noteCanvasItemByNoteId, notes, taskCanvasItemByTaskId, tasks]);

  const collections = useMemo(
    () =>
      folders.map((folder) => ({
        ...folder,
        noteCount: notes.filter((note) => note.folder_id === folder.id).length,
        taskCount: tasks.filter((task) => task.folder_id === folder.id).length,
      })),
    [folders, notes, tasks],
  );

  const nodes = useMemo<CanvasNodeSnapshot[]>(() => {
    const nextNodes: CanvasNodeSnapshot[] = [];

    canvasItems.forEach((item) => {
      const draftPosition = positionDrafts[item.id];
      const x = draftPosition?.x ?? item.position_x;
      const y = draftPosition?.y ?? item.position_y;

      if (item.type === 'folder') {
        return;
      }

      if (item.type === 'note') {
        const noteId = readMetaString(item.meta, 'note_id') ?? item.id;
        const note = notesById.get(noteId);
        const folderId = note?.folder_id ?? readMetaString(item.meta, 'folder_id') ?? undefined;
        const folder = folderId ? foldersById.get(folderId) : undefined;

        nextNodes.push({
          content: note?.content ?? item.content,
          entityId: noteId,
          folderColor: folder?.color,
          folderId,
          height: item.height,
          id: item.id,
          kind: 'note',
          title: note?.title ?? item.title,
          width: item.width,
          x,
          y,
        });
        return;
      }

      if (item.type === 'task') {
        const taskId = readMetaString(item.meta, 'task_id') ?? item.id;
        const task = tasksById.get(taskId);
        const folderId = task?.folder_id ?? readMetaString(item.meta, 'folder_id') ?? undefined;
        const folder = folderId ? foldersById.get(folderId) : undefined;

        nextNodes.push({
          content: task?.description ?? item.content,
          entityId: taskId,
          folderColor: folder?.color,
          folderId,
          height: item.height,
          id: item.id,
          kind: 'task',
          priority: task?.priority,
          status: task?.status,
          title: task?.title ?? item.title,
          width: item.width,
          x,
          y,
        });
        return;
      }

      if (item.type === 'text') {
        nextNodes.push({
          content: item.content,
          entityId: item.id,
          height: item.height,
          id: item.id,
          kind: 'text',
          title: item.title,
          variant: readMetaVariant(item.meta),
          width: item.width,
          x,
          y,
        });
        return;
      }

      nextNodes.push({
        content: item.content,
        entityId: item.id,
        height: item.height,
        id: item.id,
        kind: item.type,
        title: item.title,
        width: item.width,
        x,
        y,
      });
    });

    return nextNodes;
  }, [canvasItems, foldersById, notesById, positionDrafts, tasksById]);

  const nodesById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  const workspaceIdRef = useRef(workspaceId);
  const canvasItemsRef = useRef(canvasItems);
  const foldersRef = useRef(folders);
  const notesByIdRef = useRef(notesById);
  const tasksByIdRef = useRef(tasksById);
  const connectionsRef = useRef(connections);
  const defaultFolderIdRef = useRef(defaultFolderId);
  const nodesByIdRef = useRef(nodesById);
  const positionDraftsRef = useRef(positionDrafts);

  workspaceIdRef.current = workspaceId;
  canvasItemsRef.current = canvasItems;
  foldersRef.current = folders;
  notesByIdRef.current = notesById;
  tasksByIdRef.current = tasksById;
  connectionsRef.current = connections;
  defaultFolderIdRef.current = defaultFolderId;
  nodesByIdRef.current = nodesById;
  positionDraftsRef.current = positionDrafts;

  const mentionableNodes = useMemo<CanvasMentionableNode[]>(
    () =>
      nodes.map((node) => ({
        id: node.id,
        kind: node.kind,
        title: node.title.trim() || untitledCanvasNode(node.kind),
      })),
    [nodes, untitledCanvasNode],
  );
  const noteNodes = useMemo(() => nodes.filter((node) => node.kind === 'note'), [nodes]);
  const taskNodes = useMemo(() => nodes.filter((node) => node.kind === 'task'), [nodes]);
  const textNodes = useMemo(() => nodes.filter((node) => node.kind === 'text'), [nodes]);

  const ensureHistoryId = (canvasId: string) => {
    const existing = historyIdByCanvasIdRef.current[canvasId];
    if (existing) {
      canvasIdByHistoryIdRef.current[existing] = canvasId;
      return existing;
    }

    historyIdByCanvasIdRef.current[canvasId] = canvasId;
    canvasIdByHistoryIdRef.current[canvasId] = canvasId;
    return canvasId;
  };

  const setHistoryCanvasId = (historyId: string, canvasId: string | null) => {
    canvasIdByHistoryIdRef.current[historyId] = canvasId;
    if (canvasId) {
      historyIdByCanvasIdRef.current[canvasId] = historyId;
    }
  };

  const getCanvasIdForHistory = (historyId: string) => canvasIdByHistoryIdRef.current[historyId] ?? null;

  const buildNodeHistorySnapshot = (canvasId: string): CanvasNodeHistorySnapshot | null => {
    const currentNodesById = nodesByIdRef.current;
    const currentCanvasItems = canvasItemsRef.current;
    const currentNotesById = notesByIdRef.current;
    const currentTasksById = tasksByIdRef.current;
    const currentDefaultFolderId = defaultFolderIdRef.current;

    const node = currentNodesById.get(canvasId);
    const canvasItem = currentCanvasItems.find((item) => item.id === canvasId);
    if (!node || !canvasItem) {
      return null;
    }

    const historyId = ensureHistoryId(canvasId);

    if (node.kind === 'note') {
      const note = currentNotesById.get(node.entityId);
      return {
        content: node.content,
        height: node.height ?? canvasItem.height,
        historyId,
        kind: node.kind,
        meta: cloneCanvasMeta(canvasItem.meta),
        noteData: {
          folder_id: note?.folder_id ?? readMetaString(canvasItem.meta, 'folder_id') ?? currentDefaultFolderId ?? '',
          is_pinned: note?.is_pinned ?? false,
          tags: [...(note?.tags ?? [])],
        },
        title: node.title,
        width: node.width ?? canvasItem.width,
        x: node.x,
        y: node.y,
      };
    }

    if (node.kind === 'task') {
      const task = currentTasksById.get(node.entityId);
      return {
        content: node.content,
        height: node.height ?? canvasItem.height,
        historyId,
        kind: node.kind,
        meta: cloneCanvasMeta(canvasItem.meta),
        priority: node.priority ?? task?.priority ?? 'medium',
        status: node.status ?? task?.status ?? 'open',
        taskData: {
          description: node.content,
          due_date: task?.due_date ?? null,
          folder_id: task?.folder_id ?? readMetaString(canvasItem.meta, 'folder_id') ?? currentDefaultFolderId ?? '',
          priority: node.priority ?? task?.priority ?? 'medium',
          status: node.status ?? task?.status ?? 'open',
        },
        title: node.title,
        width: node.width ?? canvasItem.width,
        x: node.x,
        y: node.y,
      };
    }

    return {
      content: node.content,
      height: node.height ?? canvasItem.height,
      historyId,
      kind: node.kind,
      meta: cloneCanvasMeta(canvasItem.meta),
      title: node.title,
      variant: node.variant,
      width: node.width ?? canvasItem.width,
      x: node.x,
      y: node.y,
    };
  };

  const buildConnectionHistorySnapshot = (connectionId: string): CanvasConnectionHistorySnapshot | null => {
    const connection = connectionsRef.current.find((entry) => entry.id === connectionId);
    if (!connection) {
      return null;
    }

    return {
      connectionId: connection.id,
      label: connection.label,
      sourceHistoryId: ensureHistoryId(connection.source_item_id),
      targetHistoryId: ensureHistoryId(connection.target_item_id),
    };
  };

  const buildConnectionHistorySnapshotsForNodeIds = (nodeIds: string[]) => {
    const nodeIdSet = new Set(nodeIds.filter((nodeId) => isUuid(nodeId)));
    const snapshots: CanvasConnectionHistorySnapshot[] = [];

    connectionsRef.current.forEach((connection) => {
      if (!nodeIdSet.has(connection.source_item_id) && !nodeIdSet.has(connection.target_item_id)) {
        return;
      }

      const snapshot = buildConnectionHistorySnapshot(connection.id);
      if (snapshot) {
        snapshots.push(snapshot);
      }
    });

    return snapshots;
  };

  const createConnectionFromHistorySnapshot = async (
    snapshot: CanvasConnectionHistorySnapshot,
    options?: { silent?: boolean },
  ) => {
    const currentWorkspaceId = workspaceIdRef.current;
    if (!currentWorkspaceId) {
      return null;
    }

    const sourceId = getCanvasIdForHistory(snapshot.sourceHistoryId);
    const targetId = getCanvasIdForHistory(snapshot.targetHistoryId);
    if (!sourceId || !targetId) {
      return null;
    }

    try {
      const created = await canvasConnectionMutations.createConnection.mutateAsync({
        label: snapshot.label,
        source_item_id: sourceId,
        target_item_id: targetId,
        workspace_id: currentWorkspaceId,
      });
      return created.id;
    } catch (error) {
      if (isDuplicateConnectionError(error)) {
        return (
          connectionsRef.current.find(
            (connection) =>
              connection.source_item_id === sourceId &&
              connection.target_item_id === targetId &&
              connection.label === snapshot.label,
          )?.id ?? null
        );
      }

      if (!options?.silent) {
        const message = error instanceof Error ? error.message : text.canvas.workspace.connectionCreateFailed;
        toast.error(message);
      }
      return null;
    }
  };

  const restoreConnectionHistorySnapshots = async (
    snapshots: CanvasConnectionHistorySnapshot[],
    options?: { silent?: boolean },
  ) => {
    for (const snapshot of snapshots) {
      await createConnectionFromHistorySnapshot(snapshot, options);
    }
  };

  const pushHistoryEntry = (entry: CanvasHistoryEntry) => {
    if (historyReplayRef.current) {
      return;
    }

    historyStackRef.current.push(entry);
    redoStackRef.current = [];
  };

  useEffect(() => {
    nodes.forEach((node) => {
      ensureHistoryId(node.id);
    });
  }, [nodes]);

  const searchResults = useMemo<SearchResult[]>(() => {
    const query = deferredSearchQuery.trim().toLowerCase();
    if (!query) {
      return [];
    }

    const collectionMatches = collections
      .filter((collection) => {
        const haystack = `${collection.title} ${collection.noteCount} ${collection.taskCount}`.toLowerCase();
        return haystack.includes(query);
      })
      .map((collection) => ({
        id: collection.id,
        subtitle: text.canvas.workspace.searchCollectionSubtitle(collection.noteCount, collection.taskCount),
        title: collection.title,
        type: 'collection' as const,
      }));

    const itemMatches = nodes
      .filter((node) => {
        const haystack = `${node.title} ${node.content} ${node.kind}`.toLowerCase();
        return haystack.includes(query);
      })
      .map((node) => ({
        id: node.id,
        subtitle: node.content
          ? text.canvas.workspace.searchItemSubtitle(formatCanvasKindLower(node.kind), previewText(node.content))
          : formatCanvasKindLower(node.kind),
        title: node.title || untitledCanvasNode(node.kind),
        type: 'item' as const,
      }));

    return [...collectionMatches, ...itemMatches].slice(0, 10);
  }, [collections, deferredSearchQuery, formatCanvasKindLower, nodes, text.canvas.workspace, untitledCanvasNode]);

  const findCanvasItemByEntity = async (
    kind: 'note' | 'task',
    entityId: string,
    refresh = false,
  ) => {
    const metaKey = kind === 'note' ? 'note_id' : 'task_id';
    const sourceItems = refresh ? (await canvasItemsQuery.refetch()).data ?? [] : canvasItems;

    return sourceItems.find(
      (item) => item.type === kind && readMetaString(item.meta, metaKey) === entityId,
    );
  };

  const createOrReuseCanvasBinding = async ({
    content,
    entityId,
    height,
    kind,
    meta,
    position,
    title,
    width,
  }: {
    content: string;
    entityId: string;
    height: number;
    kind: 'note' | 'task';
    meta: CanvasItem['meta'];
    position: { x: number; y: number };
    title: string;
    width: number;
  }) => {
    const currentWorkspaceId = workspaceIdRef.current;
    if (!currentWorkspaceId) {
      throw new Error(text.canvas.workspace.workspaceNotReady);
    }

    try {
      return await canvasItemMutations.createItem.mutateAsync({
        content,
        height,
        meta,
        position_x: position.x,
        position_y: position.y,
        title,
        type: kind,
        width,
        workspace_id: currentWorkspaceId,
      });
    } catch (error) {
      if (!isDuplicateCanvasBindingError(error)) {
        throw error;
      }

      const existing = await findCanvasItemByEntity(kind, entityId, true);
      if (!existing) {
        throw error;
      }

      return existing;
    }
  };

  useEffect(() => {
    return () => {
      if (viewportAnimationTimeoutRef.current) {
        window.clearTimeout(viewportAnimationTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setPositionDrafts((current) => {
      const next = { ...current };
      const validIds = new Set(canvasItems.map((item) => item.id));
      let changed = false;

      Object.keys(next).forEach((id) => {
        if (!validIds.has(id)) {
          delete next[id];
          changed = true;
        }
      });

      return changed ? next : current;
    });
  }, [canvasItems]);

  useEffect(() => {
    if (!workspaceId || !folders.length || syncInFlightRef.current || manualCanvasMutationRef.current > 0) {
      return;
    }

    const missingNotes = notes.filter((note) => !noteCanvasItemByNoteId.has(note.id));
    const missingTasks = tasks.filter((task) => !taskCanvasItemByTaskId.has(task.id));

    if (!missingNotes.length && !missingTasks.length) {
      return;
    }

    syncInFlightRef.current = true;
    void (async () => {
      try {
        for (const [index, note] of missingNotes.entries()) {
          const spawn = getViewportCenterSpawn(INITIAL_VIEWPORT, canvasItems.length + index);
          await createOrReuseCanvasBinding({
            content: note.content,
            entityId: note.id,
            height: 220,
            kind: 'note',
            meta: {
              folder_id: note.folder_id,
              note_id: note.id,
            },
            position: spawn,
            title: note.title,
            width: 320,
          });
        }

        for (const [index, task] of missingTasks.entries()) {
          const spawn = getViewportCenterSpawn(INITIAL_VIEWPORT, canvasItems.length + missingNotes.length + index);
          await createOrReuseCanvasBinding({
            content: task.description ?? '',
            entityId: task.id,
            height: 220,
            kind: 'task',
            meta: {
              folder_id: task.folder_id,
              task_id: task.id,
            },
            position: spawn,
            title: task.title,
            width: 320,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Canvas items could not be synchronized.';
        toast.error(message);
      } finally {
        syncInFlightRef.current = false;
      }
    })();
  }, [
    canvasItems.length,
    createOrReuseCanvasBinding,
    folders.length,
    noteCanvasItemByNoteId,
    notes,
    taskCanvasItemByTaskId,
    tasks,
    workspaceId,
  ]);

  const animateViewportTo = (nextViewport: CanvasViewport) => {
    if (viewportAnimationTimeoutRef.current) {
      window.clearTimeout(viewportAnimationTimeoutRef.current);
    }

    setAnimateViewport(true);
    setViewport(nextViewport);
    viewportAnimationTimeoutRef.current = window.setTimeout(() => {
      setAnimateViewport(false);
    }, VIEWPORT_TRANSITION_MS);
  };

  const getSpawnPosition = (index = 0, explicit?: { x: number; y: number }) => {
    if (explicit) {
      return explicit;
    }

    if (contextMenu?.kind === 'canvas') {
      return {
        x: contextMenu.canvasX + index * 26,
        y: contextMenu.canvasY + index * 26,
      };
    }

    return getViewportCenterSpawn(viewport, nodes.length + index);
  };

  const planAgentActionPositions = (actions: CanvasAgentAction[]) => {
    const plannedPositions = new Map<number, { x: number; y: number }>();
    const autoLayoutIndexes = actions.flatMap((action, index) => {
      if (!isAutoLayoutCanvasAction(action)) {
        return [];
      }

      return [index];
    });

    if (!autoLayoutIndexes.length) {
      return plannedPositions;
    }

    const windowWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
    const windowHeight = typeof window === 'undefined' ? 900 : window.innerHeight;
    const centerX = (windowWidth * 0.5 - viewport.x) / viewport.scale;
    const startY = (windowHeight * 0.2 - viewport.y) / viewport.scale;
    const horizontalGap = 40;
    const verticalGap = 38;
    const collisionGap = 28;
    const maxRowWidth = Math.max(760, Math.min(1240, (windowWidth - 300) / viewport.scale));
    const existingRects = nodes.map((node) => ({
      height: node.height ?? 220,
      width: node.width ?? 320,
      x: node.x,
      y: node.y,
    }));

    const rows: Array<Array<{ actionIndex: number; height: number; width: number }>> = [];
    let currentRow: Array<{ actionIndex: number; height: number; width: number }> = [];
    let currentRowWidth = 0;

    autoLayoutIndexes.forEach((actionIndex) => {
      const size = estimateAgentActionSize(actions[actionIndex]);
      const itemWidth = size.width;
      const nextWidth = currentRow.length ? currentRowWidth + horizontalGap + itemWidth : itemWidth;

      if (currentRow.length && nextWidth > maxRowWidth) {
        rows.push(currentRow);
        currentRow = [{ actionIndex, ...size }];
        currentRowWidth = itemWidth;
        return;
      }

      currentRow.push({ actionIndex, ...size });
      currentRowWidth = nextWidth;
    });

    if (currentRow.length) {
      rows.push(currentRow);
    }

    const plannedRects: Array<{ height: number; width: number; x: number; y: number }> = [];
    let rowY = startY;

    rows.forEach((row) => {
      const rowWidth =
        row.reduce((total, item) => total + item.width, 0) + horizontalGap * Math.max(0, row.length - 1);
      const rowHeight = row.reduce((max, item) => Math.max(max, item.height), 0);
      let cursorX = centerX - rowWidth / 2;

      row.forEach((item) => {
        const rect = {
          height: item.height,
          width: item.width,
          x: cursorX,
          y: rowY,
        };

        while ([...existingRects, ...plannedRects].some((entry) => rectanglesOverlap(rect, entry))) {
          rect.y += rowHeight + collisionGap;
        }

        plannedRects.push({ ...rect });
        plannedPositions.set(item.actionIndex, {
          x: rect.x,
          y: rect.y,
        });

        cursorX += item.width + horizontalGap;
      });

      const lowestRowBottom = row.reduce((maxBottom, item) => {
        const planned = plannedPositions.get(item.actionIndex);
        if (!planned) {
          return maxBottom;
        }

        return Math.max(maxBottom, planned.y + item.height);
      }, rowY);

      rowY = lowestRowBottom + verticalGap;
    });

    return plannedPositions;
  };

  const planPlaybackStepPositions = (steps: CanvasPlaybackStep[]) => {
    const plannedPositions = new Map<number, { x: number; y: number }>();
    if (!steps.length) {
      return plannedPositions;
    }

    const windowWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
    const windowHeight = typeof window === 'undefined' ? 900 : window.innerHeight;
    const centerX = (windowWidth * 0.5 - viewport.x) / viewport.scale;
    const topY = (windowHeight * 0.14 - viewport.y) / viewport.scale;
    const existingRects = nodes.map((node) => ({
      height: node.height ?? 220,
      width: node.width ?? 320,
      x: node.x,
      y: node.y,
    }));
    const plannedRects: Array<{ height: number; width: number; x: number; y: number }> = [];
    const sectionCounts = new Map<CanvasPlaybackSection, number>();

    const sectionConfig = (section: CanvasPlaybackSection) => {
      switch (section) {
        case 'header':
          return { columns: 1, offsetX: -280, offsetY: 0, rowHeight: 180, xGap: 0, yGap: 42 };
        case 'overview':
          return { columns: 1, offsetX: -560, offsetY: 230, rowHeight: 270, xGap: 0, yGap: 36 };
        case 'features':
          return { columns: 1, offsetX: -80, offsetY: 230, rowHeight: 270, xGap: 0, yGap: 36 };
        case 'roadmap':
          return { columns: 1, offsetX: 400, offsetY: 230, rowHeight: 270, xGap: 0, yGap: 36 };
        case 'questions':
          return { columns: 1, offsetX: -320, offsetY: 520, rowHeight: 250, xGap: 0, yGap: 36 };
        case 'risks':
          return { columns: 1, offsetX: 160, offsetY: 520, rowHeight: 250, xGap: 0, yGap: 36 };
        case 'notes':
          return { columns: 2, offsetX: -560, offsetY: 820, rowHeight: 282, xGap: 40, yGap: 34 };
        case 'tasks':
          return { columns: 2, offsetX: 80, offsetY: 820, rowHeight: 282, xGap: 36, yGap: 34 };
        default:
          return { columns: 2, offsetX: -240, offsetY: 1120, rowHeight: 250, xGap: 36, yGap: 34 };
      }
    };

    steps.forEach((step, index) => {
      const size = estimatePlaybackStepSize(step);
      const config = sectionConfig(step.section);
      const currentCount = sectionCounts.get(step.section) ?? 0;
      const columnIndex = currentCount % config.columns;
      const rowIndex = Math.floor(currentCount / config.columns);
      const baseRect = {
        height: size.height,
        width: size.width,
        x: centerX + config.offsetX + columnIndex * (size.width + config.xGap),
        y: topY + config.offsetY + rowIndex * config.rowHeight,
      };

      while ([...existingRects, ...plannedRects].some((entry) => rectanglesOverlap(baseRect, entry))) {
        baseRect.y += size.height + config.yGap;
      }

      plannedRects.push({ ...baseRect });
      plannedPositions.set(index, {
        x: baseRect.x,
        y: baseRect.y,
      });
      sectionCounts.set(step.section, currentCount + 1);
    });

    return plannedPositions;
  };

  const focusCanvasDraftPosition = (
    position: { x: number; y: number },
    size: { height: number; width: number },
  ) => {
    if (typeof window === 'undefined') {
      return;
    }

    const targetScale = focusScaleForSize(size.width, size.height);
    const nextViewport = {
      scale: targetScale,
      x: window.innerWidth * 0.5 - (position.x + size.width * 0.5) * targetScale,
      y: window.innerHeight * 0.42 - (position.y + size.height * 0.45) * targetScale,
    };

    if (viewportAnimationTimeoutRef.current) {
      window.clearTimeout(viewportAnimationTimeoutRef.current);
    }

    setAnimateViewport(true);
    setViewport(nextViewport);
    viewportAnimationTimeoutRef.current = window.setTimeout(() => {
      setAnimateViewport(false);
    }, VIEWPORT_TRANSITION_MS);
  };

  const focusNodes = (nodeIds: string[], preferredScale?: number) => {
    const validNodeIds = nodeIds.filter((id) => isUuid(id) && nodesById.has(id));
    const targets = validNodeIds
      .map((id) => nodesById.get(id))
      .filter((node): node is CanvasNodeSnapshot => Boolean(node));

    if (!targets.length) {
      return;
    }

    const bounds = targets.reduce(
      (accumulator, node) => {
        const nodeWidth = node.width ?? 320;
        const nodeHeight = node.height ?? 220;

        return {
          maxX: Math.max(accumulator.maxX, node.x + nodeWidth),
          maxY: Math.max(accumulator.maxY, node.y + nodeHeight),
          minX: Math.min(accumulator.minX, node.x),
          minY: Math.min(accumulator.minY, node.y),
        };
      },
      {
        maxX: Number.NEGATIVE_INFINITY,
        maxY: Number.NEGATIVE_INFINITY,
        minX: Number.POSITIVE_INFINITY,
        minY: Number.POSITIVE_INFINITY,
      },
    );

    const width = Math.max(bounds.maxX - bounds.minX + 220, 360);
    const height = Math.max(bounds.maxY - bounds.minY + 220, 280);
    const scale = preferredScale ? clampScale(preferredScale) : focusScaleForBounds(width, height);
    const windowWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
    const windowHeight = typeof window === 'undefined' ? 900 : window.innerHeight;
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    animateViewportTo({
      scale,
      x: windowWidth / 2 - centerX * scale,
      y: windowHeight / 2 - centerY * scale,
    });
  };

  const focusCollection = (collectionId: string) => {
    const nodeIds = collectionNodeIds.get(collectionId) ?? [];
    const validNodeIds = nodeIds.filter((id) => isUuid(id) && nodesById.has(id));
    setSelectedCollectionId(collectionId);
    setConnectionDraftStartId(null);
    setEditingNodeId(null);

    if (!validNodeIds.length) {
      toast.message('This collection has no canvas blocks yet.');
      return;
    }

    setSelectedNodeId(validNodeIds[0] ?? null);
    focusNodes(validNodeIds);
  };

  const applyHistorySnapshot = async (snapshot: CanvasNodeHistorySnapshot) => {
    const currentNodesById = nodesByIdRef.current;
    const currentFolders = foldersRef.current;

    const canvasId = getCanvasIdForHistory(snapshot.historyId);
    if (!canvasId) {
      return;
    }

    const node = currentNodesById.get(canvasId);
    if (!node) {
      return;
    }

    const nextPosition = {
      x: snapshot.x,
      y: snapshot.y,
    };

    if (node.kind === 'note') {
      const noteData = snapshot.noteData;
      const folderId =
        noteData && currentFolders.some((folder) => folder.id === noteData.folder_id)
          ? noteData.folder_id
          : await ensureFolder();

      await Promise.all([
        noteMutations.updateNote.mutateAsync({
          noteId: node.entityId,
          values: {
            content: snapshot.content,
            folder_id: folderId,
            is_pinned: noteData?.is_pinned ?? false,
            tags: noteData?.tags ?? [],
            title: snapshot.title,
          },
        }),
        canvasItemMutations.updateItem.mutateAsync({
          itemId: canvasId,
          values: {
            content: snapshot.content,
            height: snapshot.height,
            meta: {
              folder_id: folderId,
              note_id: node.entityId,
            },
            position_x: nextPosition.x,
            position_y: nextPosition.y,
            title: snapshot.title,
            width: snapshot.width,
          },
        }),
      ]);
    } else if (node.kind === 'task') {
      const taskData = snapshot.taskData;
      const folderId =
        taskData && currentFolders.some((folder) => folder.id === taskData.folder_id)
          ? taskData.folder_id
          : await ensureFolder();

      await Promise.all([
        taskMutations.updateTask.mutateAsync({
          taskId: node.entityId,
          values: {
            description: snapshot.content,
            due_date: taskData?.due_date ?? null,
            folder_id: folderId,
            priority: taskData?.priority ?? snapshot.priority ?? 'medium',
            status: taskData?.status ?? snapshot.status ?? 'open',
            title: snapshot.title,
          },
        }),
        canvasItemMutations.updateItem.mutateAsync({
          itemId: canvasId,
          values: {
            content: snapshot.content,
            height: snapshot.height,
            meta: {
              folder_id: folderId,
              task_id: node.entityId,
            },
            position_x: nextPosition.x,
            position_y: nextPosition.y,
            title: snapshot.title,
            width: snapshot.width,
          },
        }),
      ]);
    } else {
      await canvasItemMutations.updateItem.mutateAsync({
        itemId: canvasId,
        values: {
          content: snapshot.content,
          height: snapshot.height,
          meta: cloneCanvasMeta(snapshot.meta),
          position_x: nextPosition.x,
          position_y: nextPosition.y,
          title: snapshot.title,
          width: snapshot.width,
        },
      });
    }

    setPositionDrafts((current) => ({
      ...current,
      [canvasId]: nextPosition,
    }));
    setSelectedNodeId(canvasId);
    setEditingNodeId(null);
  };

  const createNodeFromHistorySnapshot = async (
    snapshot: CanvasNodeHistorySnapshot,
    options?: {
      focusScale?: number;
      offset?: { x: number; y: number };
      select?: boolean;
      startEditing?: boolean;
    },
  ): Promise<CanvasNodeHistorySnapshot> => {
    const currentWorkspaceId = workspaceIdRef.current;
    const currentFolders = foldersRef.current;
    const offset = options?.offset ?? { x: 0, y: 0 };
    const spawn = {
      x: snapshot.x + offset.x,
      y: snapshot.y + offset.y,
    };

    if (!currentWorkspaceId) {
      throw new Error(text.canvas.workspace.workspaceNotReady);
    }

    let createdCanvasId: string | null = null;
    let createdSnapshot: CanvasNodeHistorySnapshot | null = null;

    await runWithManualCanvasMutation(async () => {
      if (snapshot.kind === 'note') {
        const noteData = snapshot.noteData;
        const folderId =
          noteData && currentFolders.some((folder) => folder.id === noteData.folder_id)
            ? noteData.folder_id
            : await ensureFolder();

        const note = await noteMutations.createNote.mutateAsync({
          content: snapshot.content,
          folder_id: folderId,
          is_pinned: noteData?.is_pinned ?? false,
          project_id: currentWorkspaceId,
          tags: noteData?.tags ?? [],
          title: snapshot.title,
        });

        const created = await createOrReuseCanvasBinding({
          content: note.content,
          entityId: note.id,
          height: snapshot.height,
          kind: 'note',
          meta: {
            folder_id: note.folder_id,
            note_id: note.id,
          },
          position: spawn,
          title: note.title,
          width: snapshot.width,
        });

        createdCanvasId = created.id;
        createdSnapshot = {
          content: note.content,
          height: created.height,
          historyId: snapshot.historyId,
          kind: 'note',
          meta: cloneCanvasMeta(created.meta),
          noteData: {
            folder_id: note.folder_id,
            is_pinned: note.is_pinned,
            tags: [...note.tags],
          },
          title: note.title,
          width: created.width,
          x: created.position_x,
          y: created.position_y,
        };
        return;
      }

      if (snapshot.kind === 'task') {
        const taskData = snapshot.taskData;
        const folderId =
          taskData && currentFolders.some((folder) => folder.id === taskData.folder_id)
            ? taskData.folder_id
            : await ensureFolder();

        const task = await taskMutations.createTask.mutateAsync({
          description: snapshot.content,
          due_date: taskData?.due_date ?? null,
          folder_id: folderId,
          priority: taskData?.priority ?? snapshot.priority ?? 'medium',
          project_id: currentWorkspaceId,
          status: taskData?.status ?? snapshot.status ?? 'open',
          title: snapshot.title,
        });

        const created = await createOrReuseCanvasBinding({
          content: task.description ?? '',
          entityId: task.id,
          height: snapshot.height,
          kind: 'task',
          meta: {
            folder_id: task.folder_id,
            task_id: task.id,
          },
          position: spawn,
          title: task.title,
          width: snapshot.width,
        });

        createdCanvasId = created.id;
        createdSnapshot = {
          content: task.description ?? '',
          height: created.height,
          historyId: snapshot.historyId,
          kind: 'task',
          meta: cloneCanvasMeta(created.meta),
          priority: task.priority,
          status: task.status,
          taskData: {
            description: task.description ?? '',
            due_date: task.due_date,
            folder_id: task.folder_id,
            priority: task.priority,
            status: task.status,
          },
          title: task.title,
          width: created.width,
          x: created.position_x,
          y: created.position_y,
        };
        return;
      }

      const created = await canvasItemMutations.createItem.mutateAsync({
        content: snapshot.content,
        height: snapshot.height,
        meta: cloneCanvasMeta(snapshot.meta),
        position_x: spawn.x,
        position_y: spawn.y,
        title: snapshot.title,
        type: snapshot.kind,
        width: snapshot.width,
        workspace_id: currentWorkspaceId,
      });
      createdCanvasId = created.id;
      createdSnapshot = {
        content: created.content,
        height: created.height,
        historyId: snapshot.historyId,
        kind: created.type,
        meta: cloneCanvasMeta(created.meta),
        title: created.title,
        variant: snapshot.variant,
        width: created.width,
        x: created.position_x,
        y: created.position_y,
      };
    });

    if (!createdCanvasId || !createdSnapshot) {
      throw new Error('The block could not be recreated.');
    }

    const nextCreatedCanvasId = createdCanvasId;
    const nextCreatedSnapshot = createdSnapshot;

    setHistoryCanvasId(snapshot.historyId, nextCreatedCanvasId);
    setPositionDrafts((current) => ({
      ...current,
      [nextCreatedCanvasId]: spawn,
    }));

    if (options?.select !== false) {
      setSelectedNodeId(nextCreatedCanvasId);
      setSelectedCollectionId(null);
    }

    setEditingNodeId(options?.startEditing ? nextCreatedCanvasId : null);

    if (options?.focusScale) {
      focusNodes([nextCreatedCanvasId], options.focusScale);
    }

    return nextCreatedSnapshot;
  };

  const runUndo = async () => {
    if (historyBusyRef.current) {
      return;
    }

    const entry = historyStackRef.current.pop();
    if (!entry) {
      return;
    }

    historyBusyRef.current = true;
    historyReplayRef.current = true;

    try {
      await entry.undo();
      redoStackRef.current.push(entry);
    } catch (error) {
      historyStackRef.current.push(entry);
      const message = error instanceof Error ? error.message : 'Undo failed.';
      toast.error(message);
    } finally {
      historyReplayRef.current = false;
      historyBusyRef.current = false;
    }
  };

  const runRedo = async () => {
    if (historyBusyRef.current) {
      return;
    }

    const entry = redoStackRef.current.pop();
    if (!entry) {
      return;
    }

    historyBusyRef.current = true;
    historyReplayRef.current = true;

    try {
      await entry.redo();
      historyStackRef.current.push(entry);
    } catch (error) {
      redoStackRef.current.push(entry);
      const message = error instanceof Error ? error.message : 'Redo failed.';
      toast.error(message);
    } finally {
      historyReplayRef.current = false;
      historyBusyRef.current = false;
    }
  };

  const createFolderWithResolvedTitle = async ({
    color,
    title,
  }: {
    color: string;
    title: string;
  }) => {
    if (!workspaceId) {
      throw new Error(text.canvas.workspace.projectNotReady);
    }

    const createFolder = async (nextTitle: string) =>
      folderMutations.createFolder.mutateAsync({
        color,
        parent_id: null,
        project_id: workspaceId,
        title: nextTitle,
      });

    const initialTitle = createNextTitle(
      title,
      folders.map((folder) => folder.title),
    );

    try {
      return await createFolder(initialTitle);
    } catch (error) {
      if (!isDuplicateFolderTitleError(error)) {
        throw error;
      }

      const refreshedFolders = (await foldersQuery.refetch()).data ?? [];
      return createFolder(
        createNextTitle(
          title,
          refreshedFolders.map((folder) => folder.title),
        ),
      );
    }
  };

  const ensureFolder = async () => {
    if (defaultFolderId) {
      return defaultFolderId;
    }

    const refreshedFolders = (await foldersQuery.refetch()).data ?? [];
    if (refreshedFolders.length) {
      const firstFolderId = refreshedFolders[0]?.id;
      if (!firstFolderId) {
        throw new Error(text.canvas.workspace.collectionCreateFailed);
      }

      setSelectedCollectionId(firstFolderId);
      return firstFolderId;
    }

    const created = await createFolderWithResolvedTitle({
      color: DEFAULT_FOLDER_COLORS[0],
      title: text.canvas.workspace.defaultCollection,
    });
    setSelectedCollectionId(created.id);
    return created.id;
  };

  const createCollection = async (title: string = text.canvas.workspace.createCollection, color?: string) => {
    const created = await createFolderWithResolvedTitle({
      color: color ?? DEFAULT_FOLDER_COLORS[collections.length % DEFAULT_FOLDER_COLORS.length],
      title,
    });
    setSelectedCollectionId(created.id);
    return created;
  };

  const createNote = async ({
    content = '',
    folderId,
    position,
    title = text.canvas.filesystem.untitledNote,
  }: {
    content?: string;
    folderId?: string;
    position?: { x: number; y: number };
    title?: string;
  }, options?: { recordHistory?: boolean; startEditing?: boolean }) => {
    if (!workspaceId) {
      throw new Error(text.canvas.workspace.workspaceNotReady);
    }

    return runWithManualCanvasMutation(async () => {
      const resolvedFolderId = folderId ?? (await ensureFolder());
      const note = await noteMutations.createNote.mutateAsync({
        content,
        folder_id: resolvedFolderId,
        is_pinned: false,
        project_id: workspaceId,
        tags: [],
        title,
      });
      const spawn = getSpawnPosition(0, position);

      const canvasItem = await createOrReuseCanvasBinding({
        content: note.content,
        entityId: note.id,
        height: 220,
        kind: 'note',
        meta: {
          folder_id: note.folder_id,
          note_id: note.id,
        },
        position: spawn,
        title: note.title,
        width: 320,
      });

      setSelectedNodeId(canvasItem.id);
      setEditingNodeId(options?.startEditing ? canvasItem.id : null);

      if (options?.recordHistory !== false) {
        const snapshot: CanvasNodeHistorySnapshot = {
          content: note.content,
          height: canvasItem.height,
          historyId: ensureHistoryId(canvasItem.id),
          kind: 'note',
          meta: cloneCanvasMeta(canvasItem.meta),
          noteData: {
            folder_id: note.folder_id,
            is_pinned: note.is_pinned,
            tags: [...note.tags],
          },
          title: note.title,
          width: canvasItem.width,
          x: canvasItem.position_x,
          y: canvasItem.position_y,
        };
        const historyId = snapshot.historyId;
        let latestSnapshot = snapshot;

        pushHistoryEntry({
          undo: async () => {
            const currentCanvasId = getCanvasIdForHistory(historyId);
            if (!currentCanvasId) {
              return;
            }

            const currentSnapshot = buildNodeHistorySnapshot(currentCanvasId);
            if (currentSnapshot) {
              latestSnapshot = currentSnapshot;
            }

            await handleDeleteNode(currentCanvasId, { recordHistory: false, silent: true });
          },
          redo: async () => {
            await createNodeFromHistorySnapshot(latestSnapshot, {
              focusScale: 1.03,
              select: true,
              startEditing: false,
            });
          },
        });
      }

      return canvasItem;
    });
  };

  const createTask = async ({
    description = '',
    folderId,
    position,
    priority = 'medium',
    title = text.canvas.filesystem.untitledTask,
  }: {
    description?: string;
    folderId?: string;
    position?: { x: number; y: number };
    priority?: Task['priority'];
    title?: string;
  }, options?: { recordHistory?: boolean; startEditing?: boolean }) => {
    if (!workspaceId) {
      throw new Error(text.canvas.workspace.workspaceNotReady);
    }

    return runWithManualCanvasMutation(async () => {
      const resolvedFolderId = folderId ?? (await ensureFolder());
      const task = await taskMutations.createTask.mutateAsync({
        description,
        due_date: null,
        folder_id: resolvedFolderId,
        priority,
        project_id: workspaceId,
        status: 'open',
        title,
      });
      const spawn = getSpawnPosition(0, position);

      const canvasItem = await createOrReuseCanvasBinding({
        content: task.description ?? '',
        entityId: task.id,
        height: 220,
        kind: 'task',
        meta: {
          folder_id: task.folder_id,
          task_id: task.id,
        },
        position: spawn,
        title: task.title,
        width: 320,
      });

      setSelectedNodeId(canvasItem.id);
      setEditingNodeId(options?.startEditing ? canvasItem.id : null);

      if (options?.recordHistory !== false) {
        const snapshot: CanvasNodeHistorySnapshot = {
          content: task.description ?? '',
          height: canvasItem.height,
          historyId: ensureHistoryId(canvasItem.id),
          kind: 'task',
          meta: cloneCanvasMeta(canvasItem.meta),
          priority: task.priority,
          status: task.status,
          taskData: {
            description: task.description ?? '',
            due_date: task.due_date,
            folder_id: task.folder_id,
            priority: task.priority,
            status: task.status,
          },
          title: task.title,
          width: canvasItem.width,
          x: canvasItem.position_x,
          y: canvasItem.position_y,
        };
        const historyId = snapshot.historyId;
        let latestSnapshot = snapshot;

        pushHistoryEntry({
          undo: async () => {
            const currentCanvasId = getCanvasIdForHistory(historyId);
            if (!currentCanvasId) {
              return;
            }

            const currentSnapshot = buildNodeHistorySnapshot(currentCanvasId);
            if (currentSnapshot) {
              latestSnapshot = currentSnapshot;
            }

            await handleDeleteNode(currentCanvasId, { recordHistory: false, silent: true });
          },
          redo: async () => {
            await createNodeFromHistorySnapshot(latestSnapshot, {
              focusScale: 1.03,
              select: true,
              startEditing: false,
            });
          },
        });
      }

      return canvasItem;
    });
  };

  const createCanvasOnlyItem = async ({
    content = '',
    height,
    meta,
    position,
    title,
    type,
    width,
  }: {
    content?: string;
    height: number;
    meta?: CanvasItem['meta'];
    position?: { x: number; y: number };
    title: string;
    type: CanvasItem['type'];
    width: number;
  }, options?: { recordHistory?: boolean; startEditing?: boolean }) => {
    const currentWorkspaceId = workspaceIdRef.current;
    if (!currentWorkspaceId) {
      throw new Error(text.canvas.workspace.workspaceNotReady);
    }

    const spawn = getSpawnPosition(0, position);
    const created = await canvasItemMutations.createItem.mutateAsync({
      content,
      height,
      meta: meta ?? {},
      position_x: spawn.x,
      position_y: spawn.y,
      title,
      type,
      width,
      workspace_id: currentWorkspaceId,
    });
    setSelectedNodeId(created.id);
    setEditingNodeId(options?.startEditing ? created.id : null);

    if (options?.recordHistory !== false) {
      const snapshot: CanvasNodeHistorySnapshot = {
        content: created.content,
        height: created.height,
        historyId: ensureHistoryId(created.id),
        kind: created.type,
        meta: cloneCanvasMeta(created.meta),
        title: created.title,
        variant: readMetaVariant(created.meta),
        width: created.width,
        x: created.position_x,
        y: created.position_y,
      };
      const historyId = snapshot.historyId;
      let latestSnapshot = snapshot;

      pushHistoryEntry({
        undo: async () => {
          const currentCanvasId = getCanvasIdForHistory(historyId);
          if (!currentCanvasId) {
            return;
          }

          const currentSnapshot = buildNodeHistorySnapshot(currentCanvasId);
          if (currentSnapshot) {
            latestSnapshot = currentSnapshot;
          }

          await handleDeleteNode(currentCanvasId, { recordHistory: false, silent: true });
        },
        redo: async () => {
          await createNodeFromHistorySnapshot(latestSnapshot, {
            focusScale: 1.03,
            select: true,
            startEditing: false,
          });
        },
      });
    }

    return created;
  };

  const handleCommitNode = async (nodeId: string, options?: { recordHistory?: boolean }) => {
    const draft = positionDraftsRef.current[nodeId];
    const canvasItem = canvasItemsRef.current.find((item) => item.id === nodeId);
    const beforeSnapshot = buildNodeHistorySnapshot(nodeId);
    if (!canvasItem || !draft || !beforeSnapshot) {
      return null;
    }

    if (draft.x === canvasItem.position_x && draft.y === canvasItem.position_y) {
      return null;
    }

    try {
      await canvasItemMutations.updateItem.mutateAsync({
        itemId: nodeId,
        values: {
          position_x: draft.x,
          position_y: draft.y,
        },
      });

      const afterSnapshot: CanvasNodeHistorySnapshot = {
        ...beforeSnapshot,
        x: draft.x,
        y: draft.y,
      };

      if (options?.recordHistory !== false) {
        pushHistoryEntry({
          undo: async () => {
            await applyHistorySnapshot(beforeSnapshot);
          },
          redo: async () => {
            await applyHistorySnapshot(afterSnapshot);
          },
        });
      }

      return { afterSnapshot, beforeSnapshot };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The block position could not be saved.';
      toast.error(message);
      return null;
    }
  };

  const handleCommitSelectedNodes = async (nodeIds: string[]) => {
    const uniqueNodeIds = [...new Set(nodeIds.filter((nodeId) => isUuid(nodeId)))];
    const beforeSnapshots: CanvasNodeHistorySnapshot[] = [];
    const afterSnapshots: CanvasNodeHistorySnapshot[] = [];

    for (const nodeId of uniqueNodeIds) {
      const result = await handleCommitNode(nodeId, { recordHistory: false });
      if (!result) {
        continue;
      }

      beforeSnapshots.push(result.beforeSnapshot);
      afterSnapshots.push(result.afterSnapshot);
    }

    if (!beforeSnapshots.length) {
      return;
    }

    pushHistoryEntry({
      undo: async () => {
        for (const snapshot of beforeSnapshots) {
          await applyHistorySnapshot(snapshot);
        }
      },
      redo: async () => {
        for (const snapshot of afterSnapshots) {
          await applyHistorySnapshot(snapshot);
        }
      },
    });
  };

  const handleCommitEdit = async (
    nodeId: string,
    values: { content: string; height?: number; status?: Task['status']; title: string },
  ) => {
    const node = nodesByIdRef.current.get(nodeId);
    const beforeSnapshot = buildNodeHistorySnapshot(nodeId);
    if (!node || !beforeSnapshot) {
      return;
    }

    try {
      if (node.kind === 'note') {
        await Promise.all([
          noteMutations.updateNote.mutateAsync({
            noteId: node.entityId,
            values: {
              content: values.content,
              title: values.title,
            },
          }),
          canvasItemMutations.updateItem.mutateAsync({
            itemId: nodeId,
            values: {
              content: values.content,
              height: values.height,
              title: values.title,
            },
          }),
        ]);

        const afterSnapshot: CanvasNodeHistorySnapshot = {
          ...beforeSnapshot,
          content: values.content,
          height: values.height ?? beforeSnapshot.height,
          title: values.title,
        };

        pushHistoryEntry({
          undo: async () => {
            await applyHistorySnapshot(beforeSnapshot);
          },
          redo: async () => {
            await applyHistorySnapshot(afterSnapshot);
          },
        });
        return;
      }

      if (node.kind === 'task') {
        await Promise.all([
          taskMutations.updateTask.mutateAsync({
            taskId: node.entityId,
            values: {
              description: values.content,
              status: values.status ?? node.status ?? 'open',
              title: values.title,
            },
          }),
          canvasItemMutations.updateItem.mutateAsync({
            itemId: nodeId,
            values: {
              content: values.content,
              height: values.height,
              title: values.title,
            },
          }),
        ]);

        const afterSnapshot: CanvasNodeHistorySnapshot = {
          ...beforeSnapshot,
          content: values.content,
          height: values.height ?? beforeSnapshot.height,
          priority: beforeSnapshot.taskData?.priority ?? beforeSnapshot.priority,
          status: values.status ?? node.status ?? 'open',
          taskData: beforeSnapshot.taskData
            ? {
                ...beforeSnapshot.taskData,
                description: values.content,
                status: values.status ?? node.status ?? 'open',
              }
            : undefined,
          title: values.title,
        };

        pushHistoryEntry({
          undo: async () => {
            await applyHistorySnapshot(beforeSnapshot);
          },
          redo: async () => {
            await applyHistorySnapshot(afterSnapshot);
          },
        });
        return;
      }

      await canvasItemMutations.updateItem.mutateAsync({
        itemId: nodeId,
        values: {
          content: values.content,
          height: values.height,
          title: values.title,
        },
      });

      const afterSnapshot: CanvasNodeHistorySnapshot = {
        ...beforeSnapshot,
        content: values.content,
        height: values.height ?? beforeSnapshot.height,
        title: values.title,
      };

      pushHistoryEntry({
        undo: async () => {
          await applyHistorySnapshot(beforeSnapshot);
        },
        redo: async () => {
          await applyHistorySnapshot(afterSnapshot);
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.blockSaveFailed;
      toast.error(message);
    }
  };

  const handleDeleteNode = async (
    nodeId: string,
    options?: { recordHistory?: boolean; silent?: boolean },
  ) => {
    const node = nodesByIdRef.current.get(nodeId);
    const snapshot = buildNodeHistorySnapshot(nodeId);
    const connectionSnapshots = buildConnectionHistorySnapshotsForNodeIds([nodeId]);
    if (!node || !snapshot) {
      return;
    }

    try {
      await runWithManualCanvasMutation(async () => {
        if (node.kind === 'note') {
          await Promise.all([
            noteMutations.deleteNote.mutateAsync(node.entityId),
            canvasItemMutations.deleteItem.mutateAsync(nodeId),
          ]);
          return;
        }

        if (node.kind === 'task') {
          await Promise.all([
            taskMutations.deleteTask.mutateAsync(node.entityId),
            canvasItemMutations.deleteItem.mutateAsync(nodeId),
          ]);
          return;
        }

        await canvasItemMutations.deleteItem.mutateAsync(nodeId);
      });

      setHistoryCanvasId(snapshot.historyId, null);
      setContextMenu(null);
      setPositionDrafts((current) => {
        if (!(nodeId in current)) {
          return current;
        }

        const next = { ...current };
        delete next[nodeId];
        return next;
      });
      setSelectedNodeId((current) => (current === nodeId ? null : current));
      setSelectedNodeIds((current) => current.filter((entry) => entry !== nodeId));
      setEditingNodeId((current) => (current === nodeId ? null : current));
      setConnectionDraftStartId((current) => (current === nodeId ? null : current));

      if (options?.recordHistory !== false) {
        const historyId = snapshot.historyId;
        let latestSnapshot = snapshot;
        let latestConnectionSnapshots = [...connectionSnapshots];

        pushHistoryEntry({
          undo: async () => {
            await createNodeFromHistorySnapshot(latestSnapshot, {
              focusScale: 1.03,
              select: true,
              startEditing: false,
            });
            await restoreConnectionHistorySnapshots(latestConnectionSnapshots, { silent: true });
          },
          redo: async () => {
            const currentCanvasId = getCanvasIdForHistory(historyId);
            if (!currentCanvasId) {
              return;
            }

            const currentSnapshot = buildNodeHistorySnapshot(currentCanvasId);
            if (currentSnapshot) {
              latestSnapshot = currentSnapshot;
            }
            latestConnectionSnapshots = buildConnectionHistorySnapshotsForNodeIds([currentCanvasId]);

            await handleDeleteNode(currentCanvasId, { recordHistory: false, silent: true });
          },
        });
      }

      if (!options?.silent) {
        toast.success(text.canvas.workspace.blockDeleted);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.blockDeleteFailed;
      toast.error(message);
    }
  };

  const handleDeleteSelectedNodes = async (nodeIds: string[]) => {
    const uniqueNodeIds = [...new Set(nodeIds.filter((nodeId) => isUuid(nodeId) && nodesByIdRef.current.has(nodeId)))];
    if (!uniqueNodeIds.length) {
      return;
    }

    const nodeSnapshots = uniqueNodeIds
      .map((nodeId) => buildNodeHistorySnapshot(nodeId))
      .filter((snapshot): snapshot is CanvasNodeHistorySnapshot => Boolean(snapshot));
    const connectionSnapshots = buildConnectionHistorySnapshotsForNodeIds(uniqueNodeIds);

    for (const nodeId of uniqueNodeIds) {
      await handleDeleteNode(nodeId, {
        recordHistory: false,
        silent: true,
      });
    }

    if (nodeSnapshots.length) {
      let latestNodeSnapshots = [...nodeSnapshots];
      let latestConnectionSnapshots = [...connectionSnapshots];

      pushHistoryEntry({
        undo: async () => {
          for (const snapshot of latestNodeSnapshots) {
            await createNodeFromHistorySnapshot(snapshot, {
              select: false,
              startEditing: false,
            });
          }
          await restoreConnectionHistorySnapshots(latestConnectionSnapshots, { silent: true });

          const restoredIds = latestNodeSnapshots
            .map((snapshot) => getCanvasIdForHistory(snapshot.historyId))
            .filter((value): value is string => Boolean(value));
          if (restoredIds.length) {
            setSelectedNodeId(restoredIds[0] ?? null);
            setSelectedNodeIds(restoredIds);
            focusNodes(restoredIds);
          }
        },
        redo: async () => {
          const currentNodeIds = latestNodeSnapshots
            .map((snapshot) => getCanvasIdForHistory(snapshot.historyId))
            .filter((value): value is string => Boolean(value));
          if (!currentNodeIds.length) {
            return;
          }

          latestNodeSnapshots = currentNodeIds
            .map((nodeId) => buildNodeHistorySnapshot(nodeId))
            .filter((snapshot): snapshot is CanvasNodeHistorySnapshot => Boolean(snapshot));
          latestConnectionSnapshots = buildConnectionHistorySnapshotsForNodeIds(currentNodeIds);

          for (const currentNodeId of currentNodeIds) {
            await handleDeleteNode(currentNodeId, {
              recordHistory: false,
              silent: true,
            });
          }
        },
      });
    }

    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    toast.success(
      uniqueNodeIds.length === 1
        ? text.canvas.workspace.singleBlockDeleted
        : text.canvas.workspace.blocksDeleted(uniqueNodeIds.length),
    );
  };

  const handleDeleteCollection = async (collectionId: string) => {
    const fallbackFolder = folders.find((folder) => folder.id !== collectionId);
    if (!fallbackFolder) {
      toast.error(text.canvas.workspace.collectionMustRemain);
      return;
    }

    try {
      await folderMutations.deleteFolder.mutateAsync({
        fallbackFolderId: fallbackFolder.id,
        folderId: collectionId,
        projectId: workspaceId!,
      });
      setContextMenu(null);
      setSelectedCollectionId((current) => (current === collectionId ? fallbackFolder.id : current));
      setEditingNodeId(null);
      toast.success(text.canvas.workspace.collectionDeleted(fallbackFolder.title));
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.collectionDeleteFailed;
      toast.error(message);
    }
  };

  const handleRenameCollection = async (collectionId: string, nextTitleRaw: string) => {
    const collection = folders.find((folder) => folder.id === collectionId);
    const nextTitle = nextTitleRaw.trim();
    if (!collection || !nextTitle || nextTitle === collection.title) {
      return;
    }

    try {
      await folderMutations.updateFolder.mutateAsync({
        folderId: collectionId,
        values: {
          title: nextTitle,
        },
      });
      setContextMenu(null);
      toast.success(text.canvas.workspace.collectionRenamed);
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.collectionRenameFailed;
      toast.error(message);
    }
  };

  const handleUpdateCollectionColor = async (collectionId: string, nextColor: string) => {
    const collection = folders.find((folder) => folder.id === collectionId);
    if (!collection || !nextColor || nextColor === collection.color) {
      return;
    }

    try {
      await folderMutations.updateFolder.mutateAsync({
        folderId: collectionId,
        values: {
          color: nextColor,
        },
      });
      setContextMenu(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.collectionColorUpdateFailed;
      toast.error(message);
    }
  };

  const handleMoveNodeToCollection = async (
    nodeId: string,
    collectionId: string,
    options?: { recordHistory?: boolean; silent?: boolean },
  ) => {
    const targetFolder = folders.find((folder) => folder.id === collectionId);
    const node = nodesById.get(nodeId);
    const beforeSnapshot = buildNodeHistorySnapshot(nodeId);

    if (!targetFolder || !node || !beforeSnapshot) {
      return;
    }

    if (node.kind !== 'note' && node.kind !== 'task') {
      if (!options?.silent) {
        toast.message(text.canvas.workspace.onlyNotesAndTasksCanBeGrouped);
      }
      return;
    }

    const currentFolderId =
      node.kind === 'note' ? beforeSnapshot.noteData?.folder_id : beforeSnapshot.taskData?.folder_id;
    if (!currentFolderId || currentFolderId === collectionId) {
      return;
    }

    const clonedMeta = cloneCanvasMeta(beforeSnapshot.meta);
    const baseMeta =
      clonedMeta && typeof clonedMeta === 'object' && !Array.isArray(clonedMeta)
        ? clonedMeta
        : {};
    const nextMeta = {
      ...baseMeta,
      folder_id: collectionId,
      ...(node.kind === 'note' ? { note_id: node.entityId } : { task_id: node.entityId }),
    };

    try {
      await runWithManualCanvasMutation(async () => {
        if (node.kind === 'note') {
          await Promise.all([
            noteMutations.updateNote.mutateAsync({
              noteId: node.entityId,
              values: {
                folder_id: collectionId,
              },
            }),
            canvasItemMutations.updateItem.mutateAsync({
              itemId: nodeId,
              values: {
                meta: nextMeta,
              },
            }),
          ]);
        } else {
          await Promise.all([
            taskMutations.updateTask.mutateAsync({
              taskId: node.entityId,
              values: {
                folder_id: collectionId,
              },
            }),
            canvasItemMutations.updateItem.mutateAsync({
              itemId: nodeId,
              values: {
                meta: nextMeta,
              },
            }),
          ]);
        }
      });

      const afterSnapshot: CanvasNodeHistorySnapshot =
        node.kind === 'note'
          ? {
              ...beforeSnapshot,
              meta: nextMeta,
              noteData: beforeSnapshot.noteData
                ? {
                    ...beforeSnapshot.noteData,
                    folder_id: collectionId,
                  }
                : undefined,
            }
          : {
              ...beforeSnapshot,
              meta: nextMeta,
              taskData: beforeSnapshot.taskData
                ? {
                    ...beforeSnapshot.taskData,
                    folder_id: collectionId,
                  }
                : undefined,
            };

      if (options?.recordHistory !== false) {
        pushHistoryEntry({
          undo: async () => {
            await applyHistorySnapshot(beforeSnapshot);
          },
          redo: async () => {
            await applyHistorySnapshot(afterSnapshot);
          },
        });
      }

      setContextMenu(null);
      setSelectedCollectionId(collectionId);
      setSelectedNodeId(nodeId);
      setSelectedNodeIds([nodeId]);

      if (!options?.silent) {
        toast.success(text.canvas.workspace.movedToCollection(targetFolder.title));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.blockMoveFailed;
      toast.error(message);
    }
  };

  const handleDeleteConnection = async (
    connectionId: string,
    options?: { recordHistory?: boolean; silent?: boolean },
  ) => {
    const snapshot = buildConnectionHistorySnapshot(connectionId);
    if (!snapshot) {
      return;
    }

    try {
      await canvasConnectionMutations.deleteConnection.mutateAsync(connectionId);
      setContextMenu(null);

      if (options?.recordHistory !== false) {
        let latestSnapshot = snapshot;

        pushHistoryEntry({
          undo: async () => {
            await createConnectionFromHistorySnapshot(latestSnapshot, { silent: true });
          },
          redo: async () => {
            const sourceId = getCanvasIdForHistory(latestSnapshot.sourceHistoryId);
            const targetId = getCanvasIdForHistory(latestSnapshot.targetHistoryId);
            const currentConnection = connectionsRef.current.find(
              (connection) =>
                connection.source_item_id === sourceId &&
                connection.target_item_id === targetId &&
                connection.label === latestSnapshot.label,
            );
            if (!currentConnection) {
              return;
            }
            latestSnapshot = buildConnectionHistorySnapshot(currentConnection.id) ?? latestSnapshot;
            await handleDeleteConnection(currentConnection.id, { recordHistory: false, silent: true });
          },
        });
      }

      if (!options?.silent) {
        toast.success(text.canvas.workspace.connectionDeleted);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.connectionDeleteFailed;
      toast.error(message);
    }
  };

  const handleCreateConnection = async (
    sourceId: string,
    targetId: string,
    options?: { recordHistory?: boolean; silent?: boolean },
  ) => {
    const currentWorkspaceId = workspaceIdRef.current;
    if (!currentWorkspaceId) {
      return null;
    }

    const exists = connectionsRef.current.some(
      (connection) =>
        connection.source_item_id === sourceId &&
        connection.target_item_id === targetId,
    );

    if (exists) {
      if (!options?.silent) {
        toast.message(text.canvas.workspace.blocksAlreadyConnected);
      }
      return null;
    }

    try {
      const created = await canvasConnectionMutations.createConnection.mutateAsync({
        label: null,
        source_item_id: sourceId,
        target_item_id: targetId,
        workspace_id: currentWorkspaceId,
      });

      if (options?.recordHistory !== false) {
        let latestSnapshot = buildConnectionHistorySnapshot(created.id) ?? {
          connectionId: created.id,
          label: created.label,
          sourceHistoryId: ensureHistoryId(sourceId),
          targetHistoryId: ensureHistoryId(targetId),
        };

        pushHistoryEntry({
          undo: async () => {
            const sourceCanvasId = getCanvasIdForHistory(latestSnapshot.sourceHistoryId);
            const targetCanvasId = getCanvasIdForHistory(latestSnapshot.targetHistoryId);
            if (!sourceCanvasId || !targetCanvasId) {
              return;
            }

            const currentConnection = connectionsRef.current.find(
              (connection) =>
                connection.source_item_id === sourceCanvasId &&
                connection.target_item_id === targetCanvasId &&
                connection.label === latestSnapshot.label,
            );
            if (!currentConnection) {
              return;
            }

            latestSnapshot = buildConnectionHistorySnapshot(currentConnection.id) ?? latestSnapshot;
            await handleDeleteConnection(currentConnection.id, { recordHistory: false, silent: true });
          },
          redo: async () => {
            const restoredId = await createConnectionFromHistorySnapshot(latestSnapshot, { silent: true });
            if (restoredId) {
              latestSnapshot = buildConnectionHistorySnapshot(restoredId) ?? latestSnapshot;
            }
          },
        });
      }

      if (!options?.silent) {
        toast.success(text.canvas.workspace.connectionCreated);
      }
      return created.id;
    } catch (error) {
      if (isDuplicateConnectionError(error)) {
        if (!options?.silent) {
          toast.message(text.canvas.workspace.blocksAlreadyConnected);
        }
        return null;
      }

      if (!options?.silent) {
        const message = error instanceof Error ? error.message : text.canvas.workspace.connectionCreateFailed;
        toast.error(message);
      }
      return null;
    }
  };

  const handleSelectNode = (nodeId: string | null) => {
    setContextMenu(null);

    if (!nodeId) {
      setSelectedNodeId(null);
      setSelectedNodeIds([]);
      setEditingNodeId(null);
      setConnectionDraftStartId(null);
      return;
    }

    if (connectionDraftStartId) {
      if (connectionDraftStartId === nodeId) {
        setConnectionDraftStartId(null);
        setSelectedNodeId(nodeId);
        setSelectedNodeIds([nodeId]);
        setEditingNodeId(null);
        return;
      }

      void handleCreateConnection(connectionDraftStartId, nodeId);
      setConnectionDraftStartId(null);
      setSelectedNodeId(nodeId);
      setSelectedNodeIds([nodeId]);
      setEditingNodeId(null);
      focusNodes([nodeId], 1.02);
      return;
    }

    setSelectedNodeId(nodeId);
    setSelectedNodeIds([nodeId]);
    setEditingNodeId(null);
    setSelectedCollectionId(null);
  };

  const handleSelectNodes = (nodeIds: string[]) => {
    const uniqueNodeIds = [...new Set(nodeIds.filter((nodeId) => isUuid(nodeId) && nodesById.has(nodeId)))];
    setContextMenu(null);
    setConnectionDraftStartId(null);
    setEditingNodeId(null);
    setSelectedCollectionId(null);
    setSelectedNodeIds(uniqueNodeIds);
    setSelectedNodeId(uniqueNodeIds[0] ?? null);
  };

  const handleSearchSelect = (result: SearchResult) => {
    setSearchQuery('');
    setEditingNodeId(null);

    if (result.type === 'collection') {
      focusCollection(result.id);
      return;
    }

    setSelectedCollectionId(null);
    setSelectedNodeId(result.id);
    setSelectedNodeIds([result.id]);
    focusNodes([result.id], 1.04);
  };

  const handleNavigateToMention = (nodeId: string) => {
    setContextMenu(null);
    setConnectionDraftStartId(null);
    setEditingNodeId(null);
    setSelectedCollectionId(null);
    setSelectedNodeId(nodeId);
    setSelectedNodeIds([nodeId]);
    focusNodes([nodeId], 1.04);
  };

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, ms);
    });

  const markAiTouchedNodes = (nodeIds: string[]) => {
    const validNodeIds = [...new Set(nodeIds.filter((nodeId) => isUuid(nodeId) && nodesById.has(nodeId)))];
    setAiTouchedNodeIds(validNodeIds);

    if (aiHighlightTimeoutRef.current) {
      window.clearTimeout(aiHighlightTimeoutRef.current);
    }

    aiHighlightTimeoutRef.current = window.setTimeout(() => {
      setAiTouchedNodeIds([]);
      aiHighlightTimeoutRef.current = null;
    }, AI_HIGHLIGHT_CLEAR_DELAY_MS);
  };

  const cancelAiPlayback = () => {
    aiPlaybackRunIdRef.current += 1;
    setAiDraftNode(null);
    setIsAiPlaybackActive(false);
  };

  const toggleAllowedNodeType = (nodeType: CanvasAllowedNodeType) => {
    setAllowedNodeTypes((current) => {
      if (current.includes(nodeType)) {
        if (current.length === 1) {
          toast.error(text.canvas.assistant.enableAtLeastOneType);
          return current;
        }

        return current.filter((entry) => entry !== nodeType);
      }

      return [...current, nodeType];
    });
  };

  const streamDraftValue = async ({
    apply,
    runId,
    value,
  }: {
    apply: (partialValue: string) => void;
    runId: number;
    value: string;
  }) => {
    if (!value) {
      apply('');
      return aiPlaybackRunIdRef.current === runId;
    }

    let cursor = 0;
    const stride = value.length > 480 ? 18 : value.length > 220 ? 10 : value.length > 120 ? 6 : 3;
    const delay = value.length > 300 ? 14 : 20;

    while (cursor < value.length) {
      if (aiPlaybackRunIdRef.current !== runId) {
        return false;
      }

      cursor = Math.min(cursor + stride, value.length);
      apply(value.slice(0, cursor));
      await sleep(delay);
    }

    return aiPlaybackRunIdRef.current === runId;
  };

  const persistPlaybackStep = async (
    step: CanvasPlaybackStep,
    index: number,
    position: { x: number; y: number },
    title: string,
    content: string,
  ) => {
    switch (step.type) {
      case 'note': {
        const created = await createNote(
          {
            content,
            folderId: step.folderId ?? undefined,
            position,
            title,
          },
          { startEditing: false },
        );
        return created.id;
      }
      case 'task': {
        const created = await createTask(
          {
            description: content,
            folderId: step.folderId ?? undefined,
            position,
            priority: step.priority,
            title,
          },
          { startEditing: false },
        );
        return created.id;
      }
      case 'heading':
      case 'text': {
        const created = await createCanvasOnlyItem(
          {
            content,
            height: estimatePlaybackStepSize(step, { content, title }).height,
            meta: { variant: step.type === 'heading' ? 'h1' : 'body' },
            position,
            title,
            type: 'text',
            width: estimatePlaybackStepSize(step, { content, title }).width,
          },
          { startEditing: false },
        );
        return created.id;
      }
      default: {
        return executeAgentAction(
          {
            content,
            title,
            type: 'create_text',
            variant: 'body',
            x: position.x,
            y: position.y,
          },
          index,
          position,
        ).then((result) => result.createdNodeId);
      }
    }
  };

  const playPlaybackSteps = async (steps: CanvasPlaybackStep[]) => {
    if (!steps.length) {
      return {
        completed: true,
        entries: [] as Array<{
          nodeId: string;
          section: CanvasPlaybackSection;
          type: CanvasPlaybackStep['type'];
        }>,
      };
    }

    const playbackRunId = aiPlaybackRunIdRef.current + 1;
    aiPlaybackRunIdRef.current = playbackRunId;
    setIsAiPlaybackActive(true);
    setAiDraftNode(null);

    const plannedPositions = planPlaybackStepPositions(steps);
    const createdEntries: Array<{
      nodeId: string;
      section: CanvasPlaybackSection;
      type: CanvasPlaybackStep['type'];
    }> = [];

    try {
      for (const [index, step] of steps.entries()) {
        if (aiPlaybackRunIdRef.current !== playbackRunId) {
          break;
        }

        const position = plannedPositions.get(index) ?? getSpawnPosition(index);
        const size = estimatePlaybackStepSize(step);

        focusCanvasDraftPosition(position, size);
        await sleep(Math.max(120, AI_STEP_DELAY_MS - 30));

        let titleDraft = '';
        let contentDraft = '';
        const updateDraft = (nextTitle: string, nextContent: string) => {
          setAiDraftNode(createDraftNodeFromPlaybackStep(step, position, {
            content: nextContent,
            title: nextTitle,
          }));
        };

        updateDraft('', '');

        const titleCompleted = await streamDraftValue({
          apply: (partialValue) => {
            titleDraft = partialValue;
            updateDraft(titleDraft, contentDraft);
          },
          runId: playbackRunId,
          value: step.title,
        });
        if (!titleCompleted) {
          break;
        }

        const contentCompleted = await streamDraftValue({
          apply: (partialValue) => {
            contentDraft = partialValue;
            updateDraft(titleDraft, contentDraft);
          },
          runId: playbackRunId,
          value: step.content ?? '',
        });
        if (!contentCompleted) {
          break;
        }

        const createdNodeId = await persistPlaybackStep(step, index, position, titleDraft, contentDraft);
        setAiDraftNode(null);

        if (createdNodeId) {
          createdEntries.push({
            nodeId: createdNodeId,
            section: step.section,
            type: step.type,
          });
          markAiTouchedNodes([createdNodeId]);
          focusNodes([createdNodeId], 1.03);
        }

        await sleep(AI_STEP_DELAY_MS);
      }
    } finally {
      if (aiPlaybackRunIdRef.current === playbackRunId) {
        setAiDraftNode(null);
        setIsAiPlaybackActive(false);
      }
    }

    return {
      completed: aiPlaybackRunIdRef.current === playbackRunId,
      entries: createdEntries,
    };
  };

  const autoConnectPlaybackEntries = async (
    entries: Array<{ nodeId: string; section: CanvasPlaybackSection; type: CanvasPlaybackStep['type'] }>,
  ) => {
    const sectionsToConnect = [...new Set(entries.map((entry) => entry.section))].filter(
      isAutoConnectPlaybackSection,
    );

    for (const section of sectionsToConnect) {
      const sectionIds = entries
        .filter((entry) => entry.section === section)
        .map((entry) => entry.nodeId);

      if (sectionIds.length < 2) {
        continue;
      }

      for (let index = 0; index < sectionIds.length - 1; index += 1) {
        const sourceId = sectionIds[index];
        const targetId = sectionIds[index + 1];
        markAiTouchedNodes([sourceId, targetId]);
        await handleCreateConnection(sourceId, targetId, { silent: true });
        await sleep(Math.max(120, AI_STEP_DELAY_MS - 40));
      }
    }
  };

  const handleCreateWorkspace = async () => {
    try {
      const created = await workspaceMutations.createWorkspace.mutateAsync({
        is_default: false,
        title: createNextTitle(
          text.canvas.workspace.canvasTabBaseTitle,
          workspaceList.map((workspace) => workspace.title),
        ),
      });

      setActiveWorkspaceId(created.id);
      toast.success(text.canvas.workspace.canvasTabCreated);
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.canvasTabCreateFailed;
      toast.error(message);
    }
  };

  const handleRenameWorkspace = (workspaceIdToRename: string) => {
    const workspace = workspaceList.find((entry) => entry.id === workspaceIdToRename);
    if (!workspace) {
      return;
    }

    setContextMenu(null);
    setWorkspaceRenameTarget({
      draft: workspace.title,
      id: workspace.id,
      title: workspace.title,
    });
  };

  const handleConfirmWorkspaceRename = async () => {
    if (!workspaceRenameTarget) {
      return;
    }

    const nextTitle = workspaceRenameTarget.draft.trim();
    if (!nextTitle || nextTitle === workspaceRenameTarget.title) {
      setWorkspaceRenameTarget(null);
      return;
    }

    try {
      await workspaceMutations.updateWorkspace.mutateAsync({
        values: {
          title: nextTitle,
        },
        workspaceId: workspaceRenameTarget.id,
      });

      setWorkspaceRenameTarget(null);
      toast.success(text.canvas.workspace.canvasTabRenamed);
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.canvasTabRenameFailed;
      toast.error(message);
    }
  };

  const requestDeleteWorkspace = (workspaceIdToDelete: string) => {
    const workspace = workspaceList.find((entry) => entry.id === workspaceIdToDelete);
    if (!workspace) {
      return;
    }

    setContextMenu(null);
    setWorkspaceDeleteTarget({ id: workspace.id, title: workspace.title });
  };

  const handleDeleteWorkspace = async () => {
    if (!workspaceDeleteTarget) {
      return;
    }

    try {
      const fallbackWorkspace = await workspaceMutations.deleteWorkspace.mutateAsync(workspaceDeleteTarget.id);

      setContextMenu(null);
      setEditingNodeId(null);
      setSelectedCollectionId(null);
      setSelectedNodeId(null);
      setSelectedNodeIds([]);
      setActiveThreadId(null);
      setWorkspaceDeleteTarget(null);

      if (workspaceId === workspaceDeleteTarget.id) {
        setActiveWorkspaceId(fallbackWorkspace.id);
      }

      toast.success(text.canvas.workspace.workspaceDeleted(workspaceDeleteTarget.title));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : text.canvas.workspace.workspaceDeleteFailed;
      toast.error(message);
    }
  };

  const activeThread = activeThreadId
    ? chatThreads.find((thread) => thread.id === activeThreadId) ?? null
    : null;

  const handleCreateThread = async () => {
    if (!workspaceId) {
      return;
    }

    try {
      const created = await projectAssistantMutations.createThread.mutateAsync({
        project_id: workspaceId,
        summary: '',
        title: createNextTitle(
          text.canvas.assistant.newThread,
          chatThreads.map((thread) => thread.title),
        ),
      });

      setActiveThreadId(created.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.chatThreadCreateFailed;
      toast.error(message);
    }
  };

  const handleRenameThread = async (threadId: string) => {
    const thread = chatThreads.find((entry) => entry.id === threadId);
    if (!thread) {
      return;
    }

    const nextTitle = window.prompt(text.canvas.workspace.renameChatThreadPrompt, thread.title)?.trim();
    if (!nextTitle || nextTitle === thread.title) {
      return;
    }

    try {
      await projectAssistantMutations.updateThread.mutateAsync({
        threadId,
        values: {
          title: nextTitle,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : text.canvas.workspace.chatThreadRenameFailed;
      toast.error(message);
    }
  };

  const handleCopySelectedNode = () => {
    if (!selectedNodeId) {
      return;
    }

    const snapshot = buildNodeHistorySnapshot(selectedNodeId);
    if (!snapshot) {
      return;
    }

    clipboardSnapshotRef.current = {
      ...snapshot,
      meta: cloneCanvasMeta(snapshot.meta),
      noteData: snapshot.noteData
        ? {
            ...snapshot.noteData,
            tags: [...snapshot.noteData.tags],
          }
        : undefined,
      taskData: snapshot.taskData
        ? {
            ...snapshot.taskData,
          }
        : undefined,
    };
    toast.message(text.canvas.workspace.blockCopied);
  };

  const handlePasteClipboardNode = async () => {
    const snapshot = clipboardSnapshotRef.current;
    if (!snapshot) {
      return;
    }

    const pastedSnapshot: CanvasNodeHistorySnapshot = {
      ...snapshot,
      historyId: crypto.randomUUID(),
      meta: cloneCanvasMeta(snapshot.meta),
      noteData: snapshot.noteData
        ? {
            ...snapshot.noteData,
            tags: [...snapshot.noteData.tags],
          }
        : undefined,
      taskData: snapshot.taskData
        ? {
            ...snapshot.taskData,
          }
        : undefined,
    };

    const createdSnapshot = await createNodeFromHistorySnapshot(pastedSnapshot, {
      focusScale: 1.03,
      offset: { x: 40, y: 40 },
      select: true,
      startEditing: false,
    });

    if (!createdSnapshot) {
      return;
    }

    const historyId = createdSnapshot.historyId;
    let latestSnapshot = createdSnapshot;

    pushHistoryEntry({
      undo: async () => {
        const currentCanvasId = getCanvasIdForHistory(historyId);
        if (!currentCanvasId) {
          return;
        }

        const currentSnapshot = buildNodeHistorySnapshot(currentCanvasId);
        if (currentSnapshot) {
          latestSnapshot = currentSnapshot;
        }

        await handleDeleteNode(currentCanvasId, { recordHistory: false, silent: true });
      },
      redo: async () => {
        await createNodeFromHistorySnapshot(latestSnapshot, {
          focusScale: 1.03,
          select: true,
          startEditing: false,
        });
      },
    });

    toast.success(text.canvas.workspace.blockPasteSuccess);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTextInput =
        Boolean(target?.closest('input, textarea, select, [contenteditable="true"]')) || editingNodeId !== null;
      const modifierPressed = event.metaKey || event.ctrlKey;

      if (modifierPressed && event.key.toLowerCase() === 'c' && selectedNodeId && !isTextInput) {
        event.preventDefault();
        handleCopySelectedNode();
        return;
      }

      if (modifierPressed && event.key.toLowerCase() === 'a' && !isTextInput) {
        event.preventDefault();
        const allNodeIds = nodes.map((node) => node.id);
        if (!allNodeIds.length) {
          return;
        }

        setSelectedNodeIds(allNodeIds);
        setSelectedNodeId(allNodeIds[0] ?? null);
        return;
      }

      if (modifierPressed && event.key.toLowerCase() === 'v' && !isTextInput) {
        event.preventDefault();
        void handlePasteClipboardNode();
        return;
      }

      if (modifierPressed && event.key.toLowerCase() === 'z' && !isTextInput) {
        event.preventDefault();
        if (event.shiftKey) {
          void runRedo();
          return;
        }

        void runUndo();
        return;
      }

      if (modifierPressed && event.key.toLowerCase() === 'y' && !isTextInput) {
        event.preventDefault();
        void runRedo();
        return;
      }

      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedNodeIds.length && !isTextInput) {
        event.preventDefault();
        void handleDeleteSelectedNodes(selectedNodeIds);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [editingNodeId, nodes, selectedNodeId, selectedNodeIds]);

  const executeAgentAction = async (
    action: CanvasAgentAction,
    index: number,
    plannedPosition?: { x: number; y: number },
  ) => {
    const explicitPosition =
      'x' in action && action.x !== undefined && action.y !== undefined
        ? { x: action.x, y: action.y }
        : undefined;
    const fallbackPosition = plannedPosition ?? explicitPosition ?? getSpawnPosition(index);

    switch (action.type) {
      case 'create_folder': {
        const folder = await createCollection(action.title, action.color);
        return { createdNodeId: null, createdCollectionId: folder.id };
      }
      case 'create_note': {
        const created = await createNote({
          content: action.content ?? '',
          folderId: action.folderId ?? undefined,
          position: fallbackPosition,
          title: action.title,
        });
        return { createdNodeId: created.id, createdCollectionId: null };
      }
      case 'create_task': {
        const created = await createTask({
          description: action.description ?? '',
          folderId: action.folderId ?? undefined,
          position: fallbackPosition,
          priority: action.priority,
          title: action.title,
        });
        return { createdNodeId: created.id, createdCollectionId: null };
      }
      case 'create_ai_result': {
        const created = await createCanvasOnlyItem({
          content: action.content ?? '',
          height: 220,
          position: fallbackPosition,
          title: action.title,
          type: 'ai_result',
          width: 340,
        });
        return { createdNodeId: created.id, createdCollectionId: null };
      }
      case 'create_board': {
        const created = await createCanvasOnlyItem({
          content: action.content ?? '',
          height: 260,
          position: fallbackPosition,
          title: action.title,
          type: 'board',
          width: 360,
        });
        return { createdNodeId: created.id, createdCollectionId: null };
      }
      case 'create_text': {
        const created = await createCanvasOnlyItem({
          content: action.content ?? '',
          height: action.variant === 'h1' ? 120 : 180,
          meta: {
            variant: action.variant ?? 'body',
          },
          position: fallbackPosition,
          title: action.title,
          type: 'text',
          width: action.variant === 'h1' ? 560 : 420,
        });
        return { createdNodeId: created.id, createdCollectionId: null };
      }
      case 'move_node': {
        setPositionDrafts((current) => ({
          ...current,
          [action.nodeId]: { x: action.x, y: action.y },
        }));
        await canvasItemMutations.updateItem.mutateAsync({
          itemId: action.nodeId,
          values: {
            position_x: action.x,
            position_y: action.y,
          },
        });
        return { createdNodeId: null, createdCollectionId: null };
      }
      case 'focus_nodes': {
        focusNodes(action.nodeIds, action.scale);
        return { createdNodeId: null, createdCollectionId: null };
      }
    }
  };

  const handlePromptSubmit = async () => {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt || !workspaceId || !activeThreadId) {
      return;
    }

    if (!assistantRuntime.isConfigured) {
      toast.error(assistantRuntime.statusMessage);
      return;
    }

    if (!allowedNodeTypes.length) {
      toast.error(text.canvas.assistant.enableAtLeastOneType);
      return;
    }

    if (isAssistantCoolingDown) {
      toast.error(text.canvas.workspace.freeTierCooldown(cooldownRemainingSeconds));
      return;
    }

    setIsRunning(true);
    setAssistantDockCollapsed(false);
    let didReceiveAssistantResponse = false;

    try {
      const currentMessages: CanvasChatMessage[] = [
        ...chatMessages.map((message) => ({
          content: message.content,
          createdAt: message.created_at,
          id: message.id,
          role: message.role === 'tool' ? 'system' : message.role,
        })),
        createMessage('user', trimmedPrompt),
      ];

      const response = await runCanvasAgent({
        allowedNodeTypes,
        messages: currentMessages,
        nodes,
        pinnedContextIds: chatPins.map((pin) => pin.entity_id),
        prompt: trimmedPrompt,
        projectId: workspaceId,
        selectedNodeId,
        threadId: activeThreadId,
        viewport,
      });
      didReceiveAssistantResponse = true;
      setPrompt('');

      const playbackSteps =
        response.playbackSteps && response.playbackSteps.length
          ? response.playbackSteps
              .filter((step) => isPlaybackStepAllowed(step, allowedNodeTypes))
          : response.actions
              .map(actionToPlaybackStep)
              .filter((step): step is CanvasPlaybackStep => Boolean(step))
              .filter((step) => isPlaybackStepAllowed(step, allowedNodeTypes));
      const fallbackActions =
        response.playbackSteps && response.playbackSteps.length
          ? response.actions.filter((action) => !isAutoLayoutCanvasAction(action))
          : response.actions.filter(
              (action) => actionToPlaybackStep(action) === null && isCanvasActionAllowed(action, allowedNodeTypes),
            );
      const toolNames = new Set((response.executedTools ?? []).map((tool) => tool.name));

      const playbackResult = await playPlaybackSteps(playbackSteps);
      const createdPlaybackEntries = playbackResult.entries;
      const createdNodeIds = createdPlaybackEntries.map((entry) => entry.nodeId);

      const plannedAgentPositions = planAgentActionPositions(fallbackActions);

      for (const [index, action] of fallbackActions.entries()) {
        const plannedPosition = plannedAgentPositions.get(index);
        if (plannedPosition && isAutoLayoutCanvasAction(action)) {
          focusCanvasDraftPosition(plannedPosition, estimateAgentActionSize(action));
          await sleep(Math.max(120, AI_STEP_DELAY_MS - 40));
        }

        const result = await executeAgentAction(action, index, plannedPosition);
        if (result.createdNodeId) {
          createdNodeIds.push(result.createdNodeId);
          setSelectedNodeId(result.createdNodeId);
          setSelectedNodeIds([result.createdNodeId]);
          setSelectedCollectionId(null);
          setEditingNodeId(null);
          markAiTouchedNodes([result.createdNodeId]);
          focusNodes([result.createdNodeId], 1.03);
          await sleep(AI_STEP_DELAY_MS);
        }
      }

      if (assistantAutoConnect && playbackResult.completed && createdPlaybackEntries.length > 1) {
        await autoConnectPlaybackEntries(createdPlaybackEntries);
      }

      if (createdNodeIds.length && !fallbackActions.some((action) => action.type === 'focus_nodes')) {
        focusNodes(createdNodeIds);
      }

      if (toolNames.size) {
        await Promise.all([
          canvasConnectionsQuery.refetch(),
          canvasItemsQuery.refetch(),
          chatPinsQuery.refetch(),
          chatThreadsQuery.refetch(),
          foldersQuery.refetch(),
          notesQuery.refetch(),
          projectOverviewQuery.refetch(),
          tasksQuery.refetch(),
        ]);
      }

      await projectAssistantMutations.createMessage.mutateAsync({
        content: trimmedPrompt,
        project_id: workspaceId,
        role: 'user',
        thread_id: activeThreadId,
        tool_calls: [],
        tool_results: [],
      });

      await promptMutations.createPrompt.mutateAsync({
        prompt_text: trimmedPrompt,
        target_item_ids: selectedNodeId ? [selectedNodeId] : [],
        workspace_id: workspaceId,
      });

      if (activeThread) {
        await projectAssistantMutations.updateThread.mutateAsync({
          threadId: activeThreadId,
          values: {
            last_active_at: new Date().toISOString(),
            summary: response.threadSummary ?? activeThread?.summary ?? '',
          },
        });
      }

      await projectAssistantMutations.createMessage.mutateAsync({
        content: response.message,
        project_id: workspaceId,
        role: 'assistant',
        thread_id: activeThreadId,
        tool_calls: toSerializableJson(response.executedTools ?? []),
        tool_results: toSerializableJson(response.executedTools ?? []),
      });
    } catch (error) {
      if (error instanceof CanvasAgentRateLimitError) {
        const parsedRetryAt = Date.parse(error.retryAt);
        const cooldownUntil = Number.isNaN(parsedRetryAt)
          ? Date.now() + error.retryAfterMs
          : parsedRetryAt;

        setAssistantCooldownUntil(cooldownUntil);
        toast.error(
          text.canvas.workspace.retryWithProviderMessage(
            error.providerMessage,
            Math.max(1, Math.ceil(error.retryAfterMs / 1000)),
          ),
        );
        return;
      }

      const message = error instanceof Error ? error.message : text.canvas.workspace.assistantRequestFailed;
      toast.error(message);

      if (!didReceiveAssistantResponse) {
        await projectAssistantMutations.createMessage.mutateAsync({
          content: message,
          project_id: workspaceId,
          role: 'assistant',
          thread_id: activeThreadId,
          tool_calls: toSerializableJson([]),
          tool_results: toSerializableJson([]),
        });
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleCreateBoard = () => {
    void createCanvasOnlyItem({
      content: '',
      height: 260,
      title: text.canvas.workspace.createBoard,
      type: 'board',
      width: 360,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'The board could not be created.';
      toast.error(message);
    });
  };

  const handleCreateCollectionRequest = () => {
    void createCollection().catch((error) => {
      const message = error instanceof Error ? error.message : 'The collection could not be created.';
      toast.error(message);
    });
  };

  const handleCreateHeading = () => {
    void createCanvasOnlyItem({
      content: '',
      height: 120,
      meta: { variant: 'h1' },
      title: text.canvas.workspace.newHeadingTitle,
      type: 'text',
      width: 560,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'The heading could not be created.';
      toast.error(message);
    });
  };

  const handleCreateNoteRequest = () => {
    void createNote({
      folderId: selectedCollectionId ?? defaultFolderId ?? undefined,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'The note could not be created.';
      toast.error(message);
    });
  };

  const handleCreateTaskRequest = () => {
    void createTask({
      folderId: selectedCollectionId ?? defaultFolderId ?? undefined,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'The task could not be created.';
      toast.error(message);
    });
  };

  const handleCreateText = () => {
    void createCanvasOnlyItem({
      content: '',
      height: 180,
      meta: { variant: 'body' },
      title: text.canvas.workspace.textBlockTitle,
      type: 'text',
      width: 420,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : text.canvas.workspace.textBlockCreateFailed;
      toast.error(message);
    });
  };

  const contextMenuItems: CanvasContextMenuItem[] = (() => {
    if (!contextMenu) {
      return [];
    }

    if (contextMenu.kind === 'node') {
      const node = nodesById.get(contextMenu.nodeId);
      if (!node) {
        return [];
      }

      const label = formatCanvasKindLower(node.kind);
      return [
        {
          description: text.canvas.workspace.deleteNodeDescription(label),
          icon: Trash2,
          label: text.canvas.workspace.deleteNode(label),
          onSelect: () => {
            void handleDeleteNode(contextMenu.nodeId);
          },
          tone: 'danger',
        },
      ];
    }

    if (contextMenu.kind === 'connection') {
      return [
        {
          description: text.canvas.workspace.deleteConnectionDescription,
          icon: Trash2,
          label: text.canvas.workspace.deleteConnection,
          onSelect: () => {
            void handleDeleteConnection(contextMenu.connectionId);
          },
          tone: 'danger',
        },
      ];
    }

    if (contextMenu.kind === 'collection') {
      const fallbackFolder = folders.find((folder) => folder.id !== contextMenu.collectionId);
      return [
        {
          description: fallbackFolder
            ? text.canvas.workspace.deleteCollectionMoveDescription(fallbackFolder.title)
            : text.canvas.workspace.deleteCollectionDescription,
          icon: Trash2,
          label: text.canvas.workspace.deleteCollection,
          onSelect: () => {
            void handleDeleteCollection(contextMenu.collectionId);
          },
          tone: 'danger',
        },
      ];
    }

    if (contextMenu.kind === 'workspace') {
      return [
        {
          description: 'Rename this project tab.',
          icon: PenSquare,
          label: 'Rename workspace',
          onSelect: () => {
            handleRenameWorkspace(contextMenu.workspaceId);
          },
        },
        {
          description: text.canvas.workspace.deleteWorkspaceDescription,
          icon: Trash2,
          label: text.canvas.workspace.deleteWorkspace,
          onSelect: () => {
            requestDeleteWorkspace(contextMenu.workspaceId);
          },
          tone: 'danger',
        },
      ];
    }

    return [
      {
        description: text.canvas.workspace.newNoteDescription,
        icon: FilePlus2,
        label: text.canvas.workspace.createNote,
        onSelect: handleCreateNoteRequest,
      },
      {
        description: text.canvas.workspace.newTaskDescription,
        icon: SquareCheckBig,
        label: text.canvas.workspace.createTask,
        onSelect: handleCreateTaskRequest,
      },
      {
        description: text.canvas.workspace.newHeadingDescription,
        icon: Sparkles,
        label: text.canvas.workspace.createHeading,
        onSelect: handleCreateHeading,
      },
      {
        description: text.canvas.workspace.newTextDescription,
        icon: Type,
        label: text.canvas.workspace.createText,
        onSelect: handleCreateText,
      },
      {
        description: text.canvas.workspace.newBoardDescription,
        icon: Columns3,
        label: text.canvas.workspace.createBoard,
        onSelect: handleCreateBoard,
      },
      {
        description: text.canvas.workspace.newCollectionDescription,
        icon: FolderPlus,
        label: text.canvas.workspace.createCollection,
        onSelect: handleCreateCollectionRequest,
      },
    ];
  })();

  const activeWorkspaceTitle = activeWorkspace?.title?.trim() || text.canvas.workspace.researchCanvas;

  const isLoading =
    workspaceQuery.isLoading ||
    workspacesQuery.isLoading ||
    canvasItemsQuery.isLoading ||
    canvasConnectionsQuery.isLoading ||
    chatMessagesQuery.isLoading ||
    chatPinsQuery.isLoading ||
    chatThreadsQuery.isLoading ||
    foldersQuery.isLoading ||
    notesQuery.isLoading ||
    projectOverviewQuery.isLoading ||
    tasksQuery.isLoading;

  if (!user) {
    return null;
  }

  return (
    <div
      className="sf-canvas-shell relative h-screen w-screen overflow-hidden"
      onPointerDownCapture={(event) => {
        if (!editingNodeId) {
          return;
        }

        const target = event.target as HTMLElement | null;
        const currentEditingNode = target?.closest<HTMLElement>(`[data-canvas-node-id="${editingNodeId}"]`);
        if (currentEditingNode) {
          return;
        }

        setEditingNodeId(null);
      }}
      onPointerDown={() => setContextMenu(null)}
    >
      <CanvasBoard
        aiTouchedNodeIds={aiTouchedNodeIds}
        animateViewport={animateViewport}
        connectionDraftStartId={connectionDraftStartId}
        connections={connections}
        draftNode={aiDraftNode}
        editingNodeId={editingNodeId}
        mentionableNodes={mentionableNodes}
        nodes={nodes}
        onCanvasContextMenu={(payload) => {
          setConnectionDraftStartId(null);
          setContextMenu({
            ...payload,
            kind: 'canvas',
          });
        }}
        onCommitEdit={handleCommitEdit}
        onCommitNode={(nodeIds) => void handleCommitSelectedNodes(nodeIds)}
        onConnectionContextMenu={(payload) => {
          setConnectionDraftStartId(null);
          setContextMenu({
            clientX: payload.clientX,
            clientY: payload.clientY,
            connectionId: payload.connectionId,
            kind: 'connection',
          });
        }}
        onDragNode={(nodeIds, delta) => {
          setPositionDrafts((current) => ({
            ...current,
            ...Object.fromEntries(
              nodeIds.map((nodeId) => {
                const existingDraft = current[nodeId];
                const node = nodesById.get(nodeId);
                const baseX = existingDraft?.x ?? node?.x ?? 0;
                const baseY = existingDraft?.y ?? node?.y ?? 0;
                return [
                  nodeId,
                  {
                    x: baseX + delta.x,
                    y: baseY + delta.y,
                  },
                ];
              }),
            ),
          }));
        }}
        onNavigateToMention={handleNavigateToMention}
        onNodeContextMenu={(payload) => {
          setSelectedNodeId(payload.nodeId);
          setSelectedNodeIds([payload.nodeId]);
          setSelectedCollectionId(null);
          setConnectionDraftStartId(null);
          setContextMenu({
            clientX: payload.clientX,
            clientY: payload.clientY,
            kind: 'node',
            nodeId: payload.nodeId,
          });
        }}
        onSelectNode={handleSelectNode}
        onSelectNodes={handleSelectNodes}
        onStartEdit={(nodeId) => {
          setSelectedNodeId(nodeId);
          setSelectedNodeIds([nodeId]);
          setSelectedCollectionId(null);
          setConnectionDraftStartId(null);
          setEditingNodeId(nodeId);
        }}
        onStartConnect={(nodeId) => {
          setSelectedNodeId(nodeId);
          setSelectedNodeIds([nodeId]);
          setEditingNodeId(null);
          setConnectionDraftStartId((current) => (current === nodeId ? null : nodeId));
        }}
        onViewportChange={(nextViewport) => {
          if (viewportAnimationTimeoutRef.current) {
            window.clearTimeout(viewportAnimationTimeoutRef.current);
          }
          setAnimateViewport(false);
          setViewport(nextViewport);
        }}
        selectedNodeId={selectedNodeId}
        selectedNodeIds={selectedNodeIds}
        viewport={viewport}
      />

      <CanvasFilesystemPanel
        activeWorkspaceId={workspaceId ?? null}
        activeWorkspaceTitle={activeWorkspaceTitle}
        collapsed={sidebarCollapsed}
        collections={collections}
        noteNodes={noteNodes}
        onCollectionContextMenu={(collectionId, position) => {
          setSelectedCollectionId(collectionId);
          setConnectionDraftStartId(null);
          setEditingNodeId(null);
          setContextMenu({
            clientX: position.x,
            clientY: position.y,
            collectionId,
            kind: 'collection',
          });
        }}
        onMoveNodeToCollection={(nodeId, collectionId) => {
          void handleMoveNodeToCollection(nodeId, collectionId);
        }}
        onCreateCollection={handleCreateCollectionRequest}
        onCreateHeading={handleCreateHeading}
        onCreateNote={handleCreateNoteRequest}
        onCreateTask={handleCreateTaskRequest}
        onCreateText={handleCreateText}
        onCreateWorkspace={() => {
          void handleCreateWorkspace().catch((error) => {
            const message = error instanceof Error ? error.message : 'The canvas tab could not be created.';
            toast.error(message);
          });
        }}
        onNodeContextMenu={(nodeId, position) => {
          setSelectedNodeId(nodeId);
          setSelectedNodeIds([nodeId]);
          setSelectedCollectionId(null);
          setConnectionDraftStartId(null);
          setEditingNodeId(null);
          setContextMenu({
            clientX: position.x,
            clientY: position.y,
            kind: 'node',
            nodeId,
          });
        }}
        onOpenSettings={() => {
          navigate('/settings');
        }}
        onWorkspaceContextMenu={(workspaceIdToOpen, position) => {
          setContextMenu({
            clientX: position.x,
            clientY: position.y,
            kind: 'workspace',
            workspaceId: workspaceIdToOpen,
          });
        }}
        onRenameCollection={(collectionId, nextTitle) => {
          void handleRenameCollection(collectionId, nextTitle);
        }}
        onUpdateCollectionColor={(collectionId, nextColor) => {
          void handleUpdateCollectionColor(collectionId, nextColor);
        }}
        onSelectCollection={focusCollection}
        onSelectNode={(nodeId) => {
          handleSelectNode(nodeId);
          focusNodes([nodeId], 1.04);
        }}
        onSelectWorkspace={(nextWorkspaceId) => {
          handleSelectWorkspaceTab(nextWorkspaceId);
        }}
        onToggleCollapse={() => {
          setSidebarCollapsed((current) => !current);
        }}
        onRenameWorkspace={(workspaceIdToRename) => {
          handleRenameWorkspace(workspaceIdToRename);
        }}
        selectedCollectionId={selectedCollectionId}
        selectedNodeId={selectedNodeId}
        taskNodes={taskNodes}
        textNodes={textNodes}
        workspaces={workspaceList}
      />

      {workspaceRenameTarget ? (
        <div className="fixed inset-0 z-[140] flex items-center justify-center px-4 py-6">
          <button
            type="button"
            aria-label="Close workspace rename dialog"
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setWorkspaceRenameTarget(null)}
          />
          <div className="sf-canvas-panel relative z-[141] w-full max-w-[420px] rounded-[24px] border border-white/[0.08] bg-[color:var(--sf-panel)] p-5 shadow-[0_28px_120px_-40px_rgba(0,0,0,0.65)]">
            <div>
              <h3 className="text-[1.05rem] font-semibold tracking-tight text-foreground">Rename workspace</h3>
              <p className="mt-2 text-sm leading-6 text-muted">Choose a clearer project name for this workspace.</p>
            </div>

            <label className="mt-4 grid gap-2.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-muted">Workspace name</span>
              <input
                ref={workspaceRenameInputRef}
                value={workspaceRenameTarget.draft}
                onChange={(event) =>
                  setWorkspaceRenameTarget((current) =>
                    current
                      ? {
                          ...current,
                          draft: event.target.value,
                        }
                      : current,
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleConfirmWorkspaceRename();
                  }

                  if (event.key === 'Escape') {
                    event.preventDefault();
                    setWorkspaceRenameTarget(null);
                  }
                }}
                className="sf-canvas-input h-12 rounded-[18px] px-4 text-sm sf-allow-select"
              />
            </label>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setWorkspaceRenameTarget(null)}
                className="inline-flex items-center justify-center rounded-[12px] border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-white/[0.14] hover:bg-white/[0.06]"
              >
                {text.common.close}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmWorkspaceRename()}
                className="inline-flex items-center justify-center rounded-[12px] border border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] px-3.5 py-2 text-sm font-semibold text-foreground transition hover:brightness-[1.04]"
              >
                Save workspace
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(workspaceDeleteTarget)}
        title={text.canvas.workspace.deleteWorkspace}
        description={workspaceDeleteTarget ? text.canvas.workspace.workspaceDeleteConfirm(workspaceDeleteTarget.title) : ''}
        confirmLabel={text.canvas.workspace.deleteWorkspace}
        cancelLabel={text.common.close}
        tone="danger"
        onCancel={() => setWorkspaceDeleteTarget(null)}
        onConfirm={() => void handleDeleteWorkspace()}
      />

      <CanvasSearchBar
        onChange={setSearchQuery}
        onSelect={handleSearchSelect}
        query={searchQuery}
        results={searchResults}
      />

      <CanvasAssistantPanel
        activeThreadId={activeThreadId}
        allowedNodeTypes={allowedNodeTypes}
        autoConnectEnabled={assistantAutoConnect}
        cooldownRemainingSeconds={cooldownRemainingSeconds}
        isDockCollapsed={assistantDockCollapsed}
        isExpanded={assistantExpanded}
        isCoolingDown={isAssistantCoolingDown}
        isPlaybackActive={isAiPlaybackActive}
        isReady={assistantRuntime.isConfigured}
        isRunning={isRunning}
        messages={chatMessages}
        onCancelPlayback={cancelAiPlayback}
        prompt={prompt}
        threads={chatThreads}
        onToggleAllowedNodeType={toggleAllowedNodeType}
        onCreateThread={() => {
          void handleCreateThread().catch((error) => {
            const message = error instanceof Error ? error.message : 'The chat thread could not be created.';
            toast.error(message);
          });
        }}
        onPromptChange={setPrompt}
        onRenameThread={(threadId) => {
          void handleRenameThread(threadId).catch((error) => {
            const message = error instanceof Error ? error.message : 'The chat thread could not be renamed.';
            toast.error(message);
          });
        }}
        onSelectThread={setActiveThreadId}
        onSubmit={() => void handlePromptSubmit()}
        onToggleAutoConnect={() => {
          setAssistantAutoConnect((current) => !current);
        }}
        onToggleDock={() => {
          setAssistantDockCollapsed((current) => !current);
        }}
        onToggleExpanded={() => {
          setAssistantExpanded((current) => !current);
        }}
      />

      {connectionDraftStartId ? (
        <div className="sf-canvas-panel absolute right-6 top-5 z-30 flex items-center gap-3 rounded-full px-4 py-2.5 text-sm">
          <Link2 className="h-4 w-4 text-sky-300" />
          <span className="text-foreground">
            {text.canvas.workspace.connectingFrom(
              nodesById.get(connectionDraftStartId)?.title || text.canvas.workspace.selectedBlock,
            )}
          </span>
          <span className="text-muted">{text.canvas.workspace.clickAnotherBlock}</span>
          <button
            type="button"
            onClick={() => setConnectionDraftStartId(null)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-muted transition hover:text-foreground"
            title={text.canvas.workspace.cancelConnection}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <CanvasZoomDock
        onReset={() => animateViewportTo(INITIAL_VIEWPORT)}
        onZoomIn={() =>
          setViewport((current) => ({
            ...current,
            scale: clampScale(current.scale + 0.1),
          }))
        }
        onZoomOut={() =>
          setViewport((current) => ({
            ...current,
            scale: clampScale(current.scale - 0.1),
          }))
        }
        zoom={viewport.scale}
      />

      <CanvasContextMenu
        items={contextMenuItems}
        onClose={() => setContextMenu(null)}
        position={
          contextMenu
            ? {
                x: contextMenu.clientX,
                y: contextMenu.clientY,
              }
            : null
        }
      />

      {isLoading ? (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
          <div className="sf-canvas-panel-soft rounded-full px-4 py-2 text-sm text-muted">
            {text.canvas.workspace.loadingWorkspace}
          </div>
        </div>
      ) : null}
    </div>
  );
};


