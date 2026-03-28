import type { KeyboardEvent } from 'react';
import { SendHorizontal, Sparkles } from 'lucide-react';

interface BottomPromptBarProps {
  isRunning: boolean;
  onPromptChange: (value: string) => void;
  onSubmit: () => void;
  prompt: string;
  selectedNodeTitle: string | null;
}

export const BottomPromptBar = ({
  isRunning,
  onPromptChange,
  onSubmit,
  prompt,
  selectedNodeTitle,
}: BottomPromptBarProps) => {
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="absolute bottom-6 left-1/2 z-20 w-full max-w-[760px] -translate-x-1/2 px-4">
      <div className="rounded-[28px] border border-white/[0.08] bg-[#11141a]/96 p-4 shadow-[0_30px_120px_-60px_rgba(0,0,0,0.95)] backdrop-blur-2xl">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-3 py-1.5 text-xs font-medium text-white">
            <Sparkles className="h-3.5 w-3.5" />
            Assistant
          </div>
          {selectedNodeTitle ? (
            <div className="inline-flex max-w-[280px] items-center rounded-full border border-white/[0.08] bg-white/[0.05] px-3 py-1.5 text-xs text-muted">
              Target: {selectedNodeTitle}
            </div>
          ) : (
            <div className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.05] px-3 py-1.5 text-xs text-muted">
              No selection - create new content
            </div>
          )}
          <div className="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.05] px-3 py-1.5 text-xs text-muted">
            Enter to send
          </div>
        </div>

        <div className="flex items-end gap-3">
          <textarea
            rows={2}
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="What would you like to create or change?"
            className="sf-input min-h-[88px] flex-1 rounded-[22px] px-4 py-4 text-sm leading-6"
          />
          <button
            type="button"
            onClick={onSubmit}
            disabled={isRunning || !prompt.trim()}
            className="inline-flex h-14 items-center gap-2 rounded-[20px] bg-accent px-5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60"
          >
            <SendHorizontal className="h-4 w-4" />
            {isRunning ? 'Running' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
};
