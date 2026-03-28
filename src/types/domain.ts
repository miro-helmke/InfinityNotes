import type { Json } from '@/types/database';

export type AppThemeMode = 'system' | 'light' | 'dark';
export type AppLocale = 'de' | 'en';
export type AccentColor = 'blue' | 'green' | 'amber' | 'rose';
export type RewardTheme = 'default' | 'ocean' | 'sunset';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'open' | 'in_progress' | 'done';

export interface Profile {
  id: string;
  email: string | null;
  username: string | null;
  display_name: string | null;
  avatar_seed: string | null;
  points_balance: number;
  current_streak: number;
  longest_streak: number;
  active_theme: RewardTheme;
  created_at: string;
  updated_at: string;
}

export interface Folder {
  id: string;
  owner_id: string;
  project_id: string;
  title: string;
  color: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: string;
  owner_id: string;
  project_id: string;
  folder_id: string;
  title: string;
  content: string;
  tags: string[];
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  owner_id: string;
  project_id: string;
  folder_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  points_awarded: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PointEvent {
  id: string;
  user_id: string;
  source_type: string;
  source_id: string | null;
  points: number;
  created_at: string;
}

export interface Workspace {
  id: string;
  owner_id: string;
  title: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export type Project = Workspace;

export interface CanvasItem {
  id: string;
  workspace_id: string;
  owner_id: string;
  type: 'note' | 'task' | 'ai_result' | 'folder' | 'board' | 'text';
  title: string;
  content: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
  meta: Json;
  created_at: string;
  updated_at: string;
}

export interface CanvasConnection {
  id: string;
  workspace_id: string;
  owner_id: string;
  source_item_id: string;
  target_item_id: string;
  label: string | null;
  created_at: string;
  updated_at: string;
}

export interface PromptLog {
  id: string;
  workspace_id: string;
  user_id: string;
  prompt_text: string;
  target_item_ids: Json;
  created_at: string;
}

export interface ChatThread {
  id: string;
  project_id: string;
  owner_id: string;
  title: string;
  summary: string;
  last_active_at: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  thread_id: string;
  project_id: string;
  owner_id: string;
  role: 'assistant' | 'system' | 'tool' | 'user';
  content: string;
  tool_calls: Json;
  tool_results: Json;
  created_at: string;
}

export interface ChatContextPin {
  id: string;
  thread_id: string;
  project_id: string;
  owner_id: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export interface ProjectOverview {
  project_id: string;
  owner_id: string;
  vision: string;
  current_status: string;
  next_milestones: string[];
  key_risks: string[];
  open_questions: string[];
  recent_decisions: string[];
  active_tasks: string[];
  created_at: string;
  updated_at: string;
}

export interface ProjectMemory {
  id: string;
  project_id: string;
  thread_id: string | null;
  owner_id: string;
  scope: string;
  kind: string;
  content: string;
  source_entity_type: string | null;
  source_entity_id: string | null;
  metadata: Json;
  created_at: string;
  updated_at: string;
}

export interface MigrationWarning {
  id: string;
  owner_id: string;
  entity_type: string;
  entity_id: string;
  message: string;
  created_at: string;
}

export interface ProjectSearchResult {
  entity_type: string;
  entity_id: string;
  title: string;
  snippet: string;
  rank: number;
}

export interface SelectOption {
  label: string;
  value: string;
}

export interface ThemeDefinition {
  id: RewardTheme;
  name: string;
  description: string;
  preview: string;
  unlockAt: number;
}

export interface RewardUnlock {
  theme: RewardTheme;
  unlocked: boolean;
  unlockAt: number;
}

export interface AppConfig {
  env_path: string;
  gemini_api_key: string;
  gemini_model: string;
  gemini_min_request_interval_ms: number;
  is_complete: boolean;
  onboarding_seen: boolean;
  orchestrator_url: string;
}

export const isStringArrayJson = (value: Json): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');
