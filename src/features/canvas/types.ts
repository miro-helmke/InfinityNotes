import type { TaskPriority, TaskStatus } from '@/types/domain';
import type { Json } from '@/types/database';

export interface CanvasViewport {
  scale: number;
  x: number;
  y: number;
}

export interface CanvasChatMessage {
  content: string;
  createdAt: string;
  id: string;
  pending?: boolean;
  role: 'assistant' | 'system' | 'user';
}

export interface CanvasNodeSnapshot {
  content: string;
  entityId: string;
  folderId?: string;
  folderColor?: string;
  height?: number;
  id: string;
  kind: 'ai_result' | 'board' | 'folder' | 'note' | 'task' | 'text';
  priority?: TaskPriority;
  status?: TaskStatus;
  tone?: string;
  title: string;
  variant?: 'body' | 'h1';
  width?: number;
  x: number;
  y: number;
}

export interface CanvasMentionableNode {
  id: string;
  kind: CanvasNodeSnapshot['kind'];
  title: string;
}

export interface ProjectOverviewPatch {
  active_tasks?: string[];
  current_status?: string;
  key_risks?: string[];
  next_milestones?: string[];
  open_questions?: string[];
  recent_decisions?: string[];
  vision?: string;
}

export interface CanvasPinContext {
  entityId: string;
  entityType: string;
}

export interface CanvasAgentExecutedTool {
  name: string;
  result: Json;
}

export interface CanvasAgentRateLimitPayload {
  errorType: 'rate_limit';
  model?: string;
  providerMessage: string;
  quotaValue?: number;
  retryAfterMs: number;
  retryAt: string;
}

export type CanvasAgentAction =
  | {
      content?: string;
      folderId?: string;
      title: string;
      type: 'create_note';
      x?: number;
      y?: number;
    }
  | {
      color?: string;
      title: string;
      type: 'create_folder';
      x?: number;
      y?: number;
    }
  | {
      description?: string;
      folderId?: string;
      priority?: TaskPriority;
      title: string;
      type: 'create_task';
      x?: number;
      y?: number;
    }
  | {
      content?: string;
      title: string;
      type: 'create_ai_result';
      x?: number;
      y?: number;
    }
  | {
      content?: string;
      title: string;
      type: 'create_board';
      x?: number;
      y?: number;
    }
  | {
      content?: string;
      title: string;
      type: 'create_text';
      variant?: 'body' | 'h1';
      x?: number;
      y?: number;
    }
  | {
      nodeId: string;
      type: 'move_node';
      x: number;
      y: number;
    }
  | {
      nodeIds: string[];
      scale?: number;
      type: 'focus_nodes';
    };

export interface CanvasAgentResponse {
  actions: CanvasAgentAction[];
  executedTools?: CanvasAgentExecutedTool[];
  message: string;
  pinContext?: CanvasPinContext[];
  projectOverviewPatch?: ProjectOverviewPatch;
  threadSummary?: string;
}
