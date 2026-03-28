import { ChevronDown, ChevronUp, MessageSquareText, Plus, SendHorizontal } from 'lucide-react';

import { useI18n } from '@/lib/i18n';
import type { ChatThread } from '@/types/domain';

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
  const roleLabel: Record<CompactChatMessage['role'], string> = {
    assistant: text.canvas.assistant.roleAssistant,
    system: text.canvas.assistant.roleSystem,
    tool: text.canvas.assistant.roleTool,
    user: text.canvas.assistant.roleUser,
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-40 flex justify-center px-4">
      <div className="pointer-events-auto flex w-full max-w-[860px] flex-col gap-3">
        {isExpanded && !isDockCollapsed ? (
          <div className="overflow-hidden rounded-[30px] border border-white/[0.06] bg-[#0b1016]/38 shadow-[0_30px_90px_-60px_rgba(0,0,0,0.92)] backdrop-blur-[28px]">
            <div className="flex items-center gap-2 border-b border-white/[0.05] px-3 py-3">
              <button
                type="button"
                onClick={onToggleExpanded}
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.03] text-white/[0.72] transition hover:border-white/[0.1] hover:bg-white/[0.06] hover:text-white"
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
                          : 'border-white/[0.06] bg-white/[0.03] text-white/[0.6] hover:border-white/[0.1] hover:bg-white/[0.05] hover:text-white'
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
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.03] text-white/[0.72] transition hover:border-white/[0.1] hover:bg-white/[0.06] hover:text-white"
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
                          ? 'border-white/[0.05] bg-white/[0.028] text-white/[0.82]'
                          : 'border-white/[0.04] bg-black/[0.14] text-white/[0.74]'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.24em] text-white/[0.3]">
                        <span>{roleLabel[message.role]}</span>
                        <span>{formatTime(message.createdAt ?? message.created_at ?? '', localeTag)}</span>
                      </div>
                      <p className="line-clamp-5 whitespace-pre-wrap break-words leading-6 text-white/[0.84]">
                        {message.content}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-sm text-white/[0.4]">{text.canvas.assistant.noChatYet}</div>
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
            className={`absolute bottom-0 inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.09] bg-[#0d1117]/78 px-4 text-sm text-white/[0.76] shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/[0.14] hover:bg-[#121821] hover:text-white ${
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
                className="inline-flex h-8 items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 text-xs text-white/[0.66] transition hover:border-white/[0.11] hover:bg-white/[0.05] hover:text-white"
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
                  className="inline-flex h-[110px] w-12 shrink-0 items-center justify-center rounded-[24px] border border-white/[0.06] bg-[#0f141b]/58 text-white/[0.74] shadow-[0_20px_44px_-30px_rgba(0,0,0,0.95)] backdrop-blur-[22px] transition hover:border-white/[0.1] hover:bg-[#141a22]/72 hover:text-white"
                  title={isExpanded ? text.canvas.assistant.hideChat : text.canvas.assistant.showChat}
                >
                  <MessageSquareText className="h-4 w-4" />
                </button>

                <div className="relative flex-1 overflow-hidden rounded-[28px] border border-white/[0.055] bg-[#10151c]/68 shadow-[0_26px_70px_-46px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-[24px] transition focus-within:border-emerald-300/18 focus-within:bg-[#121922]/78">
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/[0.05]" />

                  <textarea
                    value={prompt}
                    onChange={(event) => onPromptChange(event.target.value)}
                    placeholder={text.canvas.assistant.askGemini}
                    rows={3}
                    disabled={disabled}
                    className="min-h-[110px] w-full resize-none bg-transparent px-5 py-4 pr-20 text-[15px] leading-6 text-white placeholder:text-white/[0.26] outline-none"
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
                    className="absolute bottom-4 right-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-300/16 bg-emerald-400/[0.18] text-emerald-50 transition hover:border-emerald-300/24 hover:bg-emerald-400/[0.26] disabled:cursor-not-allowed disabled:border-white/[0.06] disabled:bg-white/[0.05] disabled:text-white/[0.32]"
                    title={text.canvas.assistant.sendPrompt}
                  >
                    <SendHorizontal className="h-4 w-4" />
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
