import { LocateFixed, Minus, Plus } from 'lucide-react';

import { useI18n } from '@/lib/i18n';

interface CanvasZoomDockProps {
  onReset: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoom: number;
}

const buttonClass =
  'flex h-10 w-10 items-center justify-center rounded-[14px] border border-white/[0.08] bg-white/[0.04] text-white transition hover:border-white/[0.14] hover:bg-white/[0.07]';

export const CanvasZoomDock = ({ onReset, onZoomIn, onZoomOut, zoom }: CanvasZoomDockProps) => {
  const { text } = useI18n();

  return (
    <div className="absolute bottom-28 right-6 z-20 flex items-center gap-2 rounded-[18px] border border-white/[0.08] bg-[#11141a]/94 px-2 py-2 shadow-[0_20px_60px_-36px_rgba(0,0,0,0.96)] backdrop-blur-2xl">
      <button type="button" onClick={onZoomOut} className={buttonClass} title={text.canvas.zoom.out}>
        <Minus className="h-4 w-4" />
      </button>
      <div className="min-w-[48px] text-center text-xs font-medium text-muted">{Math.round(zoom * 100)}%</div>
      <button type="button" onClick={onZoomIn} className={buttonClass} title={text.canvas.zoom.in}>
        <Plus className="h-4 w-4" />
      </button>
      <button type="button" onClick={onReset} className={buttonClass} title={text.canvas.zoom.center}>
        <LocateFixed className="h-4 w-4" />
      </button>
    </div>
  );
};
