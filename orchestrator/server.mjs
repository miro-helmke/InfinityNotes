/* global Buffer, URL, console, fetch, process */
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const rootDirectory = resolve(currentDirectory, '..');

const shellDefinedEnvKeys = new Set(Object.keys(process.env));

const stripQuotes = (value) => {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
};

const loadDotEnvFile = (filePath) => {
  if (!existsSync(filePath)) {
    return;
  }

  const source = readFileSync(filePath, 'utf8');
  source.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) {
      return;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    if (!key || shellDefinedEnvKeys.has(key)) {
      return;
    }

    process.env[key] = stripQuotes(rawValue);
  });
};

[
  resolve(rootDirectory, '.env'),
  resolve(rootDirectory, '.env.local'),
  resolve(currentDirectory, '.env'),
  resolve(currentDirectory, '.env.local'),
].forEach(loadDotEnvFile);

const PORT = Number.parseInt(process.env.PORT ?? '8787', 10);
const DEFAULT_GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? '';
const DEFAULT_GEMINI_MODEL =
  (process.env.GEMINI_MODEL ?? 'gemini-2.5-flash-lite').trim() || 'gemini-2.5-flash-lite';
const LOCAL_PROFILE_ID = '00000000-0000-4000-8000-000000000001';
const LOCAL_EMAIL = 'local@infinitynotes.app';
const DEFAULT_WORKSPACE_TITLE = 'Research Canvas';
const GENERAL_THREAD_TITLE = 'General';
const DEFAULT_FOLDER_SPECS = [
  ['General', '#64748b'],
  ['School / Study', '#2563eb'],
  ['Personal', '#7c3aed'],
];
const SCHEMA_SQL = readFileSync(resolve(rootDirectory, 'local-db/schema.sql'), 'utf8');

const resolveLocalDbPath = () => {
  const override = process.env.STUDYFLOW_DB_PATH?.trim();
  if (override) {
    return override;
  }
  let legacyPath;
  let nextPath;
  if (process.platform === 'linux') {
    const baseDir = process.env.XDG_DATA_HOME?.trim() || resolve(process.env.HOME ?? '.', '.local', 'share');
    legacyPath = resolve(baseDir, 'StudyFlow', 'studyflow.db');
    nextPath = resolve(baseDir, 'InfinityNotes', 'infinitynotes.db');
  } else if (process.platform === 'darwin') {
    const baseDir = process.env.HOME ?? '.';
    legacyPath = resolve(baseDir, 'Library', 'Application Support', 'StudyFlow', 'studyflow.db');
    nextPath = resolve(baseDir, 'Library', 'Application Support', 'InfinityNotes', 'infinitynotes.db');
  } else {
    const baseDir = process.env.APPDATA?.trim() || process.env.LOCALAPPDATA?.trim() || rootDirectory;
    legacyPath = resolve(baseDir, 'StudyFlow', 'studyflow.db');
    nextPath = resolve(baseDir, 'InfinityNotes', 'infinitynotes.db');
  }
  return existsSync(legacyPath) ? legacyPath : nextPath;
};

const LOCAL_DB_PATH = resolveLocalDbPath();
const APP_ENV_PATH = resolve(dirname(LOCAL_DB_PATH), '.env.local');
const DEFAULT_GEMINI_MIN_REQUEST_INTERVAL_MS = Math.max(
  4_000,
  Number.parseInt(process.env.GEMINI_MIN_REQUEST_INTERVAL_MS ?? '12000', 10) || 12_000,
);

