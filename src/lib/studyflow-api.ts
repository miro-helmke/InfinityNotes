import type { LocalAuthUser } from '@/lib/local-db';
import { bootstrapLocalSession, getLocalAppConfig, invokeLocalDb, updateLocalAppConfig } from '@/lib/local-db';
import { isStringArrayJson } from '@/types/domain';
import type { AppConfig, Folder, Note, PointEvent, Profile, RewardTheme, Task } from '@/types/domain';

const normalizeNote = (note: Note): Note => ({
  ...note,
  tags: isStringArrayJson(note.tags) ? note.tags : [],
});

type FolderInsert = Pick<Folder, 'color' | 'parent_id' | 'project_id' | 'title'>;
type FolderUpdate = Partial<FolderInsert>;

type NoteInsert = Pick<Note, 'content' | 'folder_id' | 'is_pinned' | 'project_id' | 'tags' | 'title'>;
type NoteUpdate = Partial<NoteInsert>;

type TaskInsert = Pick<
  Task,
  'description' | 'due_date' | 'folder_id' | 'priority' | 'project_id' | 'status' | 'title'
>;
type TaskUpdate = Partial<TaskInsert>;

type ProfileUpdate = Pick<Profile, 'display_name' | 'username' | 'active_theme'>;

export const authApi = {
  async signIn(...args: [string, string]) {
    void args;
    throw new Error('infinityNotes runs locally. Sign-in is not required.');
  },

  async signUp(
    ...args: [{
      email: string;
      password: string;
      displayName: string;
      username: string;
    }]
  ) {
    void args;
    throw new Error('infinityNotes runs locally. Sign-up is not required.');
  },

  async signOut() {
    return;
  },
};

export const profileApi = {
  async getOrCreate(user: LocalAuthUser) {
    return invokeLocalDb<Profile>('profile.getOrCreate', { userId: user.id });
  },

  async update(userId: string, values: ProfileUpdate) {
    return invokeLocalDb<Profile>('profile.update', { userId, values });
  },
};

export const appConfigApi = {
  async get() {
    return getLocalAppConfig() as Promise<AppConfig>;
  },

  async update(values: {
    gemini_api_key?: string;
    gemini_model?: string;
    gemini_min_request_interval_ms?: number;
    onboarding_seen?: boolean;
    orchestrator_url?: string;
  }) {
    return updateLocalAppConfig(values) as Promise<AppConfig>;
  },
};

export const folderApi = {
  async list(userId: string, projectId: string) {
    return invokeLocalDb<Folder[]>('folders.list', { projectId, userId });
  },

  async create(userId: string, values: FolderInsert) {
    return invokeLocalDb<Folder>('folders.create', { userId, values });
  },

  async update(folderId: string, values: FolderUpdate) {
    return invokeLocalDb<Folder>('folders.update', { folderId, values });
  },

  async delete(folderId: string, fallbackFolderId: string, projectId: string) {
    await invokeLocalDb('folders.delete', { fallbackFolderId, folderId, projectId });
  },
};

export const noteApi = {
  async list(userId: string, projectId: string) {
    const notes = await invokeLocalDb<Note[]>('notes.list', { projectId, userId });
    return notes.map(normalizeNote);
  },

  async get(noteId: string, projectId?: string) {
    return normalizeNote(
      await invokeLocalDb<Note>('notes.get', { noteId, projectId }),
    );
  },

  async create(userId: string, values: NoteInsert) {
    return normalizeNote(await invokeLocalDb<Note>('notes.create', { userId, values }));
  },

  async update(noteId: string, values: NoteUpdate) {
    return normalizeNote(await invokeLocalDb<Note>('notes.update', { noteId, values }));
  },

  async delete(noteId: string) {
    await invokeLocalDb('notes.delete', { id: noteId });
  },
};

export const taskApi = {
  async list(userId: string, projectId: string) {
    return invokeLocalDb<Task[]>('tasks.list', { projectId, userId });
  },

  async create(userId: string, values: TaskInsert) {
    return invokeLocalDb<Task>('tasks.create', { userId, values });
  },

  async update(taskId: string, values: TaskUpdate) {
    return invokeLocalDb<Task>('tasks.update', { taskId, values });
  },

  async delete(taskId: string) {
    await invokeLocalDb('tasks.delete', { id: taskId });
  },
};

export const pointEventApi = {
  async list(userId: string) {
    return invokeLocalDb<PointEvent[]>('pointEvents.list', { userId });
  },
};

export const userApi = {
  async getUser() {
    const session = await bootstrapLocalSession();
    return session.user;
  },

  async getSessionUser() {
    const session = await bootstrapLocalSession();
    return session.user;
  },
};

export const getDisplayName = (profile: Profile | null, user: LocalAuthUser | null) =>
  profile?.display_name || profile?.username || user?.email?.split('@')[0] || 'Lernender';

export const getAvailableRewardThemes = (
  pointsBalance: number,
  allThemes: { id: RewardTheme; unlockAt: number }[],
) =>
  allThemes.map((theme) => ({
    theme: theme.id,
    unlockAt: theme.unlockAt,
    unlocked: pointsBalance >= theme.unlockAt,
  }));
