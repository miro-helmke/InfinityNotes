import { useLayoutEffect, useRef, useState } from 'react';

import { ChevronDown, ChevronUp, MessageSquareText, Plus, SendHorizontal } from 'lucide-react';

import { useI18n } from '@/lib/i18n';
import type { ChatThread } from '@/types/domain';

const MIN_COMPOSER_HEIGHT = 74;
const MAX_COMPOSER_HEIGHT = 280;

type CompactChatMessage = {
  content: string;
  createdAt?: string;
  created_at?: string;
  id: string;
  role: 'assistant' | 'system' | 'tool' | 'user';
};

type CanvasAssistantPanelProps = {
  activeThreadId: string | null;
  cooldownRemainingSeconds: number;
  isDockCollapsed: boolean;
  isExpanded: boolean;
  isCoolingDown: boolean;
  isReady: boolean;
  isRunning: boolean;
  messages: CompactChatMessage[];
  prompt: string;
  threads: ChatThread[];
  onCreateThread: () => void;
  onPromptChange: (value: string) => void;
  onRenameThread: (threadId: string) => void;
  onSelectThread: (threadId: string) => void;
  onSubmit: () => void;
  onToggleDock: () => void;
  onToggleExpanded: () => void;
};

const formatTime = (value: string, localeTag: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const CanvasAssistantPanel = ({
  activeThreadId,
  cooldownRemainingSeconds,
  isDockCollapsed,
  isExpanded,
  isCoolingDown,
  isReady,
  isRunning,
  messages,
  prompt,
  threads,
  onCreateThread,
  onPromptChange,
  onRenameThread,
  onSelectThread,
  onSubmit,
  onToggleDock,
  onToggleExpanded,
}: CanvasAssistantPanelProps) => {
  const { localeTag, text } = useI18n();
  const messagePreview = messages.slice(-10);
  const disabled = isRunning || isCoolingDown || !isReady;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [composerHeight, setComposerHeight] = useState(MIN_COMPOSER_HEIGHT);
  const roleLabel: Record<CompactChatMessage['role'], string> = {
    assistant: text.canvas.assistant.roleAssistant,
    system: text.canvas.assistant.roleSystem,
    tool: text.canvas.assistant.roleTool,
    user: text.canvas.assistant.roleUser,
  };

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    textarea.style.height = '0px';
    const nextHeight = Math.max(MIN_COMPOSER_HEIGHT, Math.min(textarea.scrollHeight, MAX_COMPOSER_HEIGHT));
    textarea.style.height = `${nextHeight}px`;
    setComposerHeight((current) => (current === nextHeight ? current : nextHeight));
  }, [prompt]);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-40 flex justify-center px-4">
      <div className="pointer-events-auto flex w-full max-w-[645px] flex-col gap-3">
        {isExpanded && !isDockCollapsed ? (
          <div className="sf-canvas-panel overflow-hidden rounded-[30px]">
            <div className="flex items-center gap-2 border-b border-[color:var(--sf-border)] px-3 py-3">
              <button
                type="button"
                onClick={onToggleExpanded}
                className="sf-canvas-panel-soft inline-flex h-10 w-10 items-center justify-center rounded-2xl text-muted transition hover:text-foreground"
                title={text.canvas.assistant.hideChat}
              >
                <MessageSquareText className="h-4 w-4" />
              </button>

              <div className="scrollbar-none flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
                {threads.map((thread) => {
                  const isActive = thread.id === activeThreadId;

                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => onSelectThread(thread.id)}
                      onDoubleClick={() => onRenameThread(thread.id)}
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs transition ${
                        isActive
                          ? 'border-emerald-300/28 bg-emerald-400/[0.14] text-white shadow-[0_10px_30px_-20px_rgba(16,185,129,0.8)]'
                          : 'border-white/[0.06] bg-white/[0.03] text-muted hover:border-white/[0.1] hover:bg-white/[0.05] hover:text-foreground'
                      }`}
                      title={thread.title}
                    >
                      {thread.title}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onCreateThread}
                className="sf-canvas-panel-soft inline-flex h-10 w-10 items-center justify-center rounded-2xl text-muted transition hover:text-foreground"
                title={text.canvas.assistant.newThread}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[250px] overflow-y-auto px-3 py-3">
              {messagePreview.length ? (
                <div className="space-y-2.5">
                  {messagePreview.map((message) => (
                    <div
                      key={message.id}
                      className={`rounded-[22px] border px-4 py-3 text-sm backdrop-blur-sm ${
                        message.role === 'user'
                          ? 'border-white/[0.05] bg-white/[0.028] text-foreground'
                          : 'border-white/[0.04] bg-black/[0.06] text-foreground'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.24em] text-muted">
                        <span>{roleLabel[message.role]}</span>
                        <span>{formatTime(message.createdAt ?? message.created_at ?? '', localeTag)}</span>
                      </div>
                      <p className="line-clamp-5 whitespace-pre-wrap break-words leading-6 text-foreground">
                        {message.content}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-sm text-muted">{text.canvas.assistant.noChatYet}</div>
              )}
            </div>
          </div>
        ) : null}

        {!isReady ? (
          <div className="rounded-full border border-amber-300/14 bg-amber-300/[0.07] px-4 py-2 text-center text-xs text-amber-100/84 backdrop-blur-md">
            {text.canvas.assistant.configure}
          </div>
        ) : null}

        {isCoolingDown ? (
          <div className="rounded-full border border-amber-300/14 bg-amber-300/[0.07] px-4 py-2 text-center text-xs text-amber-100/84 backdrop-blur-md">
            {text.canvas.assistant.retryIn(cooldownRemainingSeconds)}
          </div>
        ) : null}

        <div className="relative flex justify-center">
          <button
            type="button"
            onClick={onToggleDock}
            className={`sf-canvas-panel-soft absolute bottom-0 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm text-muted transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground ${
              isDockCollapsed
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-4 opacity-0'
            }`}
            title={text.canvas.assistant.showPrompt}
          >
            <ChevronUp className="h-3.5 w-3.5" />
            {text.canvas.assistant.prompt}
          </button>

          <div
            className={`w-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isDockCollapsed
                ? 'pointer-events-none translate-y-24 opacity-0'
                : 'pointer-events-auto translate-y-0 opacity-100'
            }`}
          >
            <div className="flex items-center justify-center px-3 pt-2">
              <button
                type="button"
                onClick={onToggleDock}
                className="sf-canvas-panel-soft inline-flex h-8 items-center gap-2 rounded-full px-3 text-xs text-muted transition hover:text-foreground"
                title={text.canvas.assistant.hidePrompt}
              >
                <ChevronDown className="h-3.5 w-3.5" />
                {text.canvas.assistant.prompt}
              </button>
            </div>

            <div className="px-0 pb-0 pt-2">
              <div className="flex items-stretch gap-2.5">
                <button
                  type="button"
                  onClick={onToggleExpanded}
                  className="sf-canvas-panel-soft inline-flex w-12 shrink-0 items-center justify-center rounded-[24px] text-muted transition hover:text-foreground"
                  style={{ height: composerHeight }}
                  title={isExpanded ? text.canvas.assistant.hideChat : text.canvas.assistant.showChat}
                >
                  <MessageSquareText className="h-4 w-4" />
                </button>

                <div
                  className="sf-canvas-panel-soft relative flex-1 overflow-hidden rounded-[28px] transition-[height,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-within:border-emerald-300/18"
                  style={{ height: composerHeight }}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/[0.05]" />

                  <textarea
                    ref={textareaRef}
                    value={prompt}
                    onChange={(event) => onPromptChange(event.target.value)}
                    placeholder={text.canvas.assistant.askGemini}
                    rows={1}
                    disabled={disabled}
                    className="sf-scrollbar w-full resize-none overflow-y-auto bg-transparent px-5 py-4 pr-16 text-[15px] leading-6 text-foreground placeholder:text-muted outline-none transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        onSubmit();
                      }
                    }}
                  />

                  <button
                    type="button"
                    onClick={onSubmit}
                    disabled={disabled || !prompt.trim()}
                    className="absolute bottom-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.05] text-foreground/88 shadow-[0_10px_22px_-18px_rgba(15,23,42,0.75)] transition hover:border-[color:var(--sf-accent)] hover:bg-[color:var(--sf-accent-soft)] hover:text-foreground disabled:cursor-not-allowed disabled:border-white/[0.06] disabled:bg-white/[0.03] disabled:text-white/[0.24]"
                    title={text.canvas.assistant.sendPrompt}
                  >
                    <SendHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
