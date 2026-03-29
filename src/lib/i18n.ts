import { usePreferencesStore } from '@/store/preferences-store';
import type { AppLocale, TaskStatus } from '@/types/domain';

type CanvasKind = 'ai_result' | 'board' | 'folder' | 'note' | 'task' | 'text';

const englishTranslations = {
  common: {
    back: 'Back',
    close: 'Close',
    english: 'English',
    german: 'German',
    language: 'Language',
    searchPlaceholder: 'Search...',
    settings: 'Settings',
  },
  layout: {
    desktopStudyWorkspace: 'Desktop study workspace',
    workspace: 'Workspace',
  },
  settings: {
    accent: 'Accent',
    accentOptions: {
      amber: 'Amber',
      blue: 'Blue',
      green: 'Green',
      rose: 'Rose',
    },
    activeRewardsTheme: 'Active rewards theme',
    appearanceDescription:
      'Theme mode and accent are stored locally in the desktop client.',
    appearanceTitle: 'Appearance',
    dbDescription: 'Projects, canvas, notes, tasks and chat are stored locally as SQLite.',
    dbLocalNote:
      'infinityNotes runs locally as an open-source desktop app. Cloud import, email and account setup were removed from settings.',
    dbPath: 'Storage path',
    dbTitle: 'Local database',
    displayName: 'Display name',
    displayNamePlaceholder: 'infinityNotes',
    instantApply:
      'Changes to theme mode and accent apply immediately. infinityNotes stays local, offline-first and usable without any account requirement.',
    languageDescription: 'infinityNotes currently uses an English-only interface.',
    loadingPath: 'Loading...',
    localProfileDescription:
      'infinityNotes runs locally on your computer. No sign-in, no email and no cloud requirement.',
    localProfileHint:
      'This name is optional and only visible locally. If you leave it empty, infinityNotes uses the default local app name.',
    localProfileTitle: 'Local profile',
    saveName: 'Save name',
    savedName: 'Local name saved.',
    saveNameError: 'Local name could not be saved.',
    subtitle: 'Local desktop settings for name, appearance and SQLite storage.',
    themeMode: 'Theme mode',
    themeModeOptions: {
      dark: 'Dark',
      light: 'Light',
      system: 'System',
    },
    title: 'Settings',
  },
  canvas: {
    assistant: {
      aiBuilding: 'AI building...',
      allowedBlocks: 'Build with',
      allowedBlocksDescription: 'Choose which block types the AI is allowed to create.',
      askGemini: 'Ask Gemini...',
      cancelBuild: 'Cancel build',
      creationSettings: 'Creation settings',
      configure: 'Configure the orchestrator URL and Gemini key to use AI.',
      enableAtLeastOneType: 'Enable at least one block type for AI creation.',
      nodeTypes: {
        heading: 'Headings',
        note: 'Notes',
        task: 'Tasks',
        text: 'Text blocks',
      },
      hideChat: 'Hide chat',
      hidePrompt: 'Hide prompt',
      legacyReady:
        'Connected through a legacy AI endpoint. This bypasses the local Gemini orchestrator flow.',
      newThread: 'New thread',
      noChatYet: 'No chat yet.',
      orchestratorReady:
        'Connected through the local Gemini orchestrator. Prompts stay project-aware and use function calling.',
      prompt: 'Prompt',
      retryIn: (seconds: number) => `Retry in ${seconds}s.`,
      roleAssistant: 'AI',
      roleSystem: 'System',
      roleTool: 'Tool',
      roleUser: 'You',
      sendPrompt: 'Send prompt',
      setupRequired:
        'Add your local orchestrator URL and Gemini API key in onboarding or Settings.',
      showChat: 'Show chat',
      showPrompt: 'Show prompt',
    },
    emptyState: 'Right click anywhere to create your first block',
    filesystem: {
      addCollection: 'Add collection',
      addHeading: 'Add heading',
      addNote: 'Add note',
      addTask: 'Add task',
      addTextBlock: 'Add text block',
      autoSavedInfinityCanvas: 'Auto-saved infinity canvas',
      canvasBlock: 'Canvas block',
      changeCollectionColor: 'Change collection color',
      collectionSummary: (notes: number, tasks: number) =>
        `${notes} ${notes === 1 ? 'note' : 'notes'} · ${tasks} ${
          tasks === 1 ? 'task' : 'tasks'
        }`,
      collections: 'Collections',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      heading: 'Heading',
      newCanvasTab: 'Create new canvas tab',
      noCollectionsYet: 'No collections yet.',
      noNotesYet: 'No notes yet.',
      noTasksYet: 'No tasks yet.',
      noTextBlocksYet: 'No text blocks yet.',
      notes: 'Notes',
      openSettings: 'Open settings',
      renameCanvasTab: 'Rename canvas tab',
      setCollectionColor: (color: string) => `Set collection color ${color}`,
      taskItem: 'Task',
      tasks: 'Tasks',
      text: 'Text',
      untitledNote: 'Untitled note',
      untitledTask: 'Untitled task',
      untitledText: 'Untitled text',
      workspaceFiles: 'Workspace files',
    },
    item: {
      connect: 'Connect',
      emptyBlock: 'Empty block',
      genericTitlePlaceholder: (label: string) => `${label} title`,
      heading: 'Heading',
      labels: {
        ai_result: 'AI result',
        board: 'Planner',
        folder: 'Collection',
        note: 'Note',
        task: 'Task',
        text: 'Text',
      } satisfies Record<CanvasKind, string>,
      link: 'Link',
      linking: 'Linking…',
      mention: 'Mention',
      notePlaceholder: 'Note title',
      optionalSupportingText: 'Optional supporting text',
      taskPlaceholder: 'Task title',
      taskWritePlaceholder: 'Describe the task, subtasks, or plan',
      textBlock: 'Text block',
      textPlaceholder: 'Text block',
      writeFreely: 'Write freely on the canvas',
      writeSupportingText: 'Write your content',
    },
    search: {
      collection: 'Collection',
      item: 'Item',
      noResults: 'No results found.',
      placeholder: 'Search canvas',
    },
    taskStatus: {
      done: 'Done',
      in_progress: 'In progress',
      open: 'Open',
    } satisfies Record<TaskStatus, string>,
    workspace: {
      addFolderInTree: 'Add a collection in the left workspace tree.',
      addFreeformText: 'Add freeform text to the board.',
      addTaskBlock: 'Add a task block for planning.',
      assistantRequestFailed: 'The assistant request failed.',
      blockCopied: 'Block copied.',
      blockDeleted: 'Block deleted.',
      blockDeleteFailed: 'The block could not be deleted.',
      blockMoveFailed: 'The block could not be moved to this collection.',
      blockPasteSuccess: 'Block pasted.',
      blockPositionSaveFailed: 'The block position could not be saved.',
      blockSaveFailed: 'The block could not be saved.',
      blocksAlreadyConnected: 'These blocks are already connected.',
      blocksDeleted: (count: number) => `${count} blocks deleted.`,
      boardCreateFailed: 'The board could not be created.',
      cancelConnection: 'Cancel connection',
      canvasSyncFailed: 'Canvas items could not be synchronized.',
      canvasTabBaseTitle: 'New canvas',
      canvasTabCreateFailed: 'The canvas tab could not be created.',
      canvasTabCreated: 'Canvas tab created.',
      canvasTabRenameFailed: 'The canvas tab could not be renamed.',
      canvasTabRenamed: 'Canvas tab renamed.',
      chatThreadCreateFailed: 'The chat thread could not be created.',
      chatThreadRenameFailed: 'The chat thread could not be renamed.',
      clickAnotherBlock: 'Click another block to link it.',
      collectionColorUpdateFailed: 'The collection color could not be updated.',
      collectionCreateFailed: 'The collection could not be created.',
      collectionDeleted: (title: string) => `Collection deleted. Content moved to ${title}.`,
      collectionDeleteFailed: 'The collection could not be deleted.',
      collectionMustRemain: 'At least one collection must remain.',
      collectionNoBlocksYet: 'This collection has no canvas blocks yet.',
      collectionRenamed: 'Collection renamed.',
      collectionRenameFailed: 'The collection could not be renamed.',
      connectingFrom: (title: string) => `Connecting from ${title}`,
      connectionCreateFailed: 'The connection could not be created.',
      connectionCreated: 'Connection created.',
      connectionDeleteFailed: 'The connection could not be deleted.',
      connectionDeleted: 'Connection deleted.',
      createBoard: 'New board',
      createCollection: 'New collection',
      createHeading: 'New heading',
      createNote: 'New note',
      createTask: 'New task',
      createText: 'New text block',
      defaultCollection: 'Inbox',
      deleteCollection: 'Delete collection',
      deleteCollectionDescription: 'Delete this collection.',
      deleteCollectionMoveDescription: (title: string) =>
        `Delete this collection and move its notes and tasks to ${title}.`,
      deleteConnection: 'Delete connection',
      deleteConnectionDescription: 'Remove the link between these two blocks.',
      deleteNode: (label: string) => `Delete ${label}`,
      deleteNodeDescription: (label: string) =>
        `Remove this ${label} from the canvas and workspace.`,
      deleteWorkspace: 'Delete workspace',
      deleteWorkspaceDescription:
        'Delete this entire workspace, its chats, canvas blocks, notes, tasks, and project data.',
      freeTierCooldown: (seconds: number) =>
        `Gemini free-tier cooldown active. Retry in ${seconds}s.`,
      headingCreateFailed: 'The heading could not be created.',
      kindLabel: {
        ai_result: 'ai result',
        board: 'board',
        folder: 'collection',
        note: 'note',
        task: 'task',
        text: 'text block',
      } satisfies Record<CanvasKind, string>,
      loadingWorkspace: 'Loading canvas workspace...',
      movedToCollection: (title: string) => `Moved to ${title}.`,
      newBoardDescription: 'Start a project plan or mini board.',
      newCollectionDescription: 'Add a collection in the left workspace tree.',
      newHeadingDescription: 'Drop a big H1 style text marker.',
      newHeadingTitle: 'New heading',
      newNoteDescription: 'Create a note card on the canvas.',
      newTaskDescription: 'Add a task block for planning.',
      newTextDescription: 'Add freeform text to the board.',
      noteCreateFailed: 'The note could not be created.',
      onlyNotesAndTasksCanBeGrouped:
        'Only notes and tasks can be assigned to collections.',
      projectNotReady: 'Project is not ready.',
      redoFailed: 'Redo failed.',
      renameCanvasTabPrompt: 'Rename canvas tab',
      renameChatThreadPrompt: 'Rename chat thread',
      researchCanvas: 'Research Canvas',
      workspaceDeleteConfirm: (title: string) =>
        `Delete "${title}" and permanently remove its chats, canvas data, notes, tasks, and project history? This cannot be undone.`,
      workspaceDeleteFailed: 'The workspace could not be deleted.',
      workspaceDeleted: (title: string) => `Workspace deleted: ${title}.`,
      retryWithProviderMessage: (message: string, seconds: number) =>
        `${message} Retry in ${seconds}s.`,
      searchCollectionSubtitle: (notes: number, tasks: number) =>
        `${notes} ${notes === 1 ? 'note' : 'notes'} · ${tasks} ${
          tasks === 1 ? 'task' : 'tasks'
        }`,
      searchItemSubtitle: (kind: string, preview: string) => `${kind} · ${preview}`,
      selectedBlock: 'selected block',
      singleBlockDeleted: 'Block deleted.',
      taskCreateFailed: 'The task could not be created.',
      textBlockCreateFailed: 'The text block could not be created.',
      textBlockTitle: 'Text block',
      undoFailed: 'Undo failed.',
      untitled: (kind: string) => `Untitled ${kind}`,
      workspaceNotReady: 'Workspace is not ready.',
    },
    zoom: {
      center: 'Center canvas',
      in: 'Zoom in',
      out: 'Zoom out',
    },
  },
} as const;

export type TranslationTree = typeof englishTranslations;

export const getTranslations = (locale: AppLocale) => {
  void locale;
  return englishTranslations;
};

export const getCurrentTranslations = () => englishTranslations;

export const getLocaleTag = (locale: AppLocale) => {
  void locale;
  return 'en-US';
};

export const useI18n = () => {
  const setLocaleStore = usePreferencesStore((state) => state.setLocale);
  const text = englishTranslations;

  const setLocale = (locale: AppLocale) => {
    void locale;
    setLocaleStore('en');
  };

  const formatTaskStatus = (status: TaskStatus) => text.canvas.taskStatus[status];
  const formatCanvasKindLabel = (kind: CanvasKind) => text.canvas.item.labels[kind];
  const formatCanvasKindLower = (kind: CanvasKind) => text.canvas.workspace.kindLabel[kind];
  const untitledCanvasNode = (kind: CanvasKind) =>
    text.canvas.workspace.untitled(formatCanvasKindLower(kind));

  return {
    locale: 'en' as AppLocale,
    localeTag: 'en-US',
    setLocale,
    text,
    translations: text,
    untitledCanvasNode,
    formatCanvasKindLabel,
    formatCanvasKindLower,
    formatTaskStatus,
  };
};
