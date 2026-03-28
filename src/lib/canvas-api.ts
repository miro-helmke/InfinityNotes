import { invokeLocalDb } from '@/lib/local-db';
import type { CanvasConnection, CanvasItem, PromptLog, Workspace } from '@/types/domain';

type WorkspaceInsert = Pick<Workspace, 'is_default' | 'title'>;
type WorkspaceUpdate = Partial<WorkspaceInsert>;

type CanvasItemInsert = Pick<
  CanvasItem,
  'content' | 'height' | 'meta' | 'position_x' | 'position_y' | 'title' | 'type' | 'width'
> & { workspace_id: string };
type CanvasItemUpdate = Partial<CanvasItemInsert>;
type CanvasConnectionInsert = Pick<CanvasConnection, 'label' | 'source_item_id' | 'target_item_id'> & {
  workspace_id: string;
};

export const workspaceApi = {
  async getOrCreateDefault(userId: string) {
    return invokeLocalDb<Workspace>('workspaces.getOrCreateDefault', { userId });
  },

  async list(userId: string) {
    return invokeLocalDb<Workspace[]>('workspaces.list', { userId });
  },

  async create(userId: string, values: WorkspaceInsert) {
    return invokeLocalDb<Workspace>('workspaces.create', { userId, values });
  },

  async update(workspaceId: string, values: WorkspaceUpdate) {
    return invokeLocalDb<Workspace>('workspaces.update', { workspaceId, values });
  },

  async delete(workspaceId: string) {
    return invokeLocalDb<Workspace>('workspaces.delete', { workspaceId });
  },
};

export const canvasItemApi = {
  async list(workspaceId: string) {
    return invokeLocalDb<CanvasItem[]>('canvasItems.list', { workspaceId });
  },

  async create(ownerId: string, values: CanvasItemInsert) {
    return invokeLocalDb<CanvasItem>('canvasItems.create', { ownerId, values });
  },

  async update(itemId: string, values: CanvasItemUpdate) {
    return invokeLocalDb<CanvasItem>('canvasItems.update', { itemId, values });
  },

  async delete(itemId: string) {
    await invokeLocalDb('canvasItems.delete', { id: itemId });
  },
};

export const promptApi = {
  async list(workspaceId: string) {
    return invokeLocalDb<PromptLog[]>('prompts.list', { workspaceId });
  },

  async create(userId: string, values: Pick<PromptLog, 'prompt_text' | 'target_item_ids' | 'workspace_id'>) {
    return invokeLocalDb<PromptLog>('prompts.create', { userId, values });
  },
};

export const canvasConnectionApi = {
  async list(workspaceId: string) {
    return invokeLocalDb<CanvasConnection[]>('canvasConnections.list', { workspaceId });
  },

  async create(ownerId: string, values: CanvasConnectionInsert) {
    return invokeLocalDb<CanvasConnection>('canvasConnections.create', { ownerId, values });
  },

  async delete(connectionId: string) {
    await invokeLocalDb('canvasConnections.delete', { id: connectionId });
  },
};
