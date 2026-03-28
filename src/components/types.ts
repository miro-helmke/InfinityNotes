import type { LucideIcon } from "lucide-react";

export type ThemeKey = "system" | "light" | "dark" | "default" | "ocean" | "sunset";

export type TaskPriority = "low" | "medium" | "high";

export type TaskStatus = "open" | "in_progress" | "done";

export interface AppNavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string | number;
}

export interface FolderItem {
  id: string;
  title: string;
  color: string;
  noteCount?: number;
  taskCount?: number;
  isDefault?: boolean;
  parentId?: string | null;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  folderId?: string | null;
  folderTitle?: string;
  tags: string[];
  isPinned: boolean;
  updatedAt?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description?: string | null;
  folderId?: string | null;
  folderTitle?: string;
  dueDate?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  pointsAwarded?: boolean;
  completedAt?: string | null;
}

export interface DashboardStat {
  label: string;
  value: string;
  helper?: string;
  tone?: "default" | "positive" | "warning" | "accent";
}

export interface ThemeOption {
  key: ThemeKey;
  title: string;
  description: string;
  accent: string;
  cost?: number;
  locked?: boolean;
}

export interface ComposerFolderOption {
  id: string;
  title: string;
  color: string;
}

