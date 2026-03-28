import { importSupabaseSnapshot, type ImportReport, type SupabaseImportSnapshot } from '@/lib/local-db';

export interface SupabaseImportCredentials {
  anonKey: string;
  email: string;
  password: string;
  url: string;
}

const PAGE_SIZE = 1000;
const OPTIONAL_IMPORT_TABLE_STATUS_CODES = new Set([400, 401, 403, 404]);

const buildQuery = (query: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }

    params.set(key, String(value));
  });
  return params.toString();
};

const normalizeSupabaseUrl = (url: string) => url.trim().replace(/\/+$/, '');

const dedupeRows = <T extends { id?: unknown }>(rows: T[]) => {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key =
      typeof row.id === 'string'
        ? row.id
        : typeof row.id === 'number'
          ? String(row.id)
          : JSON.stringify(row);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
};

const chunk = <T>(values: T[], size: number) => {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
};

const createRestHeaders = (anonKey: string, accessToken: string) => ({
  Accept: 'application/json',
  apikey: anonKey,
  Authorization: `Bearer ${accessToken}`,
});

const fetchPagedRows = async <T>(
  baseUrl: string,
  table: string,
  headers: Record<string, string>,
  query: Record<string, string | number | undefined> = {},
  optional = false,
) => {
  const rows: T[] = [];
  let offset = 0;

  while (true) {
    const queryString = buildQuery(query);
    const response = await fetch(
      `${baseUrl}/rest/v1/${table}${queryString ? `?${queryString}` : ''}`,
      {
        headers: {
          ...headers,
          Range: `${offset}-${offset + PAGE_SIZE - 1}`,
          'Range-Unit': 'items',
        },
      },
    );

    if (!response.ok) {
      if (optional && OPTIONAL_IMPORT_TABLE_STATUS_CODES.has(response.status)) {
        return [];
      }

      throw new Error(`Supabase import failed for ${table}: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as T[];
    if (!Array.isArray(data) || !data.length) {
      break;
    }

    rows.push(...data);
    if (data.length < PAGE_SIZE) {
      break;
    }

    offset += PAGE_SIZE;
  }

  return rows;
};

const listByEq = async <T>(
  baseUrl: string,
  table: string,
  column: string,
  value: string,
  headers: Record<string, string>,
  optional = false,
) =>
  fetchPagedRows<T>(
    baseUrl,
    table,
    headers,
    {
      [column]: `eq.${value}`,
      select: '*',
    },
    optional,
  );

const listByIn = async <T>(
  baseUrl: string,
  table: string,
  column: string,
  values: string[],
  headers: Record<string, string>,
  optional = false,
) => {
  const uniqueValues = Array.from(new Set(values.filter(Boolean)));
  if (!uniqueValues.length) {
    return [];
  }

  const groups = await Promise.all(
    chunk(uniqueValues, 80).map((valueChunk) =>
      fetchPagedRows<T>(
        baseUrl,
        table,
        headers,
        {
          [column]: `in.(${valueChunk.join(',')})`,
          select: '*',
        },
        optional,
      ),
    ),
  );

  return dedupeRows(groups.flat() as Array<T & { id?: unknown }>);
};

const signInToSupabase = async ({
  anonKey,
  email,
  password,
  url,
}: SupabaseImportCredentials) => {
  const response = await fetch(`${normalizeSupabaseUrl(url)}/auth/v1/token?grant_type=password`, {
    body: JSON.stringify({
      email: email.trim(),
      password,
    }),
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey.trim(),
    },
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error(`Supabase sign-in failed: ${response.status} ${await response.text()}`);
  }

  const payload = (await response.json()) as {
    access_token?: string;
    session?: { access_token?: string; user?: { id?: string } };
    user?: { id?: string };
  };

  const accessToken = payload.access_token ?? payload.session?.access_token ?? '';
  const userId = payload.user?.id ?? payload.session?.user?.id ?? '';

  if (!accessToken || !userId) {
    throw new Error('Supabase sign-in succeeded but did not return an access token and user id.');
  }

  return {
    accessToken,
    userId,
  };
};

export const importFromSupabase = async (credentials: SupabaseImportCredentials): Promise<ImportReport> => {
  const url = normalizeSupabaseUrl(credentials.url);
  const anonKey = credentials.anonKey.trim();
  const email = credentials.email.trim();

  if (!url || !anonKey || !email || !credentials.password) {
    throw new Error('Supabase URL, anon key, email and password are required for the one-time import.');
  }

  const { accessToken, userId } = await signInToSupabase({
    ...credentials,
    anonKey,
    email,
    url,
  });

  const headers = createRestHeaders(anonKey, accessToken);

  const workspaces = await listByEq<Record<string, unknown>>(url, 'workspaces', 'owner_id', userId, headers);
  const workspaceIds = workspaces
    .map((workspace) => (typeof workspace.id === 'string' ? workspace.id : null))
    .filter((workspaceId): workspaceId is string => Boolean(workspaceId));

  const [folders, notes, tasks, pointEvents, canvasItems, canvasConnections, prompts, chatThreads, projectOverviews, projectMemories, migrationWarnings, notifications, activities] =
    await Promise.all([
      listByIn<Record<string, unknown>>(url, 'folders', 'project_id', workspaceIds, headers),
      listByIn<Record<string, unknown>>(url, 'notes', 'project_id', workspaceIds, headers),
      listByIn<Record<string, unknown>>(url, 'tasks', 'project_id', workspaceIds, headers),
      listByEq<Record<string, unknown>>(url, 'point_events', 'user_id', userId, headers, true),
      listByIn<Record<string, unknown>>(url, 'canvas_items', 'workspace_id', workspaceIds, headers),
      listByIn<Record<string, unknown>>(url, 'canvas_connections', 'workspace_id', workspaceIds, headers, true),
      listByIn<Record<string, unknown>>(url, 'prompts', 'workspace_id', workspaceIds, headers, true),
      listByIn<Record<string, unknown>>(url, 'chat_threads', 'project_id', workspaceIds, headers, true),
      listByIn<Record<string, unknown>>(url, 'project_overviews', 'project_id', workspaceIds, headers, true),
      listByIn<Record<string, unknown>>(url, 'project_memories', 'project_id', workspaceIds, headers, true),
      listByEq<Record<string, unknown>>(url, 'migration_warnings', 'owner_id', userId, headers, true),
      listByEq<Record<string, unknown>>(url, 'notifications', 'user_id', userId, headers, true),
      listByEq<Record<string, unknown>>(url, 'activities', 'user_id', userId, headers, true),
    ]);

  const threadIds = chatThreads
    .map((thread) => (typeof thread.id === 'string' ? thread.id : null))
    .filter((threadId): threadId is string => Boolean(threadId));

  const [chatMessages, chatContextPins, friendshipsRequested, friendshipsReceived, sharedOwned, sharedReceived] =
    await Promise.all([
      listByIn<Record<string, unknown>>(url, 'chat_messages', 'thread_id', threadIds, headers, true),
      listByIn<Record<string, unknown>>(url, 'chat_context_pins', 'thread_id', threadIds, headers, true),
      listByEq<Record<string, unknown>>(url, 'friendships', 'requester_id', userId, headers, true),
      listByEq<Record<string, unknown>>(url, 'friendships', 'addressee_id', userId, headers, true),
      listByEq<Record<string, unknown>>(url, 'shared_items', 'owner_id', userId, headers, true),
      listByEq<Record<string, unknown>>(url, 'shared_items', 'shared_with_id', userId, headers, true),
    ]);

  const profileIds = new Set<string>([userId]);
  [
    workspaces,
    folders,
    notes,
    tasks,
    chatThreads,
    chatMessages,
    chatContextPins,
    projectOverviews,
    projectMemories,
    migrationWarnings,
    notifications,
    activities,
    pointEvents,
    friendshipsRequested,
    friendshipsReceived,
    sharedOwned,
    sharedReceived,
  ].forEach((rows) => {
    rows.forEach((row) => {
      [
        row.owner_id,
        row.user_id,
        row.requester_id,
        row.addressee_id,
        row.shared_with_id,
      ].forEach((value) => {
        if (typeof value === 'string' && value.trim()) {
          profileIds.add(value);
        }
      });
    });
  });

  const profiles = await listByIn<Record<string, unknown>>(url, 'profiles', 'id', Array.from(profileIds), headers, true);

  const snapshot: SupabaseImportSnapshot = {
    activities,
    canvas_connections: canvasConnections,
    canvas_items: canvasItems,
    chat_context_pins: chatContextPins,
    chat_messages: chatMessages,
    chat_threads: chatThreads,
    folders,
    friendships: dedupeRows([...friendshipsRequested, ...friendshipsReceived]),
    migration_warnings: migrationWarnings,
    notes,
    notifications,
    point_events: pointEvents,
    profiles,
    project_memories: projectMemories,
    project_overviews: projectOverviews,
    prompts,
    shared_items: dedupeRows([...sharedOwned, ...sharedReceived]),
    tasks,
    workspaces,
  };

  return importSupabaseSnapshot(snapshot);
};
