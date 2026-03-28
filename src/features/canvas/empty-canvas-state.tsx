import { useI18n } from '@/lib/i18n';

export const EmptyCanvasState = () => {
  const { text } = useI18n();

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="rounded-full border border-white/[0.08] bg-[#11141a]/88 px-5 py-3 text-sm text-muted shadow-[0_20px_60px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl">
        {text.canvas.emptyState}
      </div>
    </div>
  );
};
