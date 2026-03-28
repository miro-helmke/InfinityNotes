import { ArrowRight, Clock3, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import studyflowLogo from '@/assets/logo-trasnparent.png';
import { useWorkspacesQuery, useWorkspaceMutations } from '@/hooks/use-canvas';
import { useAuth } from '@/hooks/use-auth';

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

export const HomePage = () => {
  const navigate = useNavigate();
  const { isLoading: authLoading, user } = useAuth();
  const workspacesQuery = useWorkspacesQuery();
  const workspaceMutations = useWorkspaceMutations();
  const [splashComplete, setSplashComplete] = useState(false);
  const workspaces = useMemo(() => workspacesQuery.data ?? [], [workspacesQuery.data]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setSplashComplete(true);
    }, 1150);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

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

  const handleDeleteWorkspace = async (workspaceId: string, workspaceTitle: string) => {
    const confirmed = window.confirm(`Delete "${workspaceTitle}" and all of its canvas data?`);
    if (!confirmed) {
      return;
    }

    try {
      await workspaceMutations.deleteWorkspace.mutateAsync(workspaceId);
      toast.success('Project deleted.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The project could not be deleted.');
    }
  };

  const isLoading = authLoading || workspacesQuery.isLoading;

  return (
    <div className="sf-canvas-shell relative h-screen overflow-hidden text-foreground">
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
              src={studyflowLogo}
              alt="StudyFlow"
              className="relative h-16 w-16 object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
            />
          </div>
          <div className="text-center">
            <div className="text-[13px] uppercase tracking-[0.38em] text-muted">StudyFlow</div>
            <div className="mt-2 text-sm text-muted">Preparing your local workspace...</div>
          </div>
        </div>
      </div>

      <div
        className={`relative z-10 mx-auto flex h-screen w-full max-w-[1120px] flex-col overflow-hidden px-4 pb-4 pt-4 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:px-5 md:pb-5 md:pt-5 ${
          splashComplete ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
        }`}
      >
        <section className="sf-canvas-panel mb-3 overflow-hidden rounded-[28px] px-4 py-4 md:px-5 md:py-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)] lg:items-center">
            <div className="min-w-0">
              <div className="mb-3 flex items-center gap-3">
                <div className="relative flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-[16px] border border-white/[0.1] bg-white/[0.04] shadow-[0_18px_46px_-26px_rgba(var(--color-accent),0.48)] backdrop-blur-2xl">
                  <div className="absolute inset-0 rounded-[16px] border border-[color:var(--sf-border)]" />
                  <div className="absolute inset-[-14px] rounded-full bg-[radial-gradient(circle,rgba(var(--color-accent),0.18),transparent_70%)] blur-xl" />
                  <img
                    src={studyflowLogo}
                    alt="StudyFlow"
                    className="relative h-10 w-10 object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.26)]"
                  />
                </div>
                <div>
                  <div className="text-[12px] font-medium uppercase tracking-[0.32em] text-muted">StudyFlow</div>
                  <div className="mt-1 text-sm text-muted">Local project workspace</div>
                </div>
              </div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[10px] uppercase tracking-[0.28em] text-muted">
                <Sparkles className="h-3.5 w-3.5 text-[color:var(--sf-accent)]" />
                Project hub
              </div>
              <h1 className="max-w-[620px] text-[2.4rem] font-semibold tracking-tight text-foreground md:text-[3rem] md:leading-[0.98]">
                Start fast, stay organized, and jump into the right canvas.
              </h1>
              <p className="mt-2.5 max-w-[620px] text-sm leading-6 text-muted md:text-[14px]">
                Create a fresh project, reopen your latest one, or pick any existing workspace and keep
                planning without losing context.
              </p>
            </div>

            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => (latestWorkspace ? handleOpenWorkspace(latestWorkspace.id) : handleCreateWorkspace())}
                  disabled={isLoading || workspaceMutations.createWorkspace.isPending}
                  className="inline-flex items-center justify-between rounded-[20px] border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-left transition hover:-translate-y-px hover:border-white/[0.14]"
                >
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      {latestWorkspace ? 'Continue latest project' : 'Open canvas'}
                    </div>
                    <div className="mt-1 text-xs leading-5 text-muted">
                      {latestWorkspace ? latestWorkspace.title : 'Jump into your first workspace.'}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[color:var(--sf-accent)]" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleCreateWorkspace()}
                  disabled={isLoading || workspaceMutations.createWorkspace.isPending}
                  className="inline-flex items-center justify-between rounded-[20px] border border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] px-4 py-3 text-left transition hover:-translate-y-px"
                >
                  <div>
                    <div className="text-sm font-semibold text-foreground">Create new project</div>
                    <div className="mt-1 text-xs leading-5 text-muted">Start a fresh canvas for a new plan.</div>
                  </div>
                  <Plus className="h-4 w-4 text-[color:var(--sf-accent)]" />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3">
                  <div className="text-[10px] uppercase tracking-[0.24em] text-muted">Projects</div>
                  <div className="mt-1.5 text-xl font-semibold text-foreground">{workspaces.length}</div>
                </div>
                <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3">
                  <div className="text-[10px] uppercase tracking-[0.24em] text-muted">Latest</div>
                  <div className="mt-1.5 truncate text-sm font-medium text-foreground">
                    {latestWorkspace?.title ?? 'No project yet'}
                  </div>
                </div>
                <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3">
                  <div className="text-[10px] uppercase tracking-[0.24em] text-muted">Mode</div>
                  <div className="mt-1.5 text-sm font-medium text-foreground">Local-first desktop</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1.12fr_0.88fr]">
          <div className="sf-canvas-panel flex min-h-0 flex-col rounded-[26px] p-4 md:p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[1.05rem] font-semibold text-foreground">Projects</h2>
                <p className="mt-1 text-xs text-muted">
                  {user?.user_metadata?.display_name
                    ? `${user.user_metadata.display_name}'s local projects`
                    : 'Your local StudyFlow workspaces'}
                </p>
              </div>
              <div className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted">
                {workspaces.length} {workspaces.length === 1 ? 'project' : 'projects'}
              </div>
            </div>

            {isLoading ? (
              <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.03] px-5 py-10 text-center text-sm text-muted">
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
                      className="group rounded-[20px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 transition hover:-translate-y-px hover:border-white/[0.14] hover:bg-white/[0.05]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handleOpenWorkspace(workspace.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[15px] font-semibold text-foreground">{workspace.title}</div>
                          <div className="mt-1 text-[11px] uppercase tracking-[0.24em] text-muted">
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
                            onClick={() => void handleDeleteWorkspace(workspace.id, workspace.title)}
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
              <div className="rounded-[26px] border border-dashed border-white/[0.12] bg-white/[0.03] px-5 py-10 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[20px] border border-white/[0.08] bg-white/[0.04] text-[color:var(--sf-accent)]">
                  <Plus className="h-5 w-5" />
                </div>
                <div className="text-lg font-semibold text-foreground">No projects yet</div>
                <p className="mx-auto mt-2 max-w-[420px] text-sm leading-6 text-muted">
                  Create your first StudyFlow project to open a new infinity canvas and start planning.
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
            )}
          </div>

          <div className="sf-canvas-panel flex min-h-0 flex-col rounded-[26px] p-4 md:p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-muted">
                  Quick start
                </div>
                <h2 className="mt-3 text-[1.05rem] font-semibold text-foreground">How to use StudyFlow</h2>
              </div>
            </div>
            <div className="grid gap-2.5">
              {[
                {
                  title: 'Pick a project',
                  body: 'Open the latest one or create a fresh project for a new canvas.',
                },
                {
                  title: 'Build visually',
                  body: 'Use notes, tasks, text blocks, and AI playback to shape the board step by step.',
                },
                {
                  title: 'Keep context clean',
                  body: 'Use separate projects so chats, playback, and structure stay focused.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-4 py-3.5"
                >
                  <div className="text-sm font-medium text-foreground">{item.title}</div>
                  <div className="mt-1.5 text-sm leading-6 text-muted">{item.body}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
