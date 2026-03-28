import { invokeLocalDb } from '@/lib/local-db';
import type {
  ChatContextPin,
  ChatMessage,
  ChatThread,
  ProjectMemory,
  ProjectOverview,
  ProjectSearchResult,
} from '@/types/domain';

export const chatThreadApi = {
  async list(projectId: string) {
    return invokeLocalDb<ChatThread[]>('chatThreads.list', { projectId });
  },

  async create(ownerId: string, values: Pick<ChatThread, 'project_id' | 'summary' | 'title'>) {
    return invokeLocalDb<ChatThread>('chatThreads.create', { ownerId, values });
  },

  async update(
    threadId: string,
    values: Partial<Pick<ChatThread, 'archived_at' | 'last_active_at' | 'summary' | 'title'>>,
  ) {
    return invokeLocalDb<ChatThread>('chatThreads.update', { threadId, values });
  },
};

export const chatMessageApi = {
  async list(threadId: string) {
    return invokeLocalDb<ChatMessage[]>('chatMessages.list', { threadId });
  },

  async create(
    ownerId: string,
    values: Pick<ChatMessage, 'content' | 'project_id' | 'role' | 'thread_id' | 'tool_calls' | 'tool_results'>,
  ) {
    return invokeLocalDb<ChatMessage>('chatMessages.create', { ownerId, values });
  },
};

export const chatContextPinApi = {
  async list(threadId: string) {
    return invokeLocalDb<ChatContextPin[]>('chatContextPins.list', { threadId });
  },

  async pin(ownerId: string, values: Pick<ChatContextPin, 'entity_id' | 'entity_type' | 'project_id' | 'thread_id'>) {
    return invokeLocalDb<ChatContextPin>('chatContextPins.pin', { ownerId, values });
  },

  async unpin(pinId: string) {
    await invokeLocalDb('chatContextPins.unpin', { pinId });
  },
};

export const projectOverviewApi = {
  async get(projectId: string) {
    return invokeLocalDb<ProjectOverview | null>('projectOverview.get', { projectId });
  },

  async upsert(
    ownerId: string,
    values: Pick<ProjectOverview, 'active_tasks' | 'current_status' | 'key_risks' | 'next_milestones' | 'open_questions' | 'project_id' | 'recent_decisions' | 'vision'>,
  ) {
    return invokeLocalDb<ProjectOverview>('projectOverview.upsert', { ownerId, values });
  },
};

export const projectMemoryApi = {
  async list(projectId: string) {
    return invokeLocalDb<ProjectMemory[]>('projectMemories.list', { projectId });
  },
};

export const projectSearchApi = {
  async search(projectId: string, query: string, limit = 8) {
    return invokeLocalDb<ProjectSearchResult[]>('projectSearch.search', {
      limit,
      projectId,
      query,
    });
  },
};