const buildCorsHeaders = (request) => {
  const origin = request.headers.origin ?? '*';

  return {
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
};

const json = (statusCode, payload, headers = {}) => ({
  body: JSON.stringify(payload),
  headers: {
    'Content-Type': 'application/json',
    ...headers,
  },
  statusCode,
});

const send = (response, payload) => {
  response.statusCode = payload.statusCode;
  Object.entries(payload.headers).forEach(([key, value]) => {
    response.setHeader(key, value);
  });
  response.end(payload.body);
};

const readBody = async (request) => {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isUuid = (value) => typeof value === 'string' && UUID_PATTERN.test(value.trim());
const nowIso = () => new Date().toISOString();
const newId = () => randomUUID();
const boolToInt = (value) => (value ? 1 : 0);
const intToBool = (value) => Number(value) !== 0;
const jsonText = (value) => JSON.stringify(value ?? null);
const safeString = (value, fallback = '') => (typeof value === 'string' ? value : fallback);
const safeTrimmedString = (value, fallback = '') => {
  const trimmed = safeString(value, fallback).trim();
  return trimmed || fallback;
};
const normalizeTaskStatus = (value, fallback = 'open') => {
  const normalized = safeTrimmedString(value, fallback)
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (['done', 'completed', 'complete', 'closed', 'finished'].includes(normalized)) {
    return 'done';
  }

  if (['in_progress', 'progress', 'doing', 'active', 'working'].includes(normalized)) {
    return 'in_progress';
  }

  if (['open', 'todo', 'to_do', 'pending', 'backlog', 'planned'].includes(normalized)) {
    return 'open';
  }

  return fallback;
};
const normalizeTaskPriority = (value, fallback = 'medium') => {
  const normalized = safeTrimmedString(value, fallback).toLowerCase();

  if (['high', 'urgent', 'critical'].includes(normalized)) {
    return 'high';
  }

  if (['low', 'minor'].includes(normalized)) {
    return 'low';
  }

  return 'medium';
};
const safeJsonParse = (value, fallback) => {
  if (typeof value !== 'string' || !value.trim()) {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};
const parseStringArray = (value) => {
  const parsed = safeJsonParse(value, []);
  return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : [];
};
const completionDay = (timestamp) => safeString(timestamp).split('T')[0] || safeString(timestamp);

let database = null;

const openDatabase = () => {
  if (database) {
    return database;
  }

  mkdirSync(dirname(LOCAL_DB_PATH), { recursive: true });
  const db = new Database(LOCAL_DB_PATH);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
  `);
  db.exec(SCHEMA_SQL);
  ensureBootstrap(db);
  database = db;
  return database;
};

const getDatabase = () => openDatabase();

const getMeta = (db, key) => {
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ? LIMIT 1').get(key);
  return row?.value ?? null;
};

const parseEnvEntries = (filePath) => {
  if (!existsSync(filePath)) {
    return {};
  }

  const source = readFileSync(filePath, 'utf8');
  return source.split(/\r?\n/).reduce((entries, line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return entries;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) {
      return entries;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    if (!key) {
      return entries;
    }

    entries[key] = stripQuotes(rawValue);
    return entries;
  }, {});
};

const readRuntimeAppConfig = (db = getDatabase()) => {
  const envEntries = parseEnvEntries(APP_ENV_PATH);
  const orchestratorUrl =
    safeTrimmedString(getMeta(db, 'app_config.orchestrator_url')) ||
    safeTrimmedString(envEntries.VITE_CANVAS_ORCHESTRATOR_URL) ||
    `http://localhost:${PORT}`;
  const geminiApiKey =
    safeTrimmedString(getMeta(db, 'app_config.gemini_api_key')) ||
    safeTrimmedString(envEntries.GEMINI_API_KEY) ||
    safeTrimmedString(DEFAULT_GEMINI_API_KEY);
  const geminiModel =
    safeTrimmedString(getMeta(db, 'app_config.gemini_model')) ||
    safeTrimmedString(envEntries.GEMINI_MODEL) ||
    DEFAULT_GEMINI_MODEL;
  const geminiMinRequestIntervalMs = Math.max(
    4_000,
    Number.parseInt(
      safeTrimmedString(getMeta(db, 'app_config.gemini_min_request_interval_ms')) ||
        safeTrimmedString(envEntries.GEMINI_MIN_REQUEST_INTERVAL_MS) ||
        `${DEFAULT_GEMINI_MIN_REQUEST_INTERVAL_MS}`,
      10,
    ) || DEFAULT_GEMINI_MIN_REQUEST_INTERVAL_MS,
  );

  return {
    geminiApiKey,
    geminiMinRequestIntervalMs,
    geminiModel,
    isComplete: Boolean(orchestratorUrl && geminiApiKey),
    orchestratorUrl,
  };
};

const modelSupportsSystemInstruction = (model) => !/^gemma-/i.test(model);
const modelSupportsJsonMode = (model) => !/^gemma-/i.test(model);

const setMeta = (db, key, value) => {
  db.prepare(`
    INSERT INTO app_meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
};

const rowToProfile = (row) =>
  row
    ? {
        active_theme: row.active_theme,
        avatar_seed: row.avatar_seed ?? null,
        created_at: row.created_at,
        current_streak: Number(row.current_streak ?? 0),
        display_name: row.display_name ?? null,
        email: row.email ?? null,
        id: row.id,
        longest_streak: Number(row.longest_streak ?? 0),
        points_balance: Number(row.points_balance ?? 0),
        updated_at: row.updated_at,
        username: row.username ?? null,
      }
    : null;

const rowToWorkspace = (row) =>
  row
    ? {
        created_at: row.created_at,
        id: row.id,
        is_default: intToBool(row.is_default),
        owner_id: row.owner_id,
        title: row.title,
        updated_at: row.updated_at,
      }
    : null;

const rowToFolder = (row) =>
  row
    ? {
        color: row.color,
        created_at: row.created_at,
        id: row.id,
        owner_id: row.owner_id,
        parent_id: row.parent_id ?? null,
        project_id: row.project_id,
        title: row.title,
        updated_at: row.updated_at,
      }
    : null;

const rowToNote = (row) =>
  row
    ? {
        content: row.content ?? '',
        created_at: row.created_at,
        folder_id: row.folder_id,
        id: row.id,
        is_pinned: intToBool(row.is_pinned),
        owner_id: row.owner_id,
        project_id: row.project_id,
        tags: parseStringArray(row.tags),
        title: row.title,
        updated_at: row.updated_at,
      }
    : null;

const rowToTask = (row) =>
  row
    ? {
        completed_at: row.completed_at ?? null,
        created_at: row.created_at,
        description: row.description ?? null,
        due_date: row.due_date ?? null,
        folder_id: row.folder_id,
        id: row.id,
        owner_id: row.owner_id,
        points_awarded: intToBool(row.points_awarded),
        priority: row.priority,
        project_id: row.project_id,
        status: row.status,
        title: row.title,
        updated_at: row.updated_at,
      }
    : null;

const rowToCanvasItem = (row) =>
  row
    ? {
        content: row.content ?? '',
        created_at: row.created_at,
        height: Number(row.height ?? 220),
        id: row.id,
        meta: safeJsonParse(row.meta, {}),
        owner_id: row.owner_id,
        position_x: Number(row.position_x ?? 0),
        position_y: Number(row.position_y ?? 0),
        title: row.title ?? '',
        type: row.type,
        updated_at: row.updated_at,
        width: Number(row.width ?? 320),
        workspace_id: row.workspace_id,
      }
    : null;

const rowToCanvasConnection = (row) =>
  row
    ? {
        created_at: row.created_at,
        id: row.id,
        label: row.label ?? null,
        owner_id: row.owner_id,
        source_item_id: row.source_item_id,
        target_item_id: row.target_item_id,
        updated_at: row.updated_at,
        workspace_id: row.workspace_id,
      }
    : null;

const rowToChatThread = (row) =>
  row
    ? {
        archived_at: row.archived_at ?? null,
        created_at: row.created_at,
        id: row.id,
        last_active_at: row.last_active_at,
        owner_id: row.owner_id,
        project_id: row.project_id,
        summary: row.summary ?? '',
        title: row.title,
        updated_at: row.updated_at,
      }
    : null;

const rowToChatMessage = (row) =>
  row
    ? {
        content: row.content ?? '',
        created_at: row.created_at,
        id: row.id,
        owner_id: row.owner_id,
        project_id: row.project_id,
        role: row.role,
        thread_id: row.thread_id,
        tool_calls: safeJsonParse(row.tool_calls, []),
        tool_results: safeJsonParse(row.tool_results, []),
      }
    : null;

const rowToChatContextPin = (row) =>
  row
    ? {
        created_at: row.created_at,
        entity_id: row.entity_id,
        entity_type: row.entity_type,
        id: row.id,
        owner_id: row.owner_id,
        project_id: row.project_id,
        thread_id: row.thread_id,
      }
    : null;

const rowToProjectOverview = (row) =>
  row
    ? {
        active_tasks: parseStringArray(row.active_tasks),
        created_at: row.created_at,
        current_status: row.current_status ?? '',
        key_risks: parseStringArray(row.key_risks),
        next_milestones: parseStringArray(row.next_milestones),
        open_questions: parseStringArray(row.open_questions),
        owner_id: row.owner_id,
        project_id: row.project_id,
        recent_decisions: parseStringArray(row.recent_decisions),
        updated_at: row.updated_at,
        vision: row.vision ?? '',
      }
    : null;

const rowToProjectMemory = (row) =>
  row
    ? {
        content: row.content ?? '',
        created_at: row.created_at,
        id: row.id,
        kind: row.kind,
        metadata: safeJsonParse(row.metadata, {}),
        owner_id: row.owner_id,
        project_id: row.project_id,
        scope: row.scope,
        source_entity_id: row.source_entity_id ?? null,
        source_entity_type: row.source_entity_type ?? null,
        thread_id: row.thread_id ?? null,
        updated_at: row.updated_at,
      }
    : null;

const getProfile = (db, profileId) =>
  rowToProfile(
    db
      .prepare(`
        SELECT id, email, username, display_name, avatar_seed, points_balance, current_streak,
               longest_streak, active_theme, created_at, updated_at
        FROM profiles
        WHERE id = ?
        LIMIT 1
      `)
      .get(profileId),
  );

const insertLocalProfile = (db, profileId) => {
  const now = nowIso();
  db.prepare(`
    INSERT OR IGNORE INTO profiles (
      id, email, username, display_name, avatar_seed, points_balance, current_streak,
      longest_streak, active_theme, theme_mode, accent_color, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 'default', 'system', '#4f8cff', ?, ?)
  `).run(profileId, LOCAL_EMAIL, 'local', 'Local User', 'infinitynotes-local', now, now);
};

const getActiveProfileId = (db) => {
  const activeProfileId = getMeta(db, 'active_profile_id');
  if (activeProfileId && getProfile(db, activeProfileId)) {
    return activeProfileId;
  }

  const firstProfile = db.prepare('SELECT id FROM profiles ORDER BY created_at ASC LIMIT 1').get();
  if (firstProfile?.id) {
    setMeta(db, 'active_profile_id', firstProfile.id);
    return firstProfile.id;
  }

  insertLocalProfile(db, LOCAL_PROFILE_ID);
  setMeta(db, 'active_profile_id', LOCAL_PROFILE_ID);
  return LOCAL_PROFILE_ID;
};

const getWorkspace = (db, workspaceId) =>
  rowToWorkspace(
    db
      .prepare(`
        SELECT id, owner_id, title, is_default, created_at, updated_at
        FROM workspaces
        WHERE id = ?
        LIMIT 1
      `)
      .get(workspaceId),
  );

const ensureWorkspaceProjectState = (db, workspaceId, ownerId) => {
  const now = nowIso();
  db.prepare(`
    INSERT OR IGNORE INTO project_overviews (
      project_id, owner_id, vision, current_status, next_milestones, key_risks, open_questions,
      recent_decisions, active_tasks, created_at, updated_at
    ) VALUES (?, ?, '', '', '[]', '[]', '[]', '[]', '[]', ?, ?)
  `).run(workspaceId, ownerId, now, now);

  const generalThread = db.prepare(`
    SELECT id
    FROM chat_threads
    WHERE project_id = ? AND owner_id = ? AND title = ?
    LIMIT 1
  `).get(workspaceId, ownerId, GENERAL_THREAD_TITLE);

  if (!generalThread?.id) {
    db.prepare(`
      INSERT INTO chat_threads (
        id, project_id, owner_id, title, summary, last_active_at, archived_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, '', ?, NULL, ?, ?)
    `).run(newId(), workspaceId, ownerId, GENERAL_THREAD_TITLE, now, now, now);
  }
};

const createWorkspace = (db, ownerId, values) => {
  const title = safeTrimmedString(values.title, DEFAULT_WORKSPACE_TITLE);
  const isDefault = Boolean(values.is_default);
  const now = nowIso();

  if (isDefault) {
    db.prepare('UPDATE workspaces SET is_default = 0, updated_at = ? WHERE owner_id = ?').run(now, ownerId);
  }

  const workspaceId = newId();
  db.prepare(`
    INSERT INTO workspaces (id, owner_id, title, is_default, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(workspaceId, ownerId, title, boolToInt(isDefault), now, now);

  ensureWorkspaceProjectState(db, workspaceId, ownerId);
  return getWorkspace(db, workspaceId);
};

const ensureDefaultWorkspace = (db, ownerId) => {
  const defaultWorkspace = db.prepare(`
    SELECT id, owner_id, title, is_default, created_at, updated_at
    FROM workspaces
    WHERE owner_id = ? AND is_default = 1
    ORDER BY created_at ASC
    LIMIT 1
  `).get(ownerId);

  if (defaultWorkspace) {
    ensureWorkspaceProjectState(db, defaultWorkspace.id, ownerId);
    return rowToWorkspace(defaultWorkspace);
  }

  const firstWorkspace = db.prepare(`
    SELECT id
    FROM workspaces
    WHERE owner_id = ?
    ORDER BY created_at ASC
    LIMIT 1
  `).get(ownerId);

  if (firstWorkspace?.id) {
    const now = nowIso();
    db.prepare('UPDATE workspaces SET is_default = 1, updated_at = ? WHERE id = ?').run(now, firstWorkspace.id);
    ensureWorkspaceProjectState(db, firstWorkspace.id, ownerId);
    return getWorkspace(db, firstWorkspace.id);
  }

  return createWorkspace(db, ownerId, {
    is_default: true,
    title: DEFAULT_WORKSPACE_TITLE,
  });
};

const seedDefaultFolders = (db, ownerId, projectId) => {
  const folderCount = Number(
    db.prepare('SELECT COUNT(*) AS count FROM folders WHERE owner_id = ? AND project_id = ?').get(ownerId, projectId)
      ?.count ?? 0,
  );

  if (folderCount > 0) {
    return;
  }

  const now = nowIso();
  const statement = db.prepare(`
    INSERT INTO folders (id, owner_id, project_id, title, color, parent_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
  `);

  for (const [title, color] of DEFAULT_FOLDER_SPECS) {
    statement.run(newId(), ownerId, projectId, title, color, now, now);
  }
};

const ensureBootstrap = (db) =>
  db.transaction(() => {
    const activeProfileId = getActiveProfileId(db);
    const defaultWorkspace = ensureDefaultWorkspace(db, activeProfileId);
    seedDefaultFolders(db, activeProfileId, defaultWorkspace.id);
    return {
      activeProfileId,
      defaultWorkspace,
      profile: getProfile(db, activeProfileId),
    };
  })();

const getFolder = (db, folderId) =>
  rowToFolder(
    db
      .prepare(`
        SELECT id, owner_id, project_id, title, color, parent_id, created_at, updated_at
        FROM folders
        WHERE id = ?
        LIMIT 1
      `)
      .get(folderId),
  );

const getNote = (db, noteId, projectId = null) => {
  const row = projectId
    ? db
        .prepare(`
          SELECT id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at
          FROM notes
          WHERE id = ? AND project_id = ?
          LIMIT 1
        `)
        .get(noteId, projectId)
    : db
        .prepare(`
          SELECT id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at
          FROM notes
          WHERE id = ?
          LIMIT 1
        `)
        .get(noteId);

  return rowToNote(row);
};

const getTask = (db, taskId) =>
  rowToTask(
    db
      .prepare(`
        SELECT id, owner_id, project_id, folder_id, title, description, due_date, priority, status,
               points_awarded, completed_at, created_at, updated_at
        FROM tasks
        WHERE id = ?
        LIMIT 1
      `)
      .get(taskId),
  );

const getChatThread = (db, threadId) =>
  rowToChatThread(
    db
      .prepare(`
        SELECT id, project_id, owner_id, title, summary, last_active_at, archived_at, created_at, updated_at
        FROM chat_threads
        WHERE id = ?
        LIMIT 1
      `)
      .get(threadId),
  );

const getProjectOverview = (db, projectId) =>
  rowToProjectOverview(
    db
      .prepare(`
        SELECT project_id, owner_id, vision, current_status, next_milestones, key_risks, open_questions,
               recent_decisions, active_tasks, created_at, updated_at
        FROM project_overviews
        WHERE project_id = ?
        LIMIT 1
      `)
      .get(projectId),
  );

const refreshNoteFts = (db, noteId) => {
  db.prepare('DELETE FROM notes_fts WHERE entity_id = ?').run(noteId);
  db.prepare(`
    INSERT INTO notes_fts (entity_id, project_id, title, content)
    SELECT id, project_id, title, content
    FROM notes
    WHERE id = ?
  `).run(noteId);
};

const refreshTaskFts = (db, taskId) => {
  db.prepare('DELETE FROM tasks_fts WHERE entity_id = ?').run(taskId);
  db.prepare(`
    INSERT INTO tasks_fts (entity_id, project_id, title, description)
    SELECT id, project_id, title, coalesce(description, '')
    FROM tasks
    WHERE id = ?
  `).run(taskId);
};

const refreshProjectMemoryFts = (db, memoryId) => {
  db.prepare('DELETE FROM project_memories_fts WHERE entity_id = ?').run(memoryId);
  db.prepare(`
    INSERT INTO project_memories_fts (entity_id, project_id, kind, content)
    SELECT id, project_id, kind, content
    FROM project_memories
    WHERE id = ?
  `).run(memoryId);
};

const refreshChatMessagesFtsForThread = (db, threadId) => {
  db.prepare(`
    DELETE FROM chat_messages_fts
    WHERE entity_id IN (
      SELECT id FROM chat_messages WHERE thread_id = ?
    )
  `).run(threadId);
  db.prepare(`
    INSERT INTO chat_messages_fts (entity_id, project_id, thread_title, content)
    SELECT cm.id, cm.project_id, ct.title, cm.content
    FROM chat_messages cm
    JOIN chat_threads ct ON ct.id = cm.thread_id
    WHERE cm.thread_id = ?
  `).run(threadId);
};

const rebuildAllFts = (db) => {
  db.exec(`
    DELETE FROM notes_fts;
    DELETE FROM tasks_fts;
    DELETE FROM project_memories_fts;
    DELETE FROM chat_messages_fts;
  `);
  db.exec(`
    INSERT INTO notes_fts (entity_id, project_id, title, content)
    SELECT id, project_id, title, content FROM notes;
    INSERT INTO tasks_fts (entity_id, project_id, title, description)
    SELECT id, project_id, title, coalesce(description, '') FROM tasks;
    INSERT INTO project_memories_fts (entity_id, project_id, kind, content)
    SELECT id, project_id, kind, content FROM project_memories;
    INSERT INTO chat_messages_fts (entity_id, project_id, thread_title, content)
    SELECT cm.id, cm.project_id, ct.title, cm.content
    FROM chat_messages cm
    JOIN chat_threads ct ON ct.id = cm.thread_id;
  `);
};

const incrementProfilePoints = (db, userId, amount) => {
  db.prepare(`
    UPDATE profiles
    SET points_balance = points_balance + ?, updated_at = ?
    WHERE id = ?
  `).run(amount, nowIso(), userId);
};

const insertPointEventIfAbsent = (db, userId, sourceType, sourceId, sourceDay, points) => {
  const info = db.prepare(`
    INSERT OR IGNORE INTO point_events (id, user_id, source_type, source_id, source_day, points, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(newId(), userId, sourceType, sourceId ?? null, sourceDay ?? null, points, nowIso());
  return info.changes > 0;
};

const awardNotePoints = (db, note) => {
  if (insertPointEventIfAbsent(db, note.owner_id, 'note_created', note.id, null, 2)) {
    incrementProfilePoints(db, note.owner_id, 2);
  }
};

const applyTaskCompletionRewards = (db, task) => {
  if (task.status !== 'done' || task.points_awarded) {
    return;
  }

  const completionAt = task.completed_at ?? nowIso();
  const completionDayValue = completionDay(completionAt);

  if (insertPointEventIfAbsent(db, task.owner_id, 'task_completed', task.id, null, 10)) {
    incrementProfilePoints(db, task.owner_id, 10);
  }

  if (insertPointEventIfAbsent(db, task.owner_id, 'daily_first_task_bonus', null, completionDayValue, 5)) {
    const profileRow = db
      .prepare('SELECT current_streak, longest_streak FROM profiles WHERE id = ? LIMIT 1')
      .get(task.owner_id);
    const currentStreak = Number(profileRow?.current_streak ?? 0);
    const longestStreak = Number(profileRow?.longest_streak ?? 0);
    const lastCompletedDayRow = db.prepare(`
      SELECT source_day
      FROM point_events
      WHERE user_id = ?
        AND source_type = 'daily_first_task_bonus'
        AND source_day < ?
      ORDER BY source_day DESC
      LIMIT 1
    `).get(task.owner_id, completionDayValue);

    let newStreak = 1;
    if (typeof lastCompletedDayRow?.source_day === 'string') {
      const previousDate = new Date(`${lastCompletedDayRow.source_day}T00:00:00Z`);
      if (!Number.isNaN(previousDate.valueOf())) {
        previousDate.setUTCDate(previousDate.getUTCDate() + 1);
        if (previousDate.toISOString().slice(0, 10) === completionDayValue) {
          newStreak = currentStreak + 1;
        }
      }
    }

    db.prepare(`
      UPDATE profiles
      SET current_streak = ?, longest_streak = ?, points_balance = points_balance + 5, updated_at = ?
      WHERE id = ?
    `).run(newStreak, Math.max(longestStreak, newStreak), nowIso(), task.owner_id);
  }

  db.prepare('UPDATE tasks SET points_awarded = 1, updated_at = ? WHERE id = ?').run(nowIso(), task.id);
};

const ensureNotePinLimit = (db, ownerId, folderId, ignoreNoteId = null) => {
  const countRow = ignoreNoteId
    ? db.prepare(`
        SELECT COUNT(*) AS count
        FROM notes
        WHERE owner_id = ? AND folder_id = ? AND is_pinned = 1 AND id <> ?
      `).get(ownerId, folderId, ignoreNoteId)
    : db.prepare(`
        SELECT COUNT(*) AS count
        FROM notes
        WHERE owner_id = ? AND folder_id = ? AND is_pinned = 1
      `).get(ownerId, folderId);

  if (Number(countRow?.count ?? 0) >= 3) {
    throw new Error('A folder can contain at most 3 pinned notes');
  }
};

const updateNoteCanvasBindings = (db, note) => {
  db.prepare(`
    UPDATE canvas_items
    SET title = ?, content = ?, meta = json_set(coalesce(meta, '{}'), '$.folder_id', ?), updated_at = ?
    WHERE workspace_id = ? AND type = 'note' AND json_extract(meta, '$.note_id') = ?
  `).run(note.title, note.content, note.folder_id, nowIso(), note.project_id, note.id);
};

const updateTaskCanvasBindings = (db, task) => {
  db.prepare(`
    UPDATE canvas_items
    SET title = ?, content = ?, meta = json_set(coalesce(meta, '{}'), '$.folder_id', ?), updated_at = ?
    WHERE workspace_id = ? AND type = 'task' AND json_extract(meta, '$.task_id') = ?
  `).run(task.title, task.description ?? '', task.folder_id, nowIso(), task.project_id, task.id);
};

const DEFAULT_VIEWPORT = {
  scale: 1,
  x: 140,
  y: 100,
};
const DEFAULT_WINDOW_HEIGHT = 900;
const DEFAULT_WINDOW_WIDTH = 1440;

const normalizeViewport = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return DEFAULT_VIEWPORT;
  }

  const scale = Number(value.scale);
  const x = Number(value.x);
  const y = Number(value.y);

  return {
    scale: Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_VIEWPORT.scale,
    x: Number.isFinite(x) ? x : DEFAULT_VIEWPORT.x,
    y: Number.isFinite(y) ? y : DEFAULT_VIEWPORT.y,
  };
};

const getViewportCenterSpawn = (viewport, index = 0) => {
  const safeViewport = normalizeViewport(viewport);
  const offset = (index % 6) * 26;

  return {
    x: (DEFAULT_WINDOW_WIDTH * 0.5 - safeViewport.x) / safeViewport.scale - 150 + offset,
    y: (DEFAULT_WINDOW_HEIGHT * 0.44 - safeViewport.y) / safeViewport.scale - 110 + offset,
  };
};

const distributeCanvasPositions = (entries, viewport, fallback = {}) => {
  const list = Array.isArray(entries) ? entries : [];
  const fallbackPosition = {
    x: typeof fallback.x === 'number' ? fallback.x : getViewportCenterSpawn(viewport, 0).x,
    y: typeof fallback.y === 'number' ? fallback.y : getViewportCenterSpawn(viewport, 0).y,
  };
  const positions = new Array(list.length).fill(null);
  const coordinateCounts = new Map();

  list.forEach((entry) => {
    const hasCoords = typeof entry?.x === 'number' && typeof entry?.y === 'number';
    if (!hasCoords) {
      return;
    }

    const key = `${entry.x}:${entry.y}`;
    coordinateCounts.set(key, (coordinateCounts.get(key) ?? 0) + 1);
  });

  const indexesNeedingLayout = [];
  list.forEach((entry, index) => {
    const hasCoords = typeof entry?.x === 'number' && typeof entry?.y === 'number';
    if (!hasCoords) {
      indexesNeedingLayout.push(index);
      return;
    }

    const key = `${entry.x}:${entry.y}`;
    if ((coordinateCounts.get(key) ?? 0) > 1) {
      indexesNeedingLayout.push(index);
      return;
    }

    positions[index] = { x: entry.x, y: entry.y };
  });

  if (!indexesNeedingLayout.length) {
    return positions;
  }

  const columnCount =
    indexesNeedingLayout.length <= 2 ? indexesNeedingLayout.length : Math.min(3, indexesNeedingLayout.length);
  const horizontalSpacing = 380;
  const verticalSpacing = 260;
  const totalWidth = Math.max(0, (columnCount - 1) * horizontalSpacing);

  indexesNeedingLayout.forEach((entryIndex, layoutIndex) => {
    const column = layoutIndex % columnCount;
    const row = Math.floor(layoutIndex / columnCount);
    positions[entryIndex] = {
      x: fallbackPosition.x - totalWidth / 2 + column * horizontalSpacing,
      y: fallbackPosition.y + row * verticalSpacing,
    };
  });

  return positions;
};

const isDuplicateFolderTitleError = (error) =>
  error instanceof Error &&
  (error.message.includes('folders_owner_project_title_unique') ||
    error.message.includes('folders_owner_title_unique'));

const createNextTitle = (desiredTitle, existingTitles) => {
  const trimmedTitle = typeof desiredTitle === 'string' ? desiredTitle.trim() : '';
  if (!trimmedTitle) {
    return desiredTitle;
  }

  const normalizedTitles = new Set(
    (Array.isArray(existingTitles) ? existingTitles : [])
      .filter((title) => typeof title === 'string')
      .map((title) => title.trim().toLowerCase()),
  );

  if (!normalizedTitles.has(trimmedTitle.toLowerCase())) {
    return trimmedTitle;
  }

  const baseTitle = trimmedTitle.replace(/\s+\d+$/, '').trim() || trimmedTitle;
  const escapedBaseTitle = baseTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedBaseTitle}(?:\\s+(\\d+))?$`, 'i');
  let nextNumber = 2;

  for (const title of existingTitles) {
    if (typeof title !== 'string') {
      continue;
    }

    const match = title.trim().match(pattern);
    if (!match) {
      continue;
    }

    const candidateNumber = match[1] ? Number.parseInt(match[1], 10) + 1 : 2;
    if (Number.isFinite(candidateNumber)) {
      nextNumber = Math.max(nextNumber, candidateNumber);
    }
  }

  return `${baseTitle} ${nextNumber}`;
};

const normalizeToolObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null;

const normalizeToolObjectArray = (value) =>
  Array.isArray(value) ? value.map((entry) => normalizeToolObject(entry)).filter(Boolean) : [];

const normalizeUuidList = (value) =>
  Array.isArray(value) ? [...new Set(value.filter(isUuid).map((entry) => entry.trim()))] : [];

const deriveTitleFromText = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  const lines = value
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const line of lines) {
    const cleaned = line
      .replace(/^[-*+]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
      .replace(/^#{1,6}\s+/, '')
      .replace(/^>\s+/, '')
      .replace(/^\[[ xX]\]\s+/, '')
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .replace(/`/g, '')
      .trim();

    if (!cleaned) {
      continue;
    }

    return cleaned.length > 72 ? `${cleaned.slice(0, 69).trimEnd()}...` : cleaned;
  }

  return null;
};

const resolveEntityTitle = (preferredTitle, content, fallbackTitle) => {
  const trimmedTitle = typeof preferredTitle === 'string' ? preferredTitle.trim() : '';
  if (trimmedTitle && !/^untitled\b/i.test(trimmedTitle)) {
    return trimmedTitle;
  }

  const derivedTitle = deriveTitleFromText(content);
  if (derivedTitle) {
    return derivedTitle;
  }

  return safeTrimmedString(preferredTitle, fallbackTitle);
};

const resolveEntityContent = (candidate) => {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return '';
  }

  const directContent =
    typeof candidate.content === 'string'
      ? candidate.content
      : typeof candidate.body === 'string'
        ? candidate.body
        : typeof candidate.text === 'string'
          ? candidate.text
          : typeof candidate.description === 'string'
            ? candidate.description
            : typeof candidate.details === 'string'
              ? candidate.details
              : typeof candidate.summary === 'string'
                ? candidate.summary
                : typeof candidate.markdown === 'string'
                  ? candidate.markdown
                  : typeof candidate.notes === 'string'
                    ? candidate.notes
                    : typeof candidate.copy === 'string'
                      ? candidate.copy
                      : typeof candidate.paragraph === 'string'
                        ? candidate.paragraph
                        : '';

  if (directContent.trim()) {
    return directContent;
  }

  const bulletItems = [
    ...(Array.isArray(candidate.bullets) ? candidate.bullets : []),
    ...(Array.isArray(candidate.items) ? candidate.items : []),
    ...(Array.isArray(candidate.points) ? candidate.points : []),
  ].filter((entry) => typeof entry === 'string' && entry.trim());

  if (bulletItems.length) {
    return bulletItems.map((entry) => '- ' + entry.trim()).join('\n');
  }

  return '';
};

const normalizePlaybackSectionHint = (value, fallback = null) => {
  if (typeof value !== 'string') {
    return fallback;
  }

  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  switch (normalized) {
    case 'header':
    case 'title':
    case 'top':
    case 'hero':
    case 'headline':
      return 'header';
    case 'overview':
    case 'summary':
    case 'description':
    case 'intro':
      return 'overview';
    case 'feature':
    case 'features':
    case 'core_feature':
    case 'core_features':
      return 'features';
    case 'roadmap':
    case 'timeline':
    case 'milestones':
    case 'phases':
      return 'roadmap';
    case 'question':
    case 'questions':
    case 'open_question':
    case 'open_questions':
      return 'questions';
    case 'risk':
    case 'risks':
      return 'risks';
    case 'note':
    case 'notes':
    case 'idea':
    case 'ideas':
    case 'brainstorm':
      return 'notes';
    case 'task':
    case 'tasks':
    case 'todo':
    case 'todos':
      return 'tasks';
    case 'custom':
    case 'misc':
    case 'other':
      return 'custom';
    default:
      return fallback;
  }
};

const resolvePlaybackSectionFromCandidate = ({ candidate, content = '', fallback, title = '', type }) => {
  const explicitSection =
    normalizePlaybackSectionHint(candidate?.section) ??
    normalizePlaybackSectionHint(candidate?.section_name) ??
    normalizePlaybackSectionHint(candidate?.sectionName) ??
    normalizePlaybackSectionHint(candidate?.placement) ??
    normalizePlaybackSectionHint(candidate?.placement_hint) ??
    normalizePlaybackSectionHint(candidate?.placementHint) ??
    normalizePlaybackSectionHint(candidate?.location) ??
    normalizePlaybackSectionHint(candidate?.area) ??
    normalizePlaybackSectionHint(candidate?.zone) ??
    normalizePlaybackSectionHint(candidate?.position);

  if (explicitSection) {
    return explicitSection;
  }

  return inferPlaybackSection({ content, title, type }) ?? fallback;
};

const normalizeNotePayload = (value) => {
  const candidate = normalizeToolObject(value);
  if (!candidate) {
    return null;
  }

  const title =
    typeof candidate.title === 'string'
      ? candidate.title
      : typeof candidate.name === 'string'
        ? candidate.name
        : typeof candidate.heading === 'string'
          ? candidate.heading
          : typeof candidate.label === 'string'
            ? candidate.label
            : undefined;
  const content = resolveEntityContent(candidate) || undefined;
  const folderId =
    typeof candidate.folder_id === 'string'
      ? candidate.folder_id
      : typeof candidate.folderId === 'string'
        ? candidate.folderId
        : undefined;

  const section =
    normalizePlaybackSectionHint(candidate.section) ??
    normalizePlaybackSectionHint(candidate.section_name) ??
    normalizePlaybackSectionHint(candidate.sectionName) ??
    normalizePlaybackSectionHint(candidate.placement) ??
    normalizePlaybackSectionHint(candidate.placement_hint) ??
    normalizePlaybackSectionHint(candidate.placementHint) ??
    undefined;

  const normalized = {
    ...candidate,
    ...(title !== undefined ? { title } : {}),
    ...(content !== undefined ? { content } : {}),
    ...(folderId !== undefined ? { folder_id: folderId } : {}),
    ...(section !== undefined ? { section } : {}),
  };

  if (
    typeof normalized.title === 'string' ||
    typeof normalized.content === 'string' ||
    typeof normalized.folder_id === 'string'
  ) {
    return normalized;
  }

  return null;
};

const coerceNotePayloads = (args) => {
  const payloads = [];
  const pushPayload = (value) => {
    const payload = normalizeNotePayload(value);
    if (payload) {
      payloads.push(payload);
    }
  };

  if (Array.isArray(args)) {
    args.forEach(pushPayload);
    return payloads;
  }

  normalizeToolObjectArray(args?.notes).forEach(pushPayload);
  normalizeToolObjectArray(args?.items).forEach(pushPayload);
  normalizeToolObjectArray(args?.entries).forEach(pushPayload);
  normalizeToolObjectArray(args?.payload).forEach(pushPayload);
  pushPayload(args?.note);

  const directArgs = normalizeNotePayload(args);
  if (directArgs) {
    payloads.unshift(directArgs);
  }

  return payloads;
};

const normalizeTaskEntry = (value) => {
  const candidate = normalizeToolObject(value);
  if (!candidate) {
    return null;
  }

  const title =
    typeof candidate.title === 'string'
      ? candidate.title
      : typeof candidate.name === 'string'
        ? candidate.name
        : typeof candidate.label === 'string'
          ? candidate.label
          : undefined;
  const description = resolveEntityContent(candidate) || undefined;
  const folderId =
    typeof candidate.folder_id === 'string'
      ? candidate.folder_id
      : typeof candidate.folderId === 'string'
        ? candidate.folderId
        : undefined;
  const dueDate =
    typeof candidate.due_date === 'string'
      ? candidate.due_date
      : typeof candidate.dueDate === 'string'
        ? candidate.dueDate
        : undefined;

  const section =
    normalizePlaybackSectionHint(candidate.section) ??
    normalizePlaybackSectionHint(candidate.section_name) ??
    normalizePlaybackSectionHint(candidate.sectionName) ??
    normalizePlaybackSectionHint(candidate.placement) ??
    normalizePlaybackSectionHint(candidate.placement_hint) ??
    normalizePlaybackSectionHint(candidate.placementHint) ??
    undefined;

  const normalized = {
    ...candidate,
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(folderId !== undefined ? { folder_id: folderId } : {}),
    ...(dueDate !== undefined ? { due_date: dueDate } : {}),
    ...(section !== undefined ? { section } : {}),
  };

  if (
    typeof normalized.title === 'string' ||
    typeof normalized.description === 'string' ||
    typeof normalized.folder_id === 'string'
  ) {
    return normalized;
  }

  return null;
};

const coerceTaskEntries = (args) => {
  if (Array.isArray(args)) {
    return args.map((task) => normalizeTaskEntry(task)).filter(Boolean);
  }

  const nestedTasks = [
    ...normalizeToolObjectArray(args?.tasks),
    ...normalizeToolObjectArray(args?.items),
    ...normalizeToolObjectArray(args?.entries),
    ...normalizeToolObjectArray(args?.payload),
  ]
    .map((task) => normalizeTaskEntry(task))
    .filter(Boolean);

  if (nestedTasks.length) {
    return nestedTasks;
  }

  const nestedTask = normalizeTaskEntry(args?.task);
  if (nestedTask) {
    return [nestedTask];
  }

  const directArgs = normalizeTaskEntry(args);
  return directArgs ? [directArgs] : [];
};

const normalizeStringSet = (value) =>
  new Set(
    (Array.isArray(value) ? value : [value])
      .filter((entry) => typeof entry === 'string')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );

const resolveDeleteCanvasNodeIds = ({ args, selectedNodeIds, visibleNodes }) => {
  const selectedIdSet = new Set(normalizeUuidList(selectedNodeIds));
  const visibleNodeList = Array.isArray(visibleNodes) ? visibleNodes.filter(Boolean) : [];
  const visibleNodeIdSet = new Set(visibleNodeList.map((node) => node.id).filter(isUuid));
  const collectedIds = new Set();
  const addId = (value) => {
    if (isUuid(value)) {
      collectedIds.add(value.trim());
    }
  };

  addId(args?.id);
  normalizeUuidList(args?.ids).forEach((id) => collectedIds.add(id));
  normalizeUuidList(args?.nodeIds).forEach((id) => collectedIds.add(id));
  normalizeUuidList(args?.selectedNodeIds).forEach((id) => collectedIds.add(id));
  normalizeUuidList(args?.visibleNodeIds).forEach((id) => collectedIds.add(id));

  [args?.nodes, args?.items, args?.entries].forEach((collection) => {
    if (!Array.isArray(collection)) {
      return;
    }

    collection.forEach((entry) => {
      if (typeof entry === 'string') {
        addId(entry);
        return;
      }

      addId(entry?.id);
      addId(entry?.nodeId);
    });
  });

  const requestedTypes = normalizeStringSet([
    args?.type,
    ...(Array.isArray(args?.types) ? args.types : []),
  ]);
  const requestedSemanticTypes = normalizeStringSet([
    args?.semantic_type,
    args?.semanticType,
    ...(Array.isArray(args?.semantic_types) ? args.semantic_types : []),
    ...(Array.isArray(args?.semanticTypes) ? args.semanticTypes : []),
  ]);
  const scope = typeof args?.scope === 'string' ? args.scope.trim().toLowerCase() : '';
  const deleteVisible =
    args?.all === true ||
    args?.visible === true ||
    scope === 'all' ||
    scope === 'visible' ||
    scope === 'canvas' ||
    scope === 'current_canvas' ||
    scope === 'everything';
  const deleteSelected =
    args?.selected === true || scope === 'selected' || scope === 'selection';

  const filteredVisibleIds =
    requestedTypes.size || requestedSemanticTypes.size
      ? visibleNodeList
          .filter((node) => {
            const type = typeof node?.type === 'string' ? node.type.trim().toLowerCase() : '';
            const semanticType =
              typeof node?.meta?.semantic_type === 'string'
                ? node.meta.semantic_type.trim().toLowerCase()
                : '';

            if (requestedTypes.size && requestedTypes.has(type)) {
              return true;
            }

            if (requestedSemanticTypes.size && requestedSemanticTypes.has(semanticType)) {
              return true;
            }

            return false;
          })
          .map((node) => node.id)
      : [];

  filteredVisibleIds.forEach((id) => collectedIds.add(id));

  if (!collectedIds.size && deleteSelected) {
    selectedIdSet.forEach((id) => collectedIds.add(id));
  }

  if (!collectedIds.size && deleteVisible) {
    visibleNodeIdSet.forEach((id) => collectedIds.add(id));
  }

  const hasExplicitTarget =
    collectedIds.size > 0 ||
    requestedTypes.size > 0 ||
    requestedSemanticTypes.size > 0 ||
    deleteSelected ||
    deleteVisible;

  if (!hasExplicitTarget) {
    if (selectedIdSet.size) {
      selectedIdSet.forEach((id) => collectedIds.add(id));
    } else {
      visibleNodeIdSet.forEach((id) => collectedIds.add(id));
    }
  }

  return [...collectedIds];
};

const mapCanvasType = (type) => {
  switch (type) {
    case 'board':
    case 'heading':
    case 'note':
    case 'task':
    case 'ai_result':
    case 'text':
      return type;
    case 'group':
      return 'board';
    default:
      return 'text';
  }
};

const normalizeOverviewPatch = (overview, patch = {}) => ({
  active_tasks: patch.active_tasks ?? overview?.active_tasks ?? [],
  current_status: patch.current_status ?? overview?.current_status ?? '',
  key_risks: patch.key_risks ?? overview?.key_risks ?? [],
  next_milestones: patch.next_milestones ?? overview?.next_milestones ?? [],
  open_questions: patch.open_questions ?? overview?.open_questions ?? [],
  recent_decisions: patch.recent_decisions ?? overview?.recent_decisions ?? [],
  vision: patch.vision ?? overview?.vision ?? '',
});

const getProjectAccess = (db, projectId, userId) => {
  const project = getWorkspace(db, projectId);
  if (!project || project.owner_id !== userId) {
    throw new Error('Project not found or access denied.');
  }

  ensureWorkspaceProjectState(db, project.id, userId);
  return project;
};

const listFoldersForProject = (db, projectId, userId) =>
  db
    .prepare(`
      SELECT id, owner_id, project_id, title, color, parent_id, created_at, updated_at
      FROM folders
      WHERE owner_id = ? AND project_id = ?
      ORDER BY created_at ASC
    `)
    .all(userId, projectId)
    .map(rowToFolder);

const getOrCreateDefaultFolder = (db, projectId, userId) => {
  let folders = listFoldersForProject(db, projectId, userId);
  if (folders.length) {
    return folders[0];
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const title = createNextTitle(
      'General',
      folders.map((folder) => folder.title).filter((titleValue) => typeof titleValue === 'string'),
    );

    try {
      const now = nowIso();
      const folderId = newId();
      db.prepare(`
        INSERT INTO folders (id, owner_id, project_id, title, color, parent_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
      `).run(folderId, userId, projectId, title, '#3559f6', now, now);
      return getFolder(db, folderId);
    } catch (error) {
      if (!isDuplicateFolderTitleError(error)) {
        throw error;
      }

      folders = listFoldersForProject(db, projectId, userId);
      if (folders.length) {
        return folders[0];
      }
    }
  }

  throw new Error('Project has no collection to attach notes or tasks to.');
};

const getOverview = (db, projectId) => getProjectOverview(db, projectId);

const buildInClause = (values) => values.map(() => '?').join(', ');

const listCanvasItemsByIds = (db, workspaceId, ids) => {
  if (!ids.length) {
    return [];
  }

  return db
    .prepare(`
      SELECT id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta,
             created_at, updated_at
      FROM canvas_items
      WHERE workspace_id = ? AND id IN (${buildInClause(ids)})
    `)
    .all(workspaceId, ...ids)
    .map(rowToCanvasItem);
};

const listNotesByIds = (db, projectId, ids) => {
  if (!ids.length) {
    return [];
  }

  return db
    .prepare(`
      SELECT id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at
      FROM notes
      WHERE project_id = ? AND id IN (${buildInClause(ids)})
    `)
    .all(projectId, ...ids)
    .map(rowToNote);
};

const listTasksByIds = (db, projectId, ids) => {
  if (!ids.length) {
    return [];
  }

  return db
    .prepare(`
      SELECT id, owner_id, project_id, folder_id, title, description, due_date, priority, status,
             points_awarded, completed_at, created_at, updated_at
      FROM tasks
      WHERE project_id = ? AND id IN (${buildInClause(ids)})
    `)
    .all(projectId, ...ids)
    .map(rowToTask);
};

const listRecentMessages = (db, threadId, projectId) =>
  db
    .prepare(`
      SELECT id, thread_id, project_id, owner_id, role, content, tool_calls, tool_results, created_at
      FROM chat_messages
      WHERE thread_id = ? AND project_id = ?
      ORDER BY created_at DESC
      LIMIT 20
    `)
    .all(threadId, projectId)
    .map(rowToChatMessage);

const listPinsForThread = (db, threadId) =>
  db
    .prepare(`
      SELECT id, thread_id, project_id, owner_id, entity_type, entity_id, created_at
      FROM chat_context_pins
      WHERE thread_id = ?
      ORDER BY created_at ASC
    `)
    .all(threadId)
    .map(rowToChatContextPin);

const searchProjectContextFallback = (db, projectId, query, limit) => {
  const tokens = query
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .slice(0, 5);
  if (!tokens.length) {
    return [];
  }

  const likeValue = `%${tokens.join('%')}%`;
  const results = [];

  const noteRows = db
    .prepare(`
      SELECT id, title, content
      FROM notes
      WHERE project_id = ? AND (title LIKE ? OR content LIKE ?)
      ORDER BY updated_at DESC
      LIMIT ?
    `)
    .all(projectId, likeValue, likeValue, limit);
  noteRows.forEach((row, index) => {
    results.push({
      entity_id: row.id,
      entity_type: 'note',
      rank: 1 / (index + 1),
      snippet: safeString(row.content).slice(0, 280),
      title: safeString(row.title),
    });
  });

  const taskRows = db
    .prepare(`
      SELECT id, title, description
      FROM tasks
      WHERE project_id = ? AND (title LIKE ? OR coalesce(description, '') LIKE ?)
      ORDER BY updated_at DESC
      LIMIT ?
    `)
    .all(projectId, likeValue, likeValue, limit);
  taskRows.forEach((row, index) => {
    results.push({
      entity_id: row.id,
      entity_type: 'task',
      rank: 1 / (index + 1 + noteRows.length),
      snippet: safeString(row.description).slice(0, 280),
      title: safeString(row.title),
    });
  });

  return results.slice(0, limit);
};

const searchProjectContext = (db, projectId, query, limit = 8) => {
  const trimmedQuery = safeString(query).trim();
  if (!trimmedQuery) {
    return [];
  }

  try {
    return db
      .prepare(`
        SELECT entity_type, entity_id, title, snippet, rank
        FROM (
          SELECT 'note' AS entity_type, entity_id, title, substr(content, 1, 280) AS snippet,
                 (1.0 / (1.0 + abs(bm25(notes_fts)))) AS rank
          FROM notes_fts
          WHERE notes_fts MATCH ? AND project_id = ?
          UNION ALL
          SELECT 'task' AS entity_type, entity_id, title, substr(description, 1, 280) AS snippet,
                 (1.0 / (1.0 + abs(bm25(tasks_fts)))) AS rank
          FROM tasks_fts
          WHERE tasks_fts MATCH ? AND project_id = ?
          UNION ALL
          SELECT 'memory' AS entity_type, entity_id, kind AS title, substr(content, 1, 280) AS snippet,
                 (1.0 / (1.0 + abs(bm25(project_memories_fts)))) AS rank
          FROM project_memories_fts
          WHERE project_memories_fts MATCH ? AND project_id = ?
          UNION ALL
          SELECT 'chat_message' AS entity_type, entity_id, thread_title AS title, substr(content, 1, 280) AS snippet,
                 (1.0 / (1.0 + abs(bm25(chat_messages_fts)))) AS rank
          FROM chat_messages_fts
          WHERE chat_messages_fts MATCH ? AND project_id = ?
        )
        ORDER BY rank DESC, title ASC
        LIMIT ?
      `)
      .all(
        trimmedQuery,
        projectId,
        trimmedQuery,
        projectId,
        trimmedQuery,
        projectId,
        trimmedQuery,
        projectId,
        Math.max(1, Number(limit) || 8),
      );
  } catch {
    return searchProjectContextFallback(db, projectId, trimmedQuery, Math.max(1, Number(limit) || 8));
  }
};

const claimSpawnIndex = (layoutState, amount = 1) => {
  const startIndex = layoutState.nextSpawnIndex ?? 0;
  layoutState.nextSpawnIndex = startIndex + Math.max(1, amount);
  return startIndex;
};

const executeTool = async ({
  args,
  db,
  layoutState,
  name,
  projectId,
  selectedNodeIds = [],
  threadId,
  userId,
  viewport,
  visibleNodes = [],
}) => {
  switch (name) {
    case 'search_project_context':
      return searchProjectContext(db, projectId, args.query, args.limit ?? 8);
    case 'get_project_overview':
      return getOverview(db, projectId);
    case 'update_project_overview':
      return db.transaction(() => {
        const current = getOverview(db, projectId);
        const nextValues = normalizeOverviewPatch(current, args.patch);
        const now = nowIso();
        db.prepare(`
          INSERT INTO project_overviews (
            project_id, owner_id, vision, current_status, next_milestones, key_risks, open_questions,
            recent_decisions, active_tasks, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(project_id) DO UPDATE SET
            owner_id = excluded.owner_id,
            vision = excluded.vision,
            current_status = excluded.current_status,
            next_milestones = excluded.next_milestones,
            key_risks = excluded.key_risks,
            open_questions = excluded.open_questions,
            recent_decisions = excluded.recent_decisions,
            active_tasks = excluded.active_tasks,
            updated_at = excluded.updated_at
        `).run(
          projectId,
          userId,
          nextValues.vision,
          nextValues.current_status,
          jsonText(nextValues.next_milestones),
          jsonText(nextValues.key_risks),
          jsonText(nextValues.open_questions),
          jsonText(nextValues.recent_decisions),
          jsonText(nextValues.active_tasks),
          current?.created_at ?? now,
          now,
        );
        return getOverview(db, projectId);
      })();
    case 'create_canvas_nodes':
      return db.transaction(() => {
        const nodes = Array.isArray(args.nodes) ? args.nodes : [];
        const startIndex = claimSpawnIndex(layoutState, nodes.length || 1);
        const positions = distributeCanvasPositions(nodes, viewport, getViewportCenterSpawn(viewport, startIndex));
        const statement = db.prepare(`
          INSERT INTO canvas_items (
            id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const selectItem = db.prepare(`
          SELECT id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
          FROM canvas_items
          WHERE id = ?
        `);
        const now = nowIso();
        const createdItems = [];

        nodes.forEach((node, index) => {
          const itemId = newId();
          const position = positions[index] ?? getViewportCenterSpawn(viewport, startIndex + index);
          const content = resolveEntityContent(node);
          const title = resolveEntityTitle(node?.title, content, 'Untitled node');
          statement.run(
            itemId,
            projectId,
            userId,
            mapCanvasType(node?.type),
            title,
            content,
            Number.isFinite(node?.x) ? node.x : position.x,
            Number.isFinite(node?.y) ? node.y : position.y,
            Number.isFinite(node?.width) ? node.width : 320,
            Number.isFinite(node?.height) ? node.height : 220,
            jsonText({
              ...(normalizeToolObject(node?.meta) ?? {}),
              semantic_type: node?.type,
            }),
            now,
            now,
          );
          createdItems.push(rowToCanvasItem(selectItem.get(itemId)));
        });

        return createdItems;
      })();
    case 'update_canvas_nodes':
      return db.transaction(() => {
        const updates = Array.isArray(args.updates) ? args.updates : [];
        const results = [];
        const selectItem = db.prepare(`
          SELECT id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
          FROM canvas_items
          WHERE id = ? AND workspace_id = ?
          LIMIT 1
        `);

        for (const update of updates) {
          if (!isUuid(update?.id)) {
            continue;
          }

          const current = rowToCanvasItem(selectItem.get(update.id, projectId));
          if (!current) {
            continue;
          }

          const nextMeta =
            update.meta && typeof update.meta === 'object' && !Array.isArray(update.meta)
              ? update.meta
              : current.meta;

          db.prepare(`
            UPDATE canvas_items
            SET title = ?, content = ?, position_x = ?, position_y = ?, width = ?, height = ?, meta = ?, type = ?, updated_at = ?
            WHERE id = ?
          `).run(
            typeof update.title === 'string' ? update.title : current.title,
            typeof update.content === 'string' ? update.content : current.content,
            Number.isFinite(update.x) ? update.x : current.position_x,
            Number.isFinite(update.y) ? update.y : current.position_y,
            Number.isFinite(update.width) ? update.width : current.width,
            Number.isFinite(update.height) ? update.height : current.height,
            jsonText(nextMeta),
            typeof update.type === 'string' ? mapCanvasType(update.type) : current.type,
            nowIso(),
            update.id,
          );

          results.push(rowToCanvasItem(selectItem.get(update.id, projectId)));
        }

        return results.filter(Boolean);
      })();
    case 'delete_canvas_nodes':
      return db.transaction(() => {
        const ids = resolveDeleteCanvasNodeIds({ args, selectedNodeIds, visibleNodes });
        if (!ids.length) {
          return [];
        }

        const deleted = listCanvasItemsByIds(db, projectId, ids);
        db.prepare(`
          DELETE FROM canvas_items
          WHERE workspace_id = ? AND id IN (${buildInClause(ids)})
        `).run(projectId, ...ids);
        return deleted;
      })();
    case 'create_note':
      return db.transaction(() => {
        const notePayloads = coerceNotePayloads(args);
        if (!notePayloads.length) {
          throw new Error('create_note is missing a valid note payload.');
        }

        const startIndex = claimSpawnIndex(layoutState, notePayloads.length);
        const positions = distributeCanvasPositions(
          notePayloads,
          viewport,
          getViewportCenterSpawn(viewport, startIndex),
        );
        const results = [];

        for (const [index, notePayload] of notePayloads.entries()) {
          const requestedFolder =
            typeof notePayload.folder_id === 'string' ? getFolder(db, notePayload.folder_id) : null;
          const folder =
            requestedFolder && requestedFolder.owner_id === userId && requestedFolder.project_id === projectId
              ? requestedFolder
              : getOrCreateDefaultFolder(db, projectId, userId);

          const noteId = newId();
          const now = nowIso();
          const content = safeString(notePayload.content);
          const title = resolveEntityTitle(notePayload.title, content, 'Untitled note');
          const tags = Array.isArray(notePayload.tags)
            ? notePayload.tags.filter((entry) => typeof entry === 'string')
            : [];

          db.prepare(`
            INSERT INTO notes (id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
          `).run(noteId, userId, projectId, folder.id, title, content, jsonText(tags), now, now);

          const createdNote = getNote(db, noteId);
          awardNotePoints(db, createdNote);
          refreshNoteFts(db, noteId);

          const resolvedPosition =
            typeof notePayload.x === 'number' && typeof notePayload.y === 'number'
              ? { x: notePayload.x, y: notePayload.y }
              : positions[index] ?? getViewportCenterSpawn(viewport, startIndex + index);

          const existingItem = db.prepare(`
            SELECT id
            FROM canvas_items
            WHERE workspace_id = ? AND type = 'note' AND json_extract(meta, '$.note_id') = ?
            LIMIT 1
          `).get(projectId, noteId);

          if (existingItem?.id) {
            throw new Error('duplicate key value violates unique constraint "canvas_items_workspace_note_unique"');
          }

          db.prepare(`
            INSERT INTO canvas_items (
              id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
            ) VALUES (?, ?, ?, 'note', ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            newId(),
            projectId,
            userId,
            createdNote.title,
            createdNote.content,
            resolvedPosition.x,
            resolvedPosition.y,
            Number.isFinite(notePayload.width) ? notePayload.width : 320,
            Number.isFinite(notePayload.height) ? notePayload.height : 220,
            jsonText({
              folder_id: folder.id,
              note_id: createdNote.id,
            }),
            now,
            now,
          );

          results.push(getNote(db, noteId));
        }

        return results.length === 1 ? results[0] : results;
      })();
    case 'update_note':
      return db.transaction(() => {
        const note = getNote(db, args.noteId, projectId);
        if (!note || note.owner_id !== userId) {
          throw new Error('Note not found.');
        }

        const patch = normalizeToolObject(args.patch) ?? {};
        const nextFolderId =
          typeof patch.folder_id === 'string' && getFolder(db, patch.folder_id)?.project_id === projectId
            ? patch.folder_id
            : note.folder_id;
        const nextProjectId = typeof patch.project_id === 'string' ? patch.project_id : note.project_id;
        const nextTitle = typeof patch.title === 'string' ? patch.title : note.title;
        const nextContent = typeof patch.content === 'string' ? patch.content : note.content;
        const nextTags = Array.isArray(patch.tags)
          ? patch.tags.filter((entry) => typeof entry === 'string')
          : note.tags;
        const nextIsPinned = typeof patch.is_pinned === 'boolean' ? patch.is_pinned : note.is_pinned;

        if (nextIsPinned) {
          ensureNotePinLimit(db, note.owner_id, nextFolderId, note.id);
        }

        db.prepare(`
          UPDATE notes
          SET folder_id = ?, title = ?, content = ?, tags = ?, is_pinned = ?, project_id = ?, updated_at = ?
          WHERE id = ?
        `).run(
          nextFolderId,
          safeTrimmedString(nextTitle, note.title),
          nextContent,
          jsonText(nextTags),
          boolToInt(nextIsPinned),
          nextProjectId,
          nowIso(),
          note.id,
        );

        const updatedNote = getNote(db, note.id);
        refreshNoteFts(db, note.id);
        updateNoteCanvasBindings(db, updatedNote);
        return updatedNote;
      })();
    case 'create_tasks':
      return db.transaction(() => {
        const taskEntries = coerceTaskEntries(args);
        if (!taskEntries.length) {
          throw new Error('create_tasks is missing a valid tasks payload.');
        }

        const startIndex = claimSpawnIndex(layoutState, taskEntries.length);
        const positions = distributeCanvasPositions(
          taskEntries,
          viewport,
          getViewportCenterSpawn(viewport, startIndex),
        );
        const results = [];

        for (const [index, task] of taskEntries.entries()) {
          const requestedFolder =
            typeof task.folder_id === 'string' ? getFolder(db, task.folder_id) : null;
          const folder =
            requestedFolder && requestedFolder.owner_id === userId && requestedFolder.project_id === projectId
              ? requestedFolder
              : getOrCreateDefaultFolder(db, projectId, userId);

          const taskId = newId();
          const now = nowIso();
          const status = normalizeTaskStatus(task.status, 'open');
          const completedAt = status === 'done' ? now : null;
          const description = typeof task.description === 'string' ? task.description : null;
          const title = resolveEntityTitle(task.title, description, 'Untitled task');

          db.prepare(`
            INSERT INTO tasks (
              id, owner_id, project_id, folder_id, title, description, due_date, priority, status,
              points_awarded, completed_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
          `).run(
            taskId,
            userId,
            projectId,
            folder.id,
            title,
            description,
            typeof task.due_date === 'string' ? task.due_date : null,
            normalizeTaskPriority(task.priority, 'medium'),
            status,
            completedAt,
            now,
            now,
          );

          const createdTask = getTask(db, taskId);
          applyTaskCompletionRewards(db, createdTask);
          refreshTaskFts(db, taskId);

          const resolvedPosition = positions[index] ?? getViewportCenterSpawn(viewport, startIndex + index);
          const existingItem = db.prepare(`
            SELECT id
            FROM canvas_items
            WHERE workspace_id = ? AND type = 'task' AND json_extract(meta, '$.task_id') = ?
            LIMIT 1
          `).get(projectId, taskId);

          if (existingItem?.id) {
            throw new Error('duplicate key value violates unique constraint "canvas_items_workspace_task_unique"');
          }

          db.prepare(`
            INSERT INTO canvas_items (
              id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
            ) VALUES (?, ?, ?, 'task', ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            newId(),
            projectId,
            userId,
            createdTask.title,
            createdTask.description ?? '',
            typeof task.x === 'number' ? task.x : resolvedPosition.x,
            typeof task.y === 'number' ? task.y : resolvedPosition.y,
            Number.isFinite(task.width) ? task.width : 320,
            Number.isFinite(task.height) ? task.height : 220,
            jsonText({
              folder_id: folder.id,
              task_id: createdTask.id,
            }),
            now,
            now,
          );

          results.push(getTask(db, taskId));
        }

        return results;
      })();
    case 'update_task':
      return db.transaction(() => {
        const task = getTask(db, args.taskId);
        if (!task || task.owner_id !== userId || task.project_id !== projectId) {
          throw new Error('Task not found.');
        }

        const patch = normalizeToolObject(args.patch) ?? {};
        const nextStatus =
          typeof patch.status === 'string'
            ? normalizeTaskStatus(patch.status, task.status)
            : normalizeTaskStatus(task.status, 'open');
        const nextDescription =
          patch.description === null
            ? null
            : typeof patch.description === 'string'
              ? patch.description
              : task.description;
        const nextDueDate =
          patch.due_date === null ? null : typeof patch.due_date === 'string' ? patch.due_date : task.due_date;
        const nextFolderId =
          typeof patch.folder_id === 'string' && getFolder(db, patch.folder_id)?.project_id === projectId
            ? patch.folder_id
            : task.folder_id;
        const nextPriority =
          typeof patch.priority === 'string'
            ? normalizeTaskPriority(patch.priority, task.priority)
            : normalizeTaskPriority(task.priority, 'medium');
        const nextProjectId = typeof patch.project_id === 'string' ? patch.project_id : task.project_id;
        const nextTitle = typeof patch.title === 'string' ? patch.title : task.title;
        const completedAt =
          task.status !== 'done' && nextStatus === 'done'
            ? nowIso()
            : nextStatus === 'done'
              ? task.completed_at ?? nowIso()
              : null;
        const pointsAwarded = task.status !== 'done' && nextStatus === 'done' ? false : task.points_awarded;

        db.prepare(`
          UPDATE tasks
          SET description = ?, due_date = ?, folder_id = ?, priority = ?, project_id = ?, status = ?,
              title = ?, completed_at = ?, points_awarded = ?, updated_at = ?
          WHERE id = ?
        `).run(
          nextDescription,
          nextDueDate,
          nextFolderId,
          nextPriority,
          nextProjectId,
          nextStatus,
          safeTrimmedString(nextTitle, task.title),
          completedAt,
          boolToInt(pointsAwarded),
          nowIso(),
          task.id,
        );

        const updatedTask = getTask(db, task.id);
        applyTaskCompletionRewards(db, updatedTask);
        refreshTaskFts(db, task.id);
        updateTaskCanvasBindings(db, updatedTask);
        return getTask(db, task.id);
      })();
    case 'link_entities':
      return db.transaction(() => {
        const results = [];
        const links = Array.isArray(args.links) ? args.links : [];
        const selectConnection = db.prepare(`
          SELECT id, workspace_id, owner_id, source_item_id, target_item_id, label, created_at, updated_at
          FROM canvas_connections
          WHERE id = ?
          LIMIT 1
        `);

        for (const link of links) {
          if (!link || typeof link !== 'object') {
            continue;
          }

          if (link.source_type === 'canvas_node' && link.target_type === 'canvas_node') {
            const sourceId = safeString(link.source_id).trim();
            const targetId = safeString(link.target_id).trim();
            if (!sourceId || !targetId || sourceId === targetId) {
              continue;
            }

            const existingConnection = db.prepare(`
              SELECT id
              FROM canvas_connections
              WHERE workspace_id = ? AND source_item_id = ? AND target_item_id = ?
              LIMIT 1
            `).get(projectId, sourceId, targetId);

            if (existingConnection?.id) {
              results.push(rowToCanvasConnection(selectConnection.get(existingConnection.id)));
              continue;
            }

            const connectionId = newId();
            const now = nowIso();
            db.prepare(`
              INSERT INTO canvas_connections (
                id, workspace_id, owner_id, source_item_id, target_item_id, label, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              connectionId,
              projectId,
              userId,
              sourceId,
              targetId,
              typeof link.label === 'string' ? link.label : null,
              now,
              now,
            );
            results.push(rowToCanvasConnection(selectConnection.get(connectionId)));
            continue;
          }

          const memoryId = newId();
          const now = nowIso();
          db.prepare(`
            INSERT INTO project_memories (
              id, project_id, thread_id, owner_id, scope, kind, content, source_entity_type,
              source_entity_id, metadata, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            memoryId,
            projectId,
            threadId,
            userId,
            'project',
            'entity_link',
            `Linked ${safeString(link.source_type)}:${safeString(link.source_id)} -> ${safeString(link.target_type)}:${safeString(link.target_id)}`,
            typeof link.source_type === 'string' ? link.source_type : null,
            typeof link.source_id === 'string' ? link.source_id : null,
            jsonText({ label: typeof link.label === 'string' ? link.label : null }),
            now,
            now,
          );
          refreshProjectMemoryFts(db, memoryId);
          results.push(
            rowToProjectMemory(
              db.prepare(`
                SELECT id, project_id, thread_id, owner_id, scope, kind, content, source_entity_type,
                       source_entity_id, metadata, created_at, updated_at
                FROM project_memories
                WHERE id = ?
                LIMIT 1
              `).get(memoryId),
            ),
          );
        }

        return results;
      })();
    case 'save_chat_summary':
      return db.transaction(() => {
        const now = nowIso();
        db.prepare(`
          UPDATE chat_threads
          SET summary = ?, last_active_at = ?, updated_at = ?
          WHERE id = ? AND project_id = ? AND owner_id = ?
        `).run(
          safeString(args.summary),
          now,
          now,
          threadId,
          projectId,
          userId,
        );
        refreshChatMessagesFtsForThread(db, threadId);
        return getChatThread(db, threadId);
      })();
    case 'pin_context_to_chat':
      return db.transaction(() => {
        const requestedPins = Array.isArray(args.pins) ? args.pins : [];
        const uniquePins = [];
        const seenPins = new Set();

        for (const pin of requestedPins) {
          if (!pin || typeof pin !== 'object') {
            continue;
          }

          const entityId = safeString(pin.entityId).trim();
          const entityType = safeString(pin.entityType).trim();
          if (!entityId || !entityType) {
            continue;
          }

          const key = `${entityType}:${entityId}`;
          if (seenPins.has(key)) {
            continue;
          }

          seenPins.add(key);
          uniquePins.push({ entityId, entityType });
        }

        if (!uniquePins.length) {
          return listPinsForThread(db, threadId);
        }

        const statement = db.prepare(`
          INSERT OR IGNORE INTO chat_context_pins (id, thread_id, project_id, owner_id, entity_type, entity_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        const now = nowIso();

        uniquePins.forEach((pin) => {
          statement.run(newId(), threadId, projectId, userId, pin.entityType, pin.entityId, now);
        });

        return listPinsForThread(db, threadId);
      })();
    default:
      throw new Error(`Unsupported tool: ${name}`);
  }
};

const TOOL_PLAN_NAMES = [
  'create_canvas_nodes',
  'update_canvas_nodes',
  'delete_canvas_nodes',
  'create_note',
  'update_note',
  'create_tasks',
  'update_task',
  'link_entities',
];

const TOOL_PLAN_NAME_SET = new Set(TOOL_PLAN_NAMES);
const CLIENT_STREAM_TOOL_NAME_SET = new Set([
  'create_canvas_nodes',
  'create_note',
  'create_tasks',
]);
const ALLOWED_NODE_TYPE_SET = new Set(['heading', 'note', 'task', 'text']);
const geminiNextAllowedAtByModel = new Map();

const STRUCTURED_TOOL_DESCRIPTIONS = {
  create_canvas_nodes: 'Create semantic canvas nodes in the current project.',
  create_note: 'Create a project note and optionally place it on the canvas.',
  create_tasks: 'Create one or more project tasks and optionally place them on the canvas.',
  delete_canvas_nodes: 'Delete existing canvas nodes by id.',
  link_entities: 'Create links between canvas nodes or related entities.',
  update_canvas_nodes: 'Update existing canvas nodes by id.',
  update_note: 'Update an existing project note by id.',
  update_task: 'Update an existing project task by id.',
};

const STRUCTURED_TOOL_CATALOG = TOOL_PLAN_NAMES.map(
  (name) => `- ${name}: ${STRUCTURED_TOOL_DESCRIPTIONS[name]}`,
).join('\n');

const STRUCTURED_RESPONSE_SCHEMA = {
  additionalProperties: false,
  properties: {
    assistantMessage: {
      description: 'Short final assistant message shown to the user after local tool execution.',
      type: 'string',
    },
    pinContext: {
      description: 'Entities that should be pinned to the active chat thread.',
      items: {
        additionalProperties: false,
        properties: {
          entityId: { type: 'string' },
          entityType: { type: 'string' },
        },
        required: ['entityId', 'entityType'],
        type: 'object',
      },
      type: 'array',
    },
    projectOverviewPatch: {
      additionalProperties: false,
      properties: {
        active_tasks: { items: { type: 'string' }, type: 'array' },
        current_status: { type: 'string' },
        key_risks: { items: { type: 'string' }, type: 'array' },
        next_milestones: { items: { type: 'string' }, type: 'array' },
        open_questions: { items: { type: 'string' }, type: 'array' },
        recent_decisions: { items: { type: 'string' }, type: 'array' },
        vision: { type: 'string' },
      },
      type: ['object', 'null'],
    },
    threadSummary: {
      description: 'Updated rolling summary for the active chat thread.',
      type: 'string',
    },
    toolCalls: {
      description: 'Persistent mutations to execute locally after this single model response.',
      items: {
        additionalProperties: false,
        properties: {
          args: {
            additionalProperties: true,
            type: 'object',
          },
          name: {
            enum: TOOL_PLAN_NAMES,
            type: 'string',
          },
        },
        required: ['name', 'args'],
        type: 'object',
      },
      type: 'array',
    },
  },
  required: ['assistantMessage', 'pinContext', 'projectOverviewPatch', 'threadSummary', 'toolCalls'],
  type: 'object',
};

const parseDurationToMs = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  const match = value.trim().match(/^([\d.]+)(ms|s|m|h)$/i);
  if (!match) {
    return null;
  }

  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  switch (match[2].toLowerCase()) {
    case 'ms':
      return Math.ceil(amount);
    case 's':
      return Math.ceil(amount * 1000);
    case 'm':
      return Math.ceil(amount * 60 * 1000);
    case 'h':
      return Math.ceil(amount * 60 * 60 * 1000);
    default:
      return null;
  }
};

const createRateLimitPayload = ({ model, providerMessage, quotaValue, retryAfterMs }) => {
  const normalizedRetryAfterMs = Math.max(Math.ceil(retryAfterMs), 1000);
  return {
    errorType: 'rate_limit',
    model,
    ...(typeof quotaValue === 'number' ? { quotaValue } : {}),
    providerMessage,
    retryAfterMs: normalizedRetryAfterMs,
    retryAt: new Date(Date.now() + normalizedRetryAfterMs).toISOString(),
  };
};

const getActiveGeminiCooldown = (model) => {
  const now = Date.now();
  const nextAllowedAt = geminiNextAllowedAtByModel.get(model) ?? 0;
  if (nextAllowedAt <= now) {
    return null;
  }

  return createRateLimitPayload({
    model,
    providerMessage: `Gemini free-tier cooldown active. Retry in ${Math.max(1, Math.ceil((nextAllowedAt - now) / 1000))}s.`,
    retryAfterMs: nextAllowedAt - now,
  });
};

const reserveGeminiSlot = (model, minimumIntervalMs) => {
  const activeCooldown = getActiveGeminiCooldown(model);
  if (activeCooldown) {
    return activeCooldown;
  }

  geminiNextAllowedAtByModel.set(model, Date.now() + minimumIntervalMs);
  return null;
};

const extendGeminiCooldown = (model, retryAfterMs, minimumIntervalMs) => {
  const currentNextAllowedAt = geminiNextAllowedAtByModel.get(model) ?? 0;
  const nextAllowedAt = Date.now() + Math.max(retryAfterMs, minimumIntervalMs);
  geminiNextAllowedAtByModel.set(model, Math.max(currentNextAllowedAt, nextAllowedAt));
};

const extractGeminiRateLimitPayload = (payload, fallback) => {
  if (!payload || typeof payload !== 'object' || !payload.error || typeof payload.error !== 'object') {
    return null;
  }

  const details = Array.isArray(payload.error.details) ? payload.error.details : [];
  const retryInfo = details.find((detail) => detail?.['@type'] === 'type.googleapis.com/google.rpc.RetryInfo');
  const quotaFailure = details.find((detail) => detail?.['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure');
  const quotaViolation = Array.isArray(quotaFailure?.violations) ? quotaFailure.violations[0] : null;
  const retryAfterMs =
    parseDurationToMs(typeof retryInfo?.retryDelay === 'string' ? retryInfo.retryDelay : '') ??
    fallback.geminiMinRequestIntervalMs;

  return createRateLimitPayload({
    model:
      typeof quotaViolation?.quotaDimensions?.model === 'string'
        ? quotaViolation.quotaDimensions.model
        : fallback.geminiModel,
    providerMessage:
      typeof payload.error.message === 'string' && payload.error.message.trim()
        ? payload.error.message.trim()
        : 'Gemini free-tier limit reached. Please retry shortly.',
    quotaValue:
      typeof quotaViolation?.quotaValue === 'string' && quotaViolation.quotaValue.trim()
        ? Number.parseInt(quotaViolation.quotaValue, 10)
        : undefined,
    retryAfterMs,
  });
};

class GeminiRateLimitError extends Error {
  constructor(payload) {
    super(payload.providerMessage);
    this.name = 'GeminiRateLimitError';
    this.payload = payload;
  }
}

const normalizeStringArray = (value) =>
  Array.isArray(value) ? value.filter((entry) => typeof entry === 'string' && entry.trim()) : [];

const normalizeOverviewPlan = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const patch = {};
  if (typeof value.vision === 'string') {
    patch.vision = value.vision;
  }
  if (typeof value.current_status === 'string') {
    patch.current_status = value.current_status;
  }
  if (Array.isArray(value.active_tasks)) {
    patch.active_tasks = normalizeStringArray(value.active_tasks);
  }
  if (Array.isArray(value.key_risks)) {
    patch.key_risks = normalizeStringArray(value.key_risks);
  }
  if (Array.isArray(value.next_milestones)) {
    patch.next_milestones = normalizeStringArray(value.next_milestones);
  }
  if (Array.isArray(value.open_questions)) {
    patch.open_questions = normalizeStringArray(value.open_questions);
  }
  if (Array.isArray(value.recent_decisions)) {
    patch.recent_decisions = normalizeStringArray(value.recent_decisions);
  }

  return Object.keys(patch).length ? patch : null;
};

const normalizeToolCalls = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return [];
    }

    const name = typeof entry.name === 'string' ? entry.name : '';
    if (!TOOL_PLAN_NAME_SET.has(name)) {
      return [];
    }

    let args = {};
    if (entry.args && typeof entry.args === 'object') {
      if (Array.isArray(entry.args)) {
        switch (name) {
          case 'create_note':
            args = { notes: entry.args };
            break;
          case 'create_tasks':
            args = { tasks: entry.args };
            break;
          case 'create_canvas_nodes':
            args = { nodes: entry.args };
            break;
          default:
            args = {};
            break;
        }
      } else {
        args = entry.args;
      }
    } else if (typeof entry.args === 'string') {
      switch (name) {
        case 'create_note':
          args = { content: entry.args };
          break;
        case 'create_tasks':
          args = { title: entry.args };
          break;
        case 'create_canvas_nodes':
          args = { nodes: [{ content: entry.args, type: 'text' }] };
          break;
        default:
          args = {};
          break;
      }
    }

    return [{
      args,
      name,
    }];
  });
};

const normalizePinContext = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set();
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return [];
    }

    const entityId = typeof entry.entityId === 'string' ? entry.entityId.trim() : '';
    const entityType = typeof entry.entityType === 'string' ? entry.entityType.trim() : '';
    if (!entityId || !entityType || !isUuid(entityId)) {
      return [];
    }

    const key = `${entityType}:${entityId}`;
    if (seen.has(key)) {
      return [];
    }

    seen.add(key);
    return [{ entityId, entityType }];
  });
};

const normalizeCanvasNodeEntry = (value) => {
  const candidate = normalizeToolObject(value);
  if (!candidate) {
    return null;
  }

  const title =
    typeof candidate.title === 'string'
      ? candidate.title
      : typeof candidate.name === 'string'
        ? candidate.name
        : typeof candidate.heading === 'string'
          ? candidate.heading
          : typeof candidate.label === 'string'
            ? candidate.label
            : undefined;
  const content = resolveEntityContent(candidate) || undefined;
  const semanticType =
    typeof candidate.type === 'string'
      ? candidate.type
      : typeof candidate.semantic_type === 'string'
        ? candidate.semantic_type
        : typeof candidate.semanticType === 'string'
          ? candidate.semanticType
          : undefined;
  const section =
    normalizePlaybackSectionHint(candidate.section) ??
    normalizePlaybackSectionHint(candidate.section_name) ??
    normalizePlaybackSectionHint(candidate.sectionName) ??
    normalizePlaybackSectionHint(candidate.placement) ??
    normalizePlaybackSectionHint(candidate.placement_hint) ??
    normalizePlaybackSectionHint(candidate.placementHint) ??
    undefined;
  const variant =
    semanticType === 'heading' ||
    candidate?.meta?.variant === 'h1' ||
    section === 'header'
      ? 'h1'
      : typeof candidate?.meta?.variant === 'string'
        ? candidate.meta.variant
        : undefined;

  return {
    ...candidate,
    ...(title !== undefined ? { title } : {}),
    ...(content !== undefined ? { content } : {}),
    ...(semanticType !== undefined ? { type: semanticType } : {}),
    ...(section !== undefined ? { section } : {}),
    ...(variant !== undefined
      ? {
          meta: {
            ...(normalizeToolObject(candidate.meta) ?? {}),
            variant,
          },
        }
      : {}),
  };
};

const normalizeCanvasNodeEntries = (args) => {
  if (Array.isArray(args)) {
    return args.map((entry) => normalizeCanvasNodeEntry(entry)).filter(Boolean);
  }

  return normalizeToolObjectArray(args?.nodes)
    .map((entry) => normalizeCanvasNodeEntry(entry))
    .filter(Boolean);
};

const normalizeAllowedNodeTypes = (value) => {
  if (!Array.isArray(value)) {
    return ['heading', 'note', 'task', 'text'];
  }

  const allowedNodeTypes = value.filter(
    (entry) => typeof entry === 'string' && ALLOWED_NODE_TYPE_SET.has(entry),
  );

  return allowedNodeTypes.length ? [...new Set(allowedNodeTypes)] : ['heading', 'note', 'task', 'text'];
};

const inferPlaybackSection = ({ content = '', title = '', type }) => {
  const haystack = `${safeString(title)} ${safeString(content)}`.toLowerCase();

  if (type === 'task') {
    return 'tasks';
  }

  if (type === 'note') {
    if (/\b(risk|risks)\b/.test(haystack)) {
      return 'risks';
    }

    if (/\b(question|questions|open question|open questions)\b/.test(haystack)) {
      return 'questions';
    }

    if (/\b(feature|features|core function|core functions)\b/.test(haystack)) {
      return 'features';
    }

    if (/\b(roadmap|phase|phases|mvp|launch)\b/.test(haystack)) {
      return 'roadmap';
    }

    if (/\b(overview|summary|description|product)\b/.test(haystack)) {
      return 'overview';
    }

    return 'notes';
  }

  if (type === 'heading') {
    return 'header';
  }

  if (/\b(feature|features|core function|core functions)\b/.test(haystack)) {
    return 'features';
  }

  if (/\b(roadmap|phase|phases|mvp|launch)\b/.test(haystack)) {
    return 'roadmap';
  }

  if (/\b(risk|risks)\b/.test(haystack)) {
    return 'risks';
  }

  if (/\b(question|questions|open question|open questions)\b/.test(haystack)) {
    return 'questions';
  }

  if (/\b(overview|summary|description|product)\b/.test(haystack)) {
    return 'overview';
  }

  return 'custom';
};

const toolCallToClientActions = (toolCall) => {
  if (!toolCall || typeof toolCall !== 'object') {
    return [];
  }

  switch (toolCall.name) {
    case 'create_note':
      return coerceNotePayloads(toolCall.args).map((note) => ({
        content: safeString(note.content),
        folderId: typeof note.folder_id === 'string' ? note.folder_id : undefined,
        title: resolveEntityTitle(note.title, note.content, 'Untitled note'),
        type: 'create_note',
        ...(typeof note.x === 'number' && typeof note.y === 'number'
          ? { x: note.x, y: note.y }
          : {}),
      }));
    case 'create_tasks':
      return coerceTaskEntries(toolCall.args).map((task) => ({
        description: typeof task.description === 'string' ? task.description : '',
        folderId: typeof task.folder_id === 'string' ? task.folder_id : undefined,
        priority: normalizeTaskPriority(task.priority, 'medium'),
        title: resolveEntityTitle(task.title, task.description, 'Untitled task'),
        type: 'create_task',
        ...(typeof task.x === 'number' && typeof task.y === 'number'
          ? { x: task.x, y: task.y }
          : {}),
      }));
    case 'create_canvas_nodes':
      return normalizeCanvasNodeEntries(toolCall.args).map((node) => {
        const mappedType = mapCanvasType(node?.type);
        const content = resolveEntityContent(node);
        const title = resolveEntityTitle(node?.title, content, 'Untitled node');
        const position =
          typeof node?.x === 'number' && typeof node?.y === 'number'
            ? { x: node.x, y: node.y }
            : {};

        if (mappedType === 'note') {
          return {
            content,
            title,
            type: 'create_note',
            ...position,
          };
        }

        if (mappedType === 'task') {
          return {
            description: content,
            priority: normalizeTaskPriority(node?.priority, 'medium'),
            title,
            type: 'create_task',
            ...position,
          };
        }

        return {
          content,
          title,
          type:
            mappedType === 'board'
              ? 'create_board'
              : mappedType === 'ai_result'
                ? 'create_ai_result'
                : 'create_text',
          ...((mappedType === 'text' || mappedType === 'heading')
            ? {
                variant:
                  mappedType === 'heading' ||
                  (typeof node?.meta?.variant === 'string' && node.meta.variant === 'h1')
                    ? 'h1'
                    : 'body',
              }
            : {}),
          ...position,
        };
      });
    default:
      return [];
  }
};

const toolCallToPlaybackSteps = (toolCall) => {
  if (!toolCall || typeof toolCall !== 'object') {
    return [];
  }

  switch (toolCall.name) {
    case 'create_note':
      return coerceNotePayloads(toolCall.args).map((note) => {
        const content = safeString(note.content);
        const title = resolveEntityTitle(note.title, content, 'Untitled note');
        return {
          content,
          folderId: typeof note.folder_id === 'string' ? note.folder_id : undefined,
          section: resolvePlaybackSectionFromCandidate({
            candidate: note,
            content,
            fallback: 'notes',
            title,
            type: 'note',
          }),
          title,
          type: 'note',
        };
      });
    case 'create_tasks':
      return coerceTaskEntries(toolCall.args).map((task) => {
        const content = typeof task.description === 'string' ? task.description : '';
        const title = resolveEntityTitle(task.title, task.description, 'Untitled task');
        return {
          content,
          folderId: typeof task.folder_id === 'string' ? task.folder_id : undefined,
          priority: normalizeTaskPriority(task.priority, 'medium'),
          section: resolvePlaybackSectionFromCandidate({
            candidate: task,
            content,
            fallback: 'tasks',
            title,
            type: 'task',
          }),
          status: normalizeTaskStatus(task.status, 'open'),
          title,
          type: 'task',
        };
      });
    case 'create_canvas_nodes':
      return normalizeCanvasNodeEntries(toolCall.args).map((node) => {
        const mappedType = mapCanvasType(node?.type);
        const content = resolveEntityContent(node);
        const title = resolveEntityTitle(node?.title, content, 'Untitled node');

        if (mappedType === 'note') {
          return {
            content,
            section: resolvePlaybackSectionFromCandidate({
              candidate: node,
              content,
              fallback: 'notes',
              title,
              type: 'note',
            }),
            title,
            type: 'note',
          };
        }

        if (mappedType === 'task') {
          return {
            content,
            priority: normalizeTaskPriority(node?.priority, 'medium'),
            section: resolvePlaybackSectionFromCandidate({
              candidate: node,
              content,
              fallback: 'tasks',
              title,
              type: 'task',
            }),
            status: normalizeTaskStatus(node?.status, 'open'),
            title,
            type: 'task',
          };
        }

        const playbackType =
          mappedType === 'heading' || (mappedType === 'text' && node?.meta?.variant === 'h1')
            ? 'heading'
            : 'text';

        return {
          content,
          section: resolvePlaybackSectionFromCandidate({
            candidate: node,
            content,
            fallback: playbackType === 'heading' ? 'header' : 'custom',
            title,
            type: playbackType,
          }),
          title,
          type: playbackType,
        };
      });
    default:
      return [];
  }
};

const buildModelInstructionText = ({ allowedNodeTypes, contextText }) =>
  [
    'You are the infinityNotes project copilot.',
    'You receive enough project context up front and must respond with one JSON object matching the response schema.',
    'Return only valid JSON. Do not wrap it in markdown fences or add any explanatory text.',
    'There will be no second model call, so decide everything in this one response.',
    'Treat the latest user message as a delta request, not a request to replay the entire project or previous assistant outputs.',
    'Never recreate, restate, or duplicate blocks, notes, tasks, sections, plans, or structures that already exist in the visible canvas, selected nodes, pinned context, retrieval hits, thread summary, or recent history unless the user explicitly asks to regenerate, replace, duplicate, or rebuild them.',
    'If the user asks to add more, continue from the existing project state and create only the new missing pieces needed for that latest request.',
    'Before emitting any create_* toolCall, check whether an equivalent item already exists in the provided context. If it already exists, prefer no-op or update_* instead of creating a duplicate.',
    'Recent history is reference only. Never turn earlier user requests from history into fresh toolCalls unless the latest user message explicitly asks to revisit them.',
    'If an earlier request already produced content, assume that content already exists unless the latest user message clearly says to remake it.',
    'Use toolCalls only for persistent mutations that should happen after this response.',
    'For visual project-building requests, order create toolCalls in the exact build order you want the client to play back.',
    'Prefer small, logically progressive visual creation steps over one giant batch. Each created block should feel like a clear next step in the plan.',
    'When the user describes where something should go, encode that intent semantically in tool args using fields like "section", "placement", or "placementHint" with values such as header, overview, features, roadmap, questions, risks, notes, or tasks.',
    'If the user asks for a plan title, main heading, headline, or top header, create it as a heading/text block for the header section, not as a note.',
    'If the user asks for notes under a header or tasks in a tasks area, keep those as separate create steps with the correct section hints instead of merging them into one generic block.',
    'Do not rely on x/y coordinates for structured project builds. The client owns layout.',
    `Only create these visual node types unless the user explicitly asks otherwise: ${allowedNodeTypes.join(', ')}.`,
    'Never create disallowed visual node types.',
    'For delete_canvas_nodes, prefer exact ids from Selected nodes detail or Visible nodes detail. If the user wants to clear the current canvas, use scope "visible". If the user wants to delete selected elements, use scope "selected".',
    'Use threadSummary to keep the chat compact.',
    'Use projectOverviewPatch when the project overview should change.',
    'Use pinContext only for the most relevant entities that should stay attached to the thread.',
    'Keep assistantMessage concise and user-facing.',
    '',
    'Supported toolCalls:',
    STRUCTURED_TOOL_CATALOG,
    '',
    'Current context:',
    contextText,
  ].join('\n');

const buildGeminiRequestContents = ({ allowedNodeTypes, contents, contextText, geminiModel }) => {
  if (modelSupportsSystemInstruction(geminiModel)) {
    return contents;
  }

  return [
    {
      parts: [
        {
          text: `${buildModelInstructionText({ allowedNodeTypes, contextText })}\n\nUser request follows in the next message.`,
        },
      ],
      role: 'user',
    },
    ...contents,
  ];
};

const extractText = (parts = []) =>
  parts
    .filter((part) => typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim();

const callGemini = async ({ allowedNodeTypes, contents, contextText, runtimeConfig }) => {
  const reservedCooldown = reserveGeminiSlot(
    runtimeConfig.geminiModel,
    runtimeConfig.geminiMinRequestIntervalMs,
  );
  if (reservedCooldown) {
    throw new GeminiRateLimitError(reservedCooldown);
  }

  const requestContents = buildGeminiRequestContents({
    allowedNodeTypes,
    contents,
    contextText,
    geminiModel: runtimeConfig.geminiModel,
  });
  const requestBody = {
    contents: requestContents,
    generationConfig: {
      temperature: 0.2,
      ...(modelSupportsJsonMode(runtimeConfig.geminiModel)
        ? {
            responseJsonSchema: STRUCTURED_RESPONSE_SCHEMA,
            responseMimeType: 'application/json',
          }
        : {}),
    },
    ...(modelSupportsSystemInstruction(runtimeConfig.geminiModel)
      ? {
          systemInstruction: {
            parts: [
              {
                text: buildModelInstructionText({ allowedNodeTypes, contextText }),
              },
            ],
          },
        }
      : {}),
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${runtimeConfig.geminiModel}:generateContent?key=${runtimeConfig.geminiApiKey}`,
    {
      body: JSON.stringify(requestBody),
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
    },
  );

  if (response.status === 429) {
    const payload = await response.json().catch(() => null);
    const rateLimitPayload =
      extractGeminiRateLimitPayload(payload, runtimeConfig) ??
      createRateLimitPayload({
        model: runtimeConfig.geminiModel,
        providerMessage: 'Gemini free-tier limit reached. Please retry shortly.',
        retryAfterMs: runtimeConfig.geminiMinRequestIntervalMs,
      });

    extendGeminiCooldown(
      runtimeConfig.geminiModel,
      rateLimitPayload.retryAfterMs,
      runtimeConfig.geminiMinRequestIntervalMs,
    );
    throw new GeminiRateLimitError(rateLimitPayload);
  }

  if (!response.ok) {
    throw new Error(`Gemini request failed: ${response.status} ${await response.text()}`);
  }

  const payload = await response.json();
  const text = extractText(payload.candidates?.[0]?.content?.parts ?? []);
  if (!text) {
    throw new Error('Gemini returned an empty structured response.');
  }

  const normalizedText = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(normalizedText);
  } catch {
    throw new Error('Gemini returned invalid JSON for the structured response.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Gemini returned an invalid structured response.');
  }

  return {
    assistantMessage:
      typeof parsed.assistantMessage === 'string' && parsed.assistantMessage.trim()
        ? parsed.assistantMessage.trim()
        : 'I updated the project context.',
    pinContext: normalizePinContext(parsed.pinContext),
    projectOverviewPatch: normalizeOverviewPlan(parsed.projectOverviewPatch),
    threadSummary: typeof parsed.threadSummary === 'string' ? parsed.threadSummary.trim() : '',
    toolCalls: normalizeToolCalls(parsed.toolCalls),
  };
};

const normalizeHistoryForPrompt = (history) =>
  (Array.isArray(history) ? history : [])
    .filter((entry) => entry && typeof entry.content === 'string' && entry.content.trim())
    .filter((entry) => entry.role === 'user')
    .filter((entry) => {
      const content = entry.content.trim().toLowerCase();
      return !content.startsWith('gemini request failed:');
    })
    .slice(-3);

const summarizeContextEntities = (entities, mapper, limit = 4) =>
  (Array.isArray(entities) ? entities : [])
    .slice(0, limit)
    .map(mapper)
    .filter(Boolean);

const buildGeminiContents = ({ history, message }) => {
  const contents = history.map((entry) => ({
    parts: [{ text: entry.content }],
    role: entry.role === 'user' ? 'user' : 'model',
  }));

  contents.push({
    parts: [{ text: message }],
    role: 'user',
  });

  return contents;
};

const loadContext = async ({
  db,
  message,
  pinnedContextIds,
  project,
  selectedNodeIds,
  visibleNodeIds,
  threadId,
}) => {
  const safeSelectedNodeIds = Array.isArray(selectedNodeIds) ? selectedNodeIds.filter(isUuid) : [];
  const safePinnedContextIds = Array.isArray(pinnedContextIds) ? pinnedContextIds.filter(isUuid) : [];
  const safeVisibleNodeIds = Array.isArray(visibleNodeIds) ? visibleNodeIds.filter(isUuid) : [];
  const thread = getChatThread(db, threadId);
  const overview = getOverview(db, project.id);
  const recentMessages = listRecentMessages(db, threadId, project.id);
  const searchResults = message.trim() ? searchProjectContext(db, project.id, message, 8) : [];
  const selectedNodes = safeSelectedNodeIds.length ? listCanvasItemsByIds(db, project.id, safeSelectedNodeIds) : [];
  const visibleNodes = safeVisibleNodeIds.length ? listCanvasItemsByIds(db, project.id, safeVisibleNodeIds) : [];
  const pinnedEntities = safePinnedContextIds.length
    ? [
        ...listCanvasItemsByIds(db, project.id, safePinnedContextIds),
        ...listNotesByIds(db, project.id, safePinnedContextIds),
        ...listTasksByIds(db, project.id, safePinnedContextIds),
      ]
    : [];

  return {
    history: normalizeHistoryForPrompt((recentMessages ?? []).slice().reverse()),
    overview,
    pinnedEntities,
    searchResults,
    selectedNodes,
    thread,
    visibleNodes,
  };
};

const handleRespond = async (request) => {
  const db = getDatabase();
  const bootstrap = ensureBootstrap(db);
  const runtimeConfig = readRuntimeAppConfig(db);
  const payload = await readBody(request);

  const {
    allowedNodeTypes = [],
    message = '',
    pinnedContextIds = [],
    projectId,
    selectedNodeIds = [],
    threadId,
    visibleNodeIds = [],
    viewport = DEFAULT_VIEWPORT,
  } = payload;

  if (!projectId || !threadId || !safeString(message).trim()) {
    return json(400, { error: 'projectId, threadId and message are required.' });
  }

  if (!runtimeConfig.isComplete) {
    return json(200, {
      actions: [],
      assistantMessage:
        'Gemini is not configured on the local orchestrator yet. Add your Gemini API key and orchestrator URL in onboarding or Settings.',
      executedTools: [],
      pinContext: [],
      playbackSteps: [],
      projectOverviewPatch: null,
      threadSummary: '',
    });
  }

  const activeCooldown = getActiveGeminiCooldown(runtimeConfig.geminiModel);
  if (activeCooldown) {
    return json(429, activeCooldown);
  }

  const project = getProjectAccess(db, projectId, bootstrap.activeProfileId);
  const normalizedAllowedNodeTypes = normalizeAllowedNodeTypes(allowedNodeTypes);
  const context = await loadContext({
    db,
    message,
    pinnedContextIds,
    project,
    selectedNodeIds,
    visibleNodeIds,
    threadId,
  });

  const selectedNodeSummaries = summarizeContextEntities(
    context.selectedNodes,
    (node) =>
      node && typeof node === 'object'
        ? {
            id: node.id,
            title: node.title ?? '',
            type: node.type ?? '',
          }
        : null,
  );
  const pinnedEntitySummaries = summarizeContextEntities(
    context.pinnedEntities,
    (entity) =>
      entity && typeof entity === 'object'
        ? {
            id: entity.id,
            title: entity.title ?? entity.kind ?? '',
            type: entity.type ?? entity.entity_type ?? '',
          }
        : null,
  );
  const retrievalSummaries = summarizeContextEntities(
    context.searchResults,
    (result) =>
      result && typeof result === 'object'
        ? {
            entityId: result.entity_id,
            entityType: result.entity_type,
            snippet: typeof result.snippet === 'string' ? result.snippet.slice(0, 160) : '',
            title: result.title ?? '',
          }
        : null,
    6,
  );
  const visibleNodeSummaries = summarizeContextEntities(
    context.visibleNodes,
    (node) =>
      node && typeof node === 'object'
        ? {
            id: node.id,
            title: node.title ?? '',
            type: node.type ?? '',
            semanticType:
              typeof node.meta?.semantic_type === 'string' ? node.meta.semantic_type : '',
          }
        : null,
    16,
  );

  const contextText = [
    `Project: ${project.title}`,
    `Project overview vision: ${context.overview?.vision ?? ''}`,
    `Project overview status: ${context.overview?.current_status ?? ''}`,
    `Thread summary: ${context.thread?.summary ?? ''}`,
    `Latest user request: ${message.trim()}`,
    `Allowed visual node types: ${normalizedAllowedNodeTypes.join(', ')}`,
    `Selected node ids: ${selectedNodeIds.join(', ') || 'none'}`,
    `Selected nodes detail: ${JSON.stringify(selectedNodeSummaries)}`,
    `Visible node ids: ${visibleNodeIds.join(', ') || 'none'}`,
    `Visible nodes detail: ${JSON.stringify(visibleNodeSummaries)}`,
    `Pinned ids: ${pinnedContextIds.join(', ') || 'none'}`,
    `Pinned entities detail: ${JSON.stringify(pinnedEntitySummaries)}`,
    `Top retrieval hits: ${JSON.stringify(retrievalSummaries)}`,
  ].join('\n');

  const contents = buildGeminiContents({
    history: context.history ?? [],
    message,
  });

  try {
    const plan = await callGemini({
      allowedNodeTypes: normalizedAllowedNodeTypes,
      contents,
      contextText,
      runtimeConfig,
    });
    const executedTools = [];
    const clientActions = [];
    const playbackSteps = [];
    const layoutState = { nextSpawnIndex: 0 };

    for (const toolCall of plan.toolCalls) {
      if (CLIENT_STREAM_TOOL_NAME_SET.has(toolCall.name)) {
        clientActions.push(...toolCallToClientActions(toolCall));
        playbackSteps.push(...toolCallToPlaybackSteps(toolCall));
        continue;
      }

      const result = await executeTool({
        args: toolCall.args,
        db,
        layoutState,
        name: toolCall.name,
        projectId,
        selectedNodeIds,
        threadId,
        userId: bootstrap.activeProfileId,
        viewport,
        visibleNodes: context.visibleNodes,
      });

      executedTools.push({
        name: toolCall.name,
        result,
      });
    }

    if (plan.projectOverviewPatch) {
      const result = await executeTool({
        args: { patch: plan.projectOverviewPatch },
        db,
        layoutState,
        name: 'update_project_overview',
        projectId,
        selectedNodeIds,
        threadId,
        userId: bootstrap.activeProfileId,
        viewport,
        visibleNodes: context.visibleNodes,
      });

      executedTools.push({
        name: 'update_project_overview',
        result,
      });
    }

    if (plan.threadSummary) {
      const result = await executeTool({
        args: { summary: plan.threadSummary },
        db,
        layoutState,
        name: 'save_chat_summary',
        projectId,
        selectedNodeIds,
        threadId,
        userId: bootstrap.activeProfileId,
        viewport,
        visibleNodes: context.visibleNodes,
      });

      executedTools.push({
        name: 'save_chat_summary',
        result,
      });
    }

    if (plan.pinContext.length) {
      const result = await executeTool({
        args: { pins: plan.pinContext },
        db,
        layoutState,
        name: 'pin_context_to_chat',
        projectId,
        selectedNodeIds,
        threadId,
        userId: bootstrap.activeProfileId,
        viewport,
        visibleNodes: context.visibleNodes,
      });

      executedTools.push({
        name: 'pin_context_to_chat',
        result,
      });
    }

    const projectOverviewPatch =
      executedTools.find((tool) => tool.name === 'update_project_overview')?.result ?? null;
    const threadSummary =
      executedTools.find((tool) => tool.name === 'save_chat_summary')?.result?.summary ??
      plan.threadSummary ??
      context.thread?.summary ??
      '';
    const savedPins = executedTools.find((tool) => tool.name === 'pin_context_to_chat')?.result;
    const deleteCanvasResult = executedTools.find((tool) => tool.name === 'delete_canvas_nodes')?.result;
    const assistantMessage =
      Array.isArray(deleteCanvasResult) &&
      deleteCanvasResult.length === 0 &&
      (context.visibleNodes?.length || selectedNodeIds.length)
        ? 'Ich konnte die angefragten Canvas-Elemente noch nicht eindeutig aufloesen. Ich brauche dafuer sichtbare oder ausgewaehlte Node-IDs.'
        : plan.assistantMessage;
    const pinContext = Array.isArray(savedPins)
      ? savedPins.map((pin) => ({
          entityId: pin.entity_id,
          entityType: pin.entity_type,
        }))
      : plan.pinContext;

    return json(200, {
      actions: clientActions,
      assistantMessage,
      executedTools,
      pinContext,
      playbackSteps,
      projectOverviewPatch,
      threadSummary,
      updatedEntities: executedTools.map((tool) => tool.name),
    });
  } catch (error) {
    if (error instanceof GeminiRateLimitError) {
      return json(429, error.payload);
    }

    throw error;
  }
};

const server = createServer(async (request, response) => {
  try {
    if (!request.url) {
      send(response, json(404, { error: 'Not found.' }, buildCorsHeaders(request)));
      return;
    }

    const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`);
    const corsHeaders = buildCorsHeaders(request);

    if (request.method === 'OPTIONS') {
      send(response, json(200, { ok: true }, corsHeaders));
      return;
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      const runtimeConfig = readRuntimeAppConfig();
      send(
        response,
        json(
          200,
          {
            dbPath: LOCAL_DB_PATH,
            envPath: APP_ENV_PATH,
            isConfigured: runtimeConfig.isComplete,
            model: runtimeConfig.geminiModel,
            ok: true,
            orchestratorUrl: runtimeConfig.orchestratorUrl,
          },
          corsHeaders,
        ),
      );
      return;
    }

    if (request.method === 'POST' && url.pathname === '/v1/chat/respond') {
      const result = await handleRespond(request);
      result.headers = {
        ...result.headers,
        ...corsHeaders,
      };
      send(response, result);
      return;
    }

    send(response, json(404, { error: 'Not found.' }, corsHeaders));
  } catch (error) {
    send(
      response,
      json(
        500,
        {
          error: error instanceof Error ? error.message : 'Internal server error',
        },
        buildCorsHeaders(request),
      ),
    );
  }
});

server.listen(PORT, () => {
  const db = getDatabase();
  rebuildAllFts(db);
  console.log(`infinityNotes orchestrator listening on http://localhost:${PORT}`);
  console.log(`Using local infinityNotes DB: ${LOCAL_DB_PATH}`);
});
