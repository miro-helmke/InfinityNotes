import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/hooks/use-auth';
import { queryKeys } from '@/lib/constants/query-keys';
import { canvasConnectionApi, canvasItemApi, promptApi, workspaceApi } from '@/lib/canvas-api';
import type { CanvasConnection, CanvasItem, PromptLog, Workspace } from '@/types/domain';

const invalidateCanvas = async (queryClient: ReturnType<typeof useQueryClient>) => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.workspaceDefault }),
    queryClient.invalidateQueries({ queryKey: queryKeys.workspaces }),
    queryClient.invalidateQueries({ queryKey: queryKeys.canvasConnections }),
    queryClient.invalidateQueries({ queryKey: queryKeys.canvasItems }),
    queryClient.invalidateQueries({ queryKey: queryKeys.prompts }),
    queryClient.invalidateQueries({ queryKey: queryKeys.folders }),
    queryClient.invalidateQueries({ queryKey: queryKeys.notes }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks }),
    queryClient.invalidateQueries({ queryKey: queryKeys.chatThreads }),
    queryClient.invalidateQueries({ queryKey: queryKeys.chatMessages }),
    queryClient.invalidateQueries({ queryKey: queryKeys.chatContextPins }),
    queryClient.invalidateQueries({ queryKey: queryKeys.projectOverview }),
    queryClient.invalidateQueries({ queryKey: queryKeys.projectMemories }),
  ]);
};

export const useWorkspaceQuery = () => {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.workspaceDefault,
    queryFn: () => workspaceApi.getOrCreateDefault(user!.id),
    enabled: Boolean(user),
  });
};

export const useWorkspacesQuery = () => {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.workspaces,
    queryFn: () => workspaceApi.list(user!.id),
    enabled: Boolean(user),
  });
};

export const useCanvasItemsQuery = (workspaceId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.canvasItems, workspaceId],
    queryFn: () => canvasItemApi.list(workspaceId!),
    enabled: Boolean(workspaceId),
  });

export const useCanvasConnectionsQuery = (workspaceId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.canvasConnections, workspaceId],
    queryFn: () => canvasConnectionApi.list(workspaceId!),
    enabled: Boolean(workspaceId),
  });

export const usePromptsQuery = (workspaceId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.prompts, workspaceId],
    queryFn: () => promptApi.list(workspaceId!),
    enabled: Boolean(workspaceId),
  });

export const useWorkspaceMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createWorkspace: useMutation({
      mutationFn: (values: Pick<Workspace, 'is_default' | 'title'>) =>
        workspaceApi.create(user!.id, values),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
    updateWorkspace: useMutation({
      mutationFn: ({
        values,
        workspaceId,
      }: {
        values: Partial<Pick<Workspace, 'is_default' | 'title'>>;
        workspaceId: string;
      }) => workspaceApi.update(workspaceId, values),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
    deleteWorkspace: useMutation({
      mutationFn: (workspaceId: string) => workspaceApi.delete(workspaceId),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
  };
};

export const useCanvasItemMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createItem: useMutation({
      mutationFn: (
        values: Pick<
          CanvasItem,
          'content' | 'height' | 'meta' | 'position_x' | 'position_y' | 'title' | 'type' | 'width' | 'workspace_id'
        >,
      ) => canvasItemApi.create(user!.id, values),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
    updateItem: useMutation({
      mutationFn: ({
        itemId,
        values,
      }: {
        itemId: string;
        values: Partial<
          Pick<
            CanvasItem,
            'content' | 'height' | 'meta' | 'position_x' | 'position_y' | 'title' | 'type' | 'width' | 'workspace_id'
          >
        >;
      }) => canvasItemApi.update(itemId, values),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
    deleteItem: useMutation({
      mutationFn: (itemId: string) => canvasItemApi.delete(itemId),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
  };
};

export const usePromptMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createPrompt: useMutation({
      mutationFn: (values: Pick<PromptLog, 'prompt_text' | 'target_item_ids' | 'workspace_id'>) =>
        promptApi.create(user!.id, values),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
  };
};

export const useCanvasConnectionMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createConnection: useMutation({
      mutationFn: (values: Pick<CanvasConnection, 'label' | 'source_item_id' | 'target_item_id' | 'workspace_id'>) =>
        canvasConnectionApi.create(user!.id, values),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
    deleteConnection: useMutation({
      mutationFn: (connectionId: string) => canvasConnectionApi.delete(connectionId),
      onSuccess: () => invalidateCanvas(queryClient),
    }),
  };
};
