import type { LucideIcon } from 'lucide-react';

export interface CanvasContextMenuItem {
  description: string;
  icon: LucideIcon;
  label: string;
  onSelect: () => void;
  tone?: 'default' | 'danger';
}

interface CanvasContextMenuProps {
  items: CanvasContextMenuItem[];
  onClose: () => void;
  position: { x: number; y: number } | null;
}

const menuItemClass =
  'flex w-full items-start gap-3 rounded-[16px] px-3 py-2.5 text-left transition hover:bg-white/[0.05]';

export const CanvasContextMenu = ({
  items,
  onClose,
  position,
}: CanvasContextMenuProps) => {
  if (!position || !items.length) {
    return null;
  }

  const menuHeight = items.length * 62 + 16;
  const top = Math.max(12, Math.min(position.y, window.innerHeight - menuHeight - 12));
  const left = Math.max(12, Math.min(position.x, window.innerWidth - 272));

  return (
    <div
      className="fixed z-40 w-[248px] rounded-[22px] border border-white/[0.08] bg-[#11141a]/96 p-2 shadow-[0_28px_90px_-40px_rgba(0,0,0,0.96)] backdrop-blur-2xl"
      style={{ left, top }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {items.map((item) => {
        const Icon = item.icon;

        return (
          <button
            key={`${item.label}-${item.description}`}
            type="button"
            onClick={() => {
              item.onSelect();
              onClose();
            }}
            className={menuItemClass}
          >
            <Icon
              className={`mt-0.5 h-4 w-4 ${
                item.tone === 'danger' ? 'text-rose-300' : 'text-white'
              }`}
            />
            <div>
              <div className={item.tone === 'danger' ? 'text-sm text-rose-100' : 'text-sm text-white'}>
                {item.label}
              </div>
              <div className="text-xs text-muted">{item.description}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
