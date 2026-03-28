import { Bot, MessageSquare, Sparkles } from 'lucide-react';

import { GlassCard } from '@/components';
import { isStringArrayJson, type PromptLog } from '@/types/domain';

import type { CanvasChatMessage, CanvasNodeSnapshot } from './types';

interface CanvasAgentPanelProps {
  isRunning: boolean;
  messages: CanvasChatMessage[];
  promptLogs: PromptLog[];
  selectedNode: CanvasNodeSnapshot | null;
}

const formatTime = (value: string) =>
  new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));

export const CanvasAgentPanel = ({
  isRunning,
  messages,
  promptLogs,
  selectedNode,
}: CanvasAgentPanelProps) => {
  return (
    <GlassCard className="absolute left-6 top-6 z-10 w-[340px] border-white/[0.08] bg-[#14171c]/94" padding="none">
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.18em] text-muted">Canvas agent</div>
            <div className="mt-1 text-sm text-white">Selection-aware prompt layer</div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.05] px-3 py-1 text-[11px] uppercase tracking-[0.16em] text-muted">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            {isRunning ? 'Thinking' : 'Ready'}
          </div>
        </div>

        {selectedNode ? (
          <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.05] p-3">
            <div className="text-[11px] uppercase tracking-[0.18em] text-muted">{selectedNode.kind}</div>
            <div className="mt-2 text-sm font-semibold text-white">{selectedNode.title}</div>
            <div className="mt-2 whitespace-pre-line text-xs leading-6 text-muted">
              {selectedNode.content || 'No description yet.'}
            </div>
          </div>
        ) : (
          <div className="rounded-[22px] border border-dashed border-white/[0.08] bg-white/[0.03] p-3 text-sm text-muted">
            Select a card to target AI changes, or prompt the agent to create something new.
          </div>
        )}

        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted">Recent prompts</div>
          {promptLogs.slice(0, 3).map((prompt) => {
            const targets = isStringArrayJson(prompt.target_item_ids) ? prompt.target_item_ids.length : 0;

            return (
              <div key={prompt.id} className="rounded-[20px] border border-white/[0.08] bg-white/[0.05] px-3 py-3 text-sm text-muted">
                <div className="line-clamp-2 text-white/[0.88]">{prompt.prompt_text}</div>
                <div className="mt-2 text-[11px] uppercase tracking-[0.18em] text-muted">
                  {formatTime(prompt.created_at)} · {targets} targets
                </div>
              </div>
            );
          })}
          {!promptLogs.length ? (
            <div className="rounded-[20px] border border-dashed border-white/[0.08] bg-white/[0.03] px-3 py-3 text-sm text-muted">
              Your prompt history will appear here.
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted">Conversation</div>
          {messages.slice(-3).map((message) => (
            <div
              key={message.id}
              className={`rounded-[20px] border px-3 py-3 text-sm leading-6 ${
                message.role === 'user'
                  ? 'border-accent/20 bg-accent/10 text-white'
                  : 'border-white/[0.08] bg-white/[0.05] text-muted'
              }`}
            >
              <div className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-muted">
                {message.role === 'user' ? <MessageSquare className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                {message.role}
              </div>
              {message.content}
            </div>
          ))}
        </div>
      </div>
    </GlassCard>
  );
};
