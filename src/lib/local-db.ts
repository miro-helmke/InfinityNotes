import { invoke } from '@tauri-apps/api/core';

export interface LocalSession {
  profile_id: string;
  started_at: string;
}

export interface LocalUserMetadata {
  display_name?: string | null;
  username?: string | null;
}

export interface LocalAuthUser {
  email: string | null;
  id: string;
  user_metadata: LocalUserMetadata;
}

export interface LocalBootstrapSessionResponse {
  session: LocalSession;
  user: LocalAuthUser;
}

export interface ImportReport {
  active_profile_id: string;
  db_path: string;
  imported_counts: Record<string, number>;
}

export interface LocalAppConfig {
  env_path: string;
  gemini_api_key: string;
  gemini_model: string;
  gemini_min_request_interval_ms: number;
  is_complete: boolean;
  onboarding_seen: boolean;
  orchestrator_url: string;
}

export interface SupabaseImportSnapshot {
  activities?: unknown[];
  canvas_connections?: unknown[];
  canvas_items?: unknown[];
  chat_context_pins?: unknown[];
  chat_messages?: unknown[];
  chat_threads?: unknown[];
  folders?: unknown[];
  friendships?: unknown[];
  migration_warnings?: unknown[];
  notes?: unknown[];
  notifications?: unknown[];
  point_events?: unknown[];
  profiles?: unknown[];
  project_memories?: unknown[];
  project_overviews?: unknown[];
  prompts?: unknown[];
  shared_items?: unknown[];
  tasks?: unknown[];
  workspaces?: unknown[];
}

export const bootstrapLocalSession = () =>
  invoke<LocalBootstrapSessionResponse>('bootstrap_local_session');

export const getLocalDbPath = () => invoke<string>('get_local_db_path');
export const installLocalOrchestratorDependencies = () =>
  invoke<boolean>('install_local_orchestrator_dependencies');
export const startLocalOrchestrator = (orchestratorUrl?: string) =>
  invoke<boolean>('start_local_orchestrator', { orchestratorUrl });

export const invokeLocalDb = <T>(action: string, payload?: unknown) =>
  invoke<T>('local_db_execute', { action, payload });

export const getLocalAppConfig = () => invokeLocalDb<LocalAppConfig>('appConfig.get');

export const updateLocalAppConfig = (values: {
  gemini_api_key?: string;
  gemini_model?: string;
  gemini_min_request_interval_ms?: number;
  onboarding_seen?: boolean;
  orchestrator_url?: string;
}) => invokeLocalDb<LocalAppConfig>('appConfig.update', { values });

export const importSupabaseSnapshot = (snapshot: SupabaseImportSnapshot) =>
  invoke<ImportReport>('import_supabase_snapshot', { snapshot });
