import { Columns3, FilePlus2, FolderPlus, LocateFixed, Minus, Plus, Sparkles, SquareCheckBig } from 'lucide-react';

interface FloatingToolbarProps {
  onCreateAiResult: () => void;
  onCreateBoard: () => void;
  onCreateFolder: () => void;
  onCreateNote: () => void;
  onCreateTask: () => void;
  onResetView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoom: number;
}

const actionButtonClass =
  'flex h-11 w-11 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.05] text-white transition hover:border-white/[0.16] hover:bg-white/[0.08]';

export const FloatingToolbar = ({
  onCreateAiResult,
  onCreateBoard,
  onCreateFolder,
  onCreateNote,
  onCreateTask,
  onResetView,
  onZoomIn,
  onZoomOut,
  zoom,
}: FloatingToolbarProps) => {
  return (
    <div className="absolute right-6 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-3 rounded-[26px] border border-white/[0.08] bg-[#14171c]/94 p-3 shadow-[0_20px_70px_-38px_rgba(0,0,0,0.95)] backdrop-blur-xl">
      <button type="button" onClick={onCreateNote} className={actionButtonClass} title="Quick add note">
        <FilePlus2 className="h-[18px] w-[18px]" />
      </button>
      <button type="button" onClick={onCreateTask} className={actionButtonClass} title="Quick add task">
        <SquareCheckBig className="h-[18px] w-[18px]" />
      </button>
      <button type="button" onClick={onCreateFolder} className={actionButtonClass} title="Quick add collection">
        <FolderPlus className="h-[18px] w-[18px]" />
      </button>
      <button type="button" onClick={onCreateBoard} className={actionButtonClass} title="Quick add board">
        <Columns3 className="h-[18px] w-[18px]" />
      </button>
      <button type="button" onClick={onCreateAiResult} className={actionButtonClass} title="Quick add AI result">
        <Sparkles className="h-[18px] w-[18px]" />
      </button>

      <div className="h-px w-10 bg-white/[0.08]" />

      <button type="button" onClick={onZoomIn} className={actionButtonClass} title="Zoom in">
        <Plus className="h-[18px] w-[18px]" />
      </button>
      <div className="rounded-full border border-white/[0.08] bg-white/[0.05] px-3 py-1 text-xs font-medium text-muted">
        {Math.round(zoom * 100)}%
      </div>
      <button type="button" onClick={onZoomOut} className={actionButtonClass} title="Zoom out">
        <Minus className="h-[18px] w-[18px]" />
      </button>
      <button type="button" onClick={onResetView} className={actionButtonClass} title="Center canvas">
        <LocateFixed className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
};
