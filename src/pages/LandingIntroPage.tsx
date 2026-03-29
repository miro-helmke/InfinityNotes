import infinityNotesLogo from '@/assets/logo-trasnparent.png';

export const LandingIntroPage = () => (
  <div className="sf-canvas-shell relative min-h-screen overflow-hidden text-foreground">
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(var(--color-accent),0.12),transparent_22%),radial-gradient(circle_at_bottom_right,rgba(56,189,248,0.08),transparent_24%)]" />
      <div
        className="absolute inset-0 opacity-85"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, var(--sf-canvas-dot) 1px, transparent 0)',
          backgroundSize: '24px 24px',
        }}
      />
    </div>

    <div className="relative z-10 flex min-h-screen items-center justify-center">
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
  </div>
);
