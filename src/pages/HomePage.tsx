import { ArrowRight, Clock3, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import infinityNotesLogo from '@/assets/logo-trasnparent.png';
import { ConfirmDialog } from '@/components';
import { useWorkspacesQuery, useWorkspaceMutations } from '@/hooks/use-canvas';
import { useAuth } from '@/hooks/use-auth';
import { useI18n } from '@/lib/i18n';

const createNextProjectTitle = (existingTitles: string[]) => {
  const baseTitle = 'New Project';
  const normalizedTitles = new Set(existingTitles.map((title) => title.trim().toLowerCase()));
  if (!normalizedTitles.has(baseTitle.toLowerCase())) {
    return baseTitle;
  }

  let nextNumber = 2;
  while (normalizedTitles.has(`${baseTitle} ${nextNumber}`.toLowerCase())) {
    nextNumber += 1;
  }

  return `${baseTitle} ${nextNumber}`;
};

export const HomePage = ({ skipSplash = false }: { skipSplash?: boolean }) => {
  const navigate = useNavigate();
  const { text } = useI18n();
  const { isLoading: authLoading, user } = useAuth();
  const workspacesQuery = useWorkspacesQuery();
  const workspaceMutations = useWorkspaceMutations();
  const [splashComplete, setSplashComplete] = useState(skipSplash);
  const [workspacePendingDelete, setWorkspacePendingDelete] = useState<{ id: string; title: string } | null>(null);
  const splashStartedAtRef = useRef(performance.now());
  const workspaces = useMemo(() => workspacesQuery.data ?? [], [workspacesQuery.data]);
  const isLoading = authLoading || workspacesQuery.isLoading;

  useEffect(() => {
    if (skipSplash) {
      setSplashComplete(true);
      return;
    }

    const minimumSplashMs = 360;
    let timeoutId: number | null = null;

    if (!isLoading) {
      const elapsedMs = performance.now() - splashStartedAtRef.current;
      const remainingMs = Math.max(0, minimumSplashMs - elapsedMs);
      timeoutId = window.setTimeout(() => {
        setSplashComplete(true);
      }, remainingMs);
    }

    return () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [isLoading, skipSplash]);

  const latestWorkspace = useMemo(() => {
    return [...workspaces].sort((left, right) => {
      return new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime();
    })[0] ?? null;
  }, [workspaces]);

  const handleOpenWorkspace = (workspaceId: string) => {
    navigate(`/workspace?project=${workspaceId}`);
  };

  const handleCreateWorkspace = async () => {
    try {
      const created = await workspaceMutations.createWorkspace.mutateAsync({
        is_default: false,
        title: createNextProjectTitle(workspaces.map((workspace) => workspace.title)),
      });

      navigate(`/workspace?project=${created.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The project could not be created.');
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!workspacePendingDelete) {
      return;
    }

    try {
      await workspaceMutations.deleteWorkspace.mutateAsync(workspacePendingDelete.id);
      toast.success('Project deleted.');
      setWorkspacePendingDelete(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The project could not be deleted.');
    }
  };
  const closeDeleteWorkspaceDialog = () => {
    setWorkspacePendingDelete(null);
  };
  return (
    <div className="sf-canvas-shell relative h-screen overflow-hidden text-foreground">
      <ConfirmDialog
        open={Boolean(workspacePendingDelete)}
        title={text.canvas.workspace.deleteWorkspace}
        description={workspacePendingDelete ? text.canvas.workspace.workspaceDeleteConfirm(workspacePendingDelete.title) : ''}
        confirmLabel={text.canvas.workspace.deleteWorkspace}
        cancelLabel={text.common.close}
        tone="danger"
        onCancel={closeDeleteWorkspaceDialog}
        onConfirm={() => void handleDeleteWorkspace()}
      />
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(var(--color-accent),0.12),transparent_22%),radial-gradient(circle_at_bottom_right,rgba(56,189,248,0.08),transparent_24%)]" />
        <div className="absolute inset-0 opacity-75" style={{ backgroundImage: 'var(--sf-canvas-board-aura)' }} />
        <div
          className="absolute inset-0 opacity-85"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, var(--sf-canvas-dot) 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
      </div>

      <div
        className={`absolute inset-0 z-20 flex items-center justify-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          splashComplete ? 'pointer-events-none scale-[1.03] opacity-0' : 'opacity-100'
        }`}
      >
        <div className="flex flex-col items-center gap-5">
          <div className="relative flex h-[6.5rem] w-[6.5rem] items-center justify-center rounded-[30px] border border-white/10 bg-white/[0.04] shadow-[0_24px_80px_-36px_rgba(var(--color-accent),0.6)] backdrop-blur-2xl">
            <div className="absolute inset-0 rounded-[30px] border border-[color:var(--sf-border)]" />
            <div className="absolute inset-[-24px] rounded-full bg-[radial-gradient(circle,rgba(var(--color-accent),0.22),transparent_68%)] blur-2xl" />
            <img
              src={infinityNotesLogo}
              alt="infinityNotes"
              className="relative h-16 w-16 object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
            />
          </div>
          <div className="text-center">
            <div className="text-[13px] uppercase tracking-[0.38em] text-muted">infinityNotes</div>
            <div className="mt-2 text-sm text-muted">Preparing your local workspace...</div>
          </div>
        </div>
      </div>

      <div
        className={`relative z-10 mx-auto flex h-screen w-full max-w-[1120px] flex-col overflow-hidden px-4 pb-4 pt-4 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:px-5 md:pb-5 md:pt-5 ${
          splashComplete ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
        }`}
      >
        <section className="mb-3 flex flex-col items-center justify-center px-2 pt-2 text-center">
          <div className="relative flex h-[3.35rem] w-[3.35rem] items-center justify-center rounded-[16px] border border-white/[0.1] bg-white/[0.04] shadow-[0_18px_46px_-26px_rgba(var(--color-accent),0.48)] backdrop-blur-2xl">
            <div className="absolute inset-0 rounded-[16px] border border-[color:var(--sf-border)]" />
            <div className="absolute inset-[-14px] rounded-full bg-[radial-gradient(circle,rgba(var(--color-accent),0.18),transparent_70%)] blur-xl" />
            <img
              src={infinityNotesLogo}
              alt="infinityNotes"
              className="relative h-10 w-10 object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.26)]"
            />
          </div>
          <div className="mt-4 text-[12px] font-medium uppercase tracking-[0.34em] text-muted">infinityNotes</div>
          <h1 className="mt-3 max-w-[580px] text-[2.7rem] font-semibold tracking-tight text-foreground md:text-[3.4rem] md:leading-[0.95]">
            Build clearly. Start fast.
          </h1>
          <p className="mt-3 max-w-[520px] text-sm leading-6 text-muted">
            Open a recent project or create a fresh canvas space for notes, tasks, ideas, and AI-guided planning.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleCreateWorkspace()}
              disabled={isLoading || workspaceMutations.createWorkspace.isPending}
              className="inline-flex min-w-[176px] items-center justify-center gap-2 rounded-[14px] border border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] px-4 py-3 text-sm font-semibold text-foreground transition hover:-translate-y-px"
            >
              Create new project
              <Plus className="h-4 w-4 text-[color:var(--sf-accent)]" />
            </button>
            <button
              type="button"
              onClick={() => (latestWorkspace ? handleOpenWorkspace(latestWorkspace.id) : handleCreateWorkspace())}
              disabled={isLoading || workspaceMutations.createWorkspace.isPending}
              className="inline-flex min-w-[176px] items-center justify-center gap-2 rounded-[14px] border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm font-semibold text-foreground transition hover:-translate-y-px hover:border-white/[0.14]"
            >
              {latestWorkspace ? 'Continue latest project' : 'Open canvas'}
              <ArrowRight className="h-4 w-4 text-[color:var(--sf-accent)]" />
            </button>
          </div>
        </section>

        <section className="mb-3 grid gap-3 md:grid-cols-3">
          <div className="sf-canvas-panel rounded-[18px] px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.24em] text-muted">Total projects</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{workspaces.length}</div>
          </div>
          <div className="sf-canvas-panel rounded-[18px] px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.24em] text-muted">Latest</div>
            <div className="mt-2 truncate text-base font-semibold text-foreground">
              {latestWorkspace?.title ?? 'No project yet'}
            </div>
          </div>
          <div className="sf-canvas-panel rounded-[18px] px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.24em] text-muted">Mode</div>
            <div className="mt-2 text-base font-semibold text-foreground">Local-first</div>
          </div>
        </section>

        <section className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1.1fr_0.7fr]">
          <div className="min-h-0">
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Recent Projects</h2>
                <p className="mt-1 text-[11px] text-muted">
                  {user?.user_metadata?.display_name
                    ? `${user.user_metadata.display_name}'s local projects`
                    : 'Your local infinityNotes workspaces'}
                </p>
              </div>
              <div className="text-[11px] text-muted">Sorted by recency</div>
            </div>

            <div className="sf-canvas-panel flex h-full min-h-0 flex-col rounded-[22px] p-3">
              {isLoading ? (
                <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-5 py-10 text-center text-sm text-muted">
                  Loading projects...
                </div>
              ) : workspaces.length ? (
                <div className="sf-scrollbar -mr-2 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-2">
                  {workspaces
                    .slice()
                    .sort((left, right) => new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime())
                    .map((workspace) => (
                      <div
                        key={workspace.id}
                        className="group rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 transition hover:-translate-y-px hover:border-white/[0.14] hover:bg-white/[0.05]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => handleOpenWorkspace(workspace.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate text-[15px] font-semibold text-foreground">{workspace.title}</div>
                            <div className="mt-1 text-[10px] uppercase tracking-[0.22em] text-muted">
                              {workspace.is_default ? 'Default project' : 'Project'}
                            </div>
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenWorkspace(workspace.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-muted transition hover:border-white/[0.08] hover:text-[color:var(--sf-accent)]"
                              title="Open project"
                            >
                              <ArrowRight className="h-4 w-4 shrink-0" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setWorkspacePendingDelete({ id: workspace.id, title: workspace.title })}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-muted transition hover:border-white/[0.08] hover:text-rose-300"
                              title="Delete project"
                            >
                              <Trash2 className="h-4 w-4 shrink-0" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                          <Clock3 className="h-3.5 w-3.5" />
                          Updated {new Date(workspace.updated_at).toLocaleString('en-US', { dateStyle: 'medium' })}
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 items-center justify-center">
                  <div className="w-full rounded-[20px] border border-dashed border-white/[0.12] bg-white/[0.03] px-5 py-10 text-center">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[16px] border border-white/[0.08] bg-white/[0.04] text-[color:var(--sf-accent)]">
                      <Plus className="h-5 w-5" />
                    </div>
                    <div className="text-base font-semibold text-foreground">No projects yet</div>
                    <p className="mx-auto mt-2 max-w-[360px] text-sm leading-6 text-muted">
                      Create your first infinityNotes project to open a new infinite canvas and start planning.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCreateWorkspace()}
                      className="mt-5 inline-flex items-center gap-2 rounded-full border border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] px-4 py-2.5 text-sm font-medium text-foreground transition hover:-translate-y-px"
                    >
                      <Plus className="h-4 w-4" />
                      Create project
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="sf-canvas-panel flex min-h-0 flex-col rounded-[22px] p-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-muted">
              Quick start guide
            </div>
            <div className="mt-4 grid gap-3">
              {[
                {
                  title: 'Pick a project',
                  body: 'Select an existing workspace or create a fresh one to start clean.',
                },
                {
                  title: 'Build visually',
                  body: 'Drag, connect, and grow plans with notes, tasks, text, and AI playback.',
                },
                {
                  title: 'Keep context clean',
                  body: 'Use separate projects to keep chats, plans, and workflows focused.',
                },
              ].map((item, index) => (
                <div
                  key={item.title}
                  className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3.5"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-[11px] font-semibold text-[color:var(--sf-accent)]">
                      {index + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground">{item.title}</div>
                      <div className="mt-1.5 text-sm leading-6 text-muted">{item.body}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

