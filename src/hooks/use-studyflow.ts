import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { queryKeys } from '@/lib/constants/query-keys';
import { rewardThemes } from '@/lib/constants/themes';
import {
  appConfigApi,
  folderApi,
  getAvailableRewardThemes,
  noteApi,
  pointEventApi,
  profileApi,
  taskApi,
} from '@/lib/studyflow-api';
import { isToday } from '@/lib/utils/date';
import type { AppConfig, Folder, Note, Profile, Task } from '@/types/domain';

const invalidateWorkspace = async (queryClient: ReturnType<typeof useQueryClient>) => {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.profile }),
    queryClient.invalidateQueries({ queryKey: queryKeys.folders }),
    queryClient.invalidateQueries({ queryKey: queryKeys.notes }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks }),
    queryClient.invalidateQueries({ queryKey: queryKeys.pointEvents }),
  ]);
};

export const useProfileQuery = () => {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => profileApi.getOrCreate(user!),
    enabled: Boolean(user),
  });
};

export const useAppConfigQuery = () =>
  useQuery({
    queryKey: queryKeys.appConfig,
    queryFn: () => appConfigApi.get(),
  });

export const useFoldersQuery = (projectId: string | undefined) => {
  const { user } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.folders, projectId],
    queryFn: () => folderApi.list(user!.id, projectId!),
    enabled: Boolean(user && projectId),
  });
};

export const useNotesQuery = (projectId: string | undefined) => {
  const { user } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.notes, projectId],
    queryFn: () => noteApi.list(user!.id, projectId!),
    enabled: Boolean(user && projectId),
  });
};

export const useNoteQuery = (noteId: string | undefined, projectId?: string) =>
  useQuery({
    queryKey: [...queryKeys.notes, projectId, noteId],
    queryFn: () => noteApi.get(noteId!, projectId),
    enabled: Boolean(noteId),
  });

export const useTasksQuery = (projectId: string | undefined) => {
  const { user } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.tasks, projectId],
    queryFn: () => taskApi.list(user!.id, projectId!),
    enabled: Boolean(user && projectId),
  });
};

export const usePointEventsQuery = () => {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.pointEvents,
    queryFn: () => pointEventApi.list(user!.id),
    enabled: Boolean(user),
  });
};

export const useDashboardSnapshot = (projectId: string | undefined) => {
  const profileQuery = useProfileQuery();
  const notesQuery = useNotesQuery(projectId);
  const tasksQuery = useTasksQuery(projectId);

  const dashboard = useMemo(() => {
    const notes = notesQuery.data ?? [];
    const tasks = tasksQuery.data ?? [];
    const todaysTasks = tasks
      .filter((task) => task.status !== 'done' && isToday(task.due_date))
      .slice(0, 5);
    const recentNotes = notes.slice(0, 5);
    const completedToday = tasks.filter((task) => isToday(task.completed_at)).length;

    return {
      completedToday,
      dueSoonCount: todaysTasks.length,
      openTasks: tasks.filter((task) => task.status !== 'done').length,
      pointsBalance: profileQuery.data?.points_balance ?? 0,
      recentNotes,
      streak: profileQuery.data?.current_streak ?? 0,
      todaysTasks,
    };
  }, [notesQuery.data, profileQuery.data, tasksQuery.data]);

  return {
    dashboard,
    isLoading: profileQuery.isLoading || notesQuery.isLoading || tasksQuery.isLoading,
    profile: profileQuery.data ?? null,
    notes: notesQuery.data ?? [],
    tasks: tasksQuery.data ?? [],
  };
};

export const useRewardUnlocks = (profile: Profile | null) =>
  useMemo(
    () => getAvailableRewardThemes(profile?.points_balance ?? 0, rewardThemes),
    [profile],
  );

export const useFolderMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createFolder: useMutation({
      mutationFn: (values: Pick<Folder, 'color' | 'parent_id' | 'project_id' | 'title'>) =>
        folderApi.create(user!.id, values),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
    deleteFolder: useMutation({
      mutationFn: ({
        fallbackFolderId,
        folderId,
        projectId,
      }: {
        fallbackFolderId: string;
        folderId: string;
        projectId: string;
      }) => folderApi.delete(folderId, fallbackFolderId, projectId),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
    updateFolder: useMutation({
      mutationFn: ({
        folderId,
        values,
      }: {
        folderId: string;
        values: Partial<Pick<Folder, 'title' | 'color' | 'parent_id'>>;
      }) => folderApi.update(folderId, values),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
  };
};

export const useNoteMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createNote: useMutation({
      mutationFn: (values: Pick<Note, 'content' | 'folder_id' | 'is_pinned' | 'project_id' | 'tags' | 'title'>) =>
        noteApi.create(user!.id, values),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
    deleteNote: useMutation({
      mutationFn: (noteId: string) => noteApi.delete(noteId),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
    updateNote: useMutation({
      mutationFn: ({
        noteId,
        values,
      }: {
        noteId: string;
        values: Partial<
          Pick<Note, 'content' | 'folder_id' | 'is_pinned' | 'project_id' | 'tags' | 'title'>
        >;
      }) => noteApi.update(noteId, values),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
  };
};

export const useTaskMutations = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return {
    createTask: useMutation({
      mutationFn: (
        values: Pick<
          Task,
          'description' | 'due_date' | 'folder_id' | 'priority' | 'project_id' | 'status' | 'title'
        >,
      ) => taskApi.create(user!.id, values),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
    deleteTask: useMutation({
      mutationFn: (taskId: string) => taskApi.delete(taskId),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
    updateTask: useMutation({
      mutationFn: ({
        taskId,
        values,
      }: {
        taskId: string;
        values: Partial<
          Pick<
            Task,
            'description' | 'due_date' | 'folder_id' | 'priority' | 'project_id' | 'status' | 'title'
          >
        >;
      }) => taskApi.update(taskId, values),
      onSuccess: () => invalidateWorkspace(queryClient),
    }),
  };
};

export const useProfileMutation = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: (values: Pick<Profile, 'display_name' | 'username' | 'active_theme'>) =>
      profileApi.update(user!.id, values),
    onSuccess: () => invalidateWorkspace(queryClient),
  });
};

export const useAppConfigMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: {
      gemini_api_key?: string;
      gemini_model?: string;
      gemini_min_request_interval_ms?: number;
      onboarding_seen?: boolean;
      orchestrator_url?: string;
    }) => appConfigApi.update(values),
    onSuccess: async (config: AppConfig) => {
      queryClient.setQueryData(queryKeys.appConfig, config);
      await queryClient.invalidateQueries({ queryKey: queryKeys.appConfig });
    },
  });
};
