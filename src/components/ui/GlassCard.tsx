import type { HTMLAttributes } from 'react';

import { cn } from '../utils';

type GlassCardTone = 'surface' | 'hero' | 'muted';
type GlassCardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: GlassCardTone;
  padding?: GlassCardPadding;
  interactive?: boolean;
}

const toneClasses: Record<GlassCardTone, string> = {
  surface:
    'border-[color:var(--sf-border)] bg-[color:var(--sf-panel-bg)] text-foreground shadow-[var(--sf-shadow-soft)]',
  hero:
    'border-[color:var(--sf-border-strong)] [background:var(--sf-panel-bg-hero)] text-foreground shadow-[var(--sf-shadow)]',
  muted:
    'border-[color:var(--sf-border)] bg-[color:var(--sf-panel-bg-muted)] text-foreground shadow-[var(--sf-shadow-soft)]',
};

const paddingClasses: Record<GlassCardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export function GlassCard({
  className,
  tone = 'surface',
  padding = 'md',
  interactive = false,
  ...props
}: GlassCardProps) {
  return (
    <div
      className={cn(
        'rounded-[26px] border supports-[backdrop-filter]:backdrop-blur-xl transition-all duration-200',
        toneClasses[tone],
        paddingClasses[padding],
        interactive &&
          'hover:-translate-y-px hover:border-[color:var(--sf-border-strong)] hover:shadow-[var(--sf-shadow)]',
        className,
      )}
      {...props}
    />
  );
}
