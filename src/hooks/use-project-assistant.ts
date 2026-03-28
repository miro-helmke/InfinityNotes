import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/hooks/use-auth';
import { queryKeys } from '@/lib/constants/query-keys';
import {
  chatContextPinApi,
  chatMessageApi,
  chatThreadApi,
  projectMemoryApi,
  projectOverviewApi,
  projectSearchApi,
} from '@/lib/project-api';
import type {
  ChatContextPin,
  ChatMessage,
  ChatThread,
  ProjectOverview,
} from '@/types/domain';

const invalidateProjectAssistant = async (
  queryClient: ReturnType<typeof useQueryClient>,
  projectId?: string,
  threadId?: string,
) => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.chatThreads }),
    queryClient.invalidateQueries({ queryKey: [...queryKeys.chatMessages, threadId] }),
    queryClient.invalidateQueries({ queryKey: [...queryKeys.chatContextPins, threadId] }),
    queryClient.invalidateQueries({ queryKey: [...queryKeys.projectOverview, projectId] }),
    queryClient.invalidateQueries({ queryKey: [...queryKeys.projectMemories, projectId] }),
  ]);
};

export const useChatThreadsQuery = (projectId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.chatThreads, projectId],
    queryFn: () => chatThreadApi.list(projectId!),
    enabled: Boolean(projectId),
  });

export const useChatMessagesQuery = (threadId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.chatMessages, threadId],
    queryFn: () => chatMessageApi.list(threadId!),
    enabled: Boolean(threadId),
  });

export const useChatContextPinsQuery = (threadId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.chatContextPins, threadId],
    queryFn: () => chatContextPinApi.list(threadId!),
    enabled: Boolean(threadId),
  });

export const useProjectOverviewQuery = (projectId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.projectOverview, projectId],
    queryFn: () => projectOverviewApi.get(projectId!),
    enabled: Boolean(projectId),
  });

export const useProjectMemoriesQuery = (projectId: string | undefined) =>
  useQuery({
    queryKey: [...queryKeys.projectMemories, projectId],
    queryFn: () => projectMemoryApi.list(projectId!),
    enabled: Boolean(projectId),
  });

export const useProjectSearchMutation = () =>
  useMutation({
    mutationFn: ({ projectId, query, limit }: { projectId: string; query: string; limit?: number }) =>
      projectSearchApi.search(projectId, query, limit),
  });

export const useProjectAssistantMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createMessage: useMutation({
      mutationFn: (
        values: Pick<ChatMessage, 'content' | 'project_id' | 'role' | 'thread_id' | 'tool_calls' | 'tool_results'>,
      ) => chatMessageApi.create(user!.id, values),
      onSuccess: (message) => invalidateProjectAssistant(queryClient, message.project_id, message.thread_id),
    }),
    createThread: useMutation({
      mutationFn: (values: Pick<ChatThread, 'project_id' | 'summary' | 'title'>) =>
        chatThreadApi.create(user!.id, values),
      onSuccess: (thread) => invalidateProjectAssistant(queryClient, thread.project_id, thread.id),
    }),
    pinContext: useMutation({
      mutationFn: (values: Pick<ChatContextPin, 'entity_id' | 'entity_type' | 'project_id' | 'thread_id'>) =>
        chatContextPinApi.pin(user!.id, values),
      onSuccess: (pin) => invalidateProjectAssistant(queryClient, pin.project_id, pin.thread_id),
    }),
    unpinContext: useMutation({
      mutationFn: ({ pinId }: { pinId: string; projectId: string; threadId: string }) =>
        chatContextPinApi.unpin(pinId),
      onSuccess: (_, variables) => invalidateProjectAssistant(queryClient, variables.projectId, variables.threadId),
    }),
    updateOverview: useMutation({
      mutationFn: (
        values: Pick<ProjectOverview, 'active_tasks' | 'current_status' | 'key_risks' | 'next_milestones' | 'open_questions' | 'project_id' | 'recent_decisions' | 'vision'>,
      ) => projectOverviewApi.upsert(user!.id, values),
      onSuccess: (overview) => invalidateProjectAssistant(queryClient, overview.project_id),
    }),
    updateThread: useMutation({
      mutationFn: ({
        threadId,
        values,
      }: {
        threadId: string;
        values: Partial<Pick<ChatThread, 'archived_at' | 'last_active_at' | 'summary' | 'title'>>;
      }) => chatThreadApi.update(threadId, values),
      onSuccess: (thread) => invalidateProjectAssistant(queryClient, thread.project_id, thread.id),
    }),
  };
};
