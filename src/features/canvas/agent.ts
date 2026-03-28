import { env } from '@/lib/env';

import type {
  CanvasAllowedNodeType,
  CanvasAgentRateLimitPayload,
  CanvasAgentResponse,
  CanvasChatMessage,
  CanvasNodeSnapshot,
  CanvasViewport,
} from './types';

export type CanvasAssistantRuntime = {
  isConfigured: boolean;
  label: string;
  mode: 'legacy' | 'missing' | 'orchestrator';
  statusMessage: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isUuid = (value: string | null | undefined): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value.trim());

const isCanvasAgentRateLimitPayload = (value: unknown): value is CanvasAgentRateLimitPayload => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const payload = value as Partial<CanvasAgentRateLimitPayload>;
  return (
    payload.errorType === 'rate_limit' &&
    typeof payload.providerMessage === 'string' &&
    typeof payload.retryAfterMs === 'number' &&
    typeof payload.retryAt === 'string'
  );
};

export class CanvasAgentRateLimitError extends Error {
  model?: string;
  providerMessage: string;
  quotaValue?: number;
  retryAfterMs: number;
  retryAt: string;

  constructor(payload: CanvasAgentRateLimitPayload) {
    super(payload.providerMessage);
    this.name = 'CanvasAgentRateLimitError';
    this.model = payload.model;
    this.providerMessage = payload.providerMessage;
    this.quotaValue = payload.quotaValue;
    this.retryAfterMs = payload.retryAfterMs;
    this.retryAt = payload.retryAt;
  }
}

const parseResponseError = async (response: Response, fallbackMessage: string) => {
  try {
    const payload = (await response.json()) as { error?: string; message?: string };
    if (typeof payload.error === 'string' && payload.error.trim()) {
      return payload.error;
    }
    if (typeof payload.message === 'string' && payload.message.trim()) {
      return payload.message;
    }
  } catch {
    // Ignore JSON parse failures and fall back to the generic message below.
  }

  return fallbackMessage;
};

export const getCanvasAssistantRuntime = (): CanvasAssistantRuntime => {
  if (env.canvasOrchestratorUrl) {
    return {
      isConfigured: true,
      label: 'Gemini Orchestrator',
      mode: 'orchestrator',
      statusMessage:
        'Connected through the local Gemini orchestrator. Prompts stay project-aware and use function calling.',
    };
  }

  if (env.canvasAiEndpoint) {
    return {
      isConfigured: true,
      label: 'Custom AI Endpoint',
      mode: 'legacy',
      statusMessage:
        'Connected through VITE_CANVAS_AI_ENDPOINT. This bypasses the new Gemini orchestrator flow.',
    };
  }

  return {
    isConfigured: false,
    label: 'Gemini Setup Required',
    mode: 'missing',
    statusMessage:
      'Set VITE_CANVAS_ORCHESTRATOR_URL in .env and start the local orchestrator with GEMINI_API_KEY.',
  };
};

export const runCanvasAgent = async ({
  messages,
  nodes,
  prompt,
  projectId,
  threadId,
  pinnedContextIds,
  selectedNodeId,
  allowedNodeTypes,
  viewport,
}: {
  allowedNodeTypes: CanvasAllowedNodeType[];
  messages: CanvasChatMessage[];
  nodes: CanvasNodeSnapshot[];
  prompt: string;
  projectId: string;
  threadId: string;
  pinnedContextIds: string[];
  selectedNodeId: string | null;
  viewport: CanvasViewport;
}) => {
  if (env.canvasOrchestratorUrl) {
    const safeSelectedNodeIds = isUuid(selectedNodeId) ? [selectedNodeId] : [];
    const safePinnedContextIds = pinnedContextIds.filter(isUuid);

    const response = await fetch(`${env.canvasOrchestratorUrl.replace(/\/$/, '')}/v1/chat/respond`, {
      body: JSON.stringify({
        message: prompt,
        allowedNodeTypes,
        pinnedContextIds: safePinnedContextIds,
        projectId,
        selectedNodeIds: safeSelectedNodeIds,
        threadId,
        viewport,
        visibleNodeIds: nodes.map((node) => node.id),
      }),
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
    });

    if (!response.ok) {
      let structuredError: unknown = null;
      try {
        structuredError = await response.clone().json();
      } catch {
        structuredError = null;
      }

      if (response.status === 429 && isCanvasAgentRateLimitPayload(structuredError)) {
        throw new CanvasAgentRateLimitError(structuredError);
      }

      throw new Error(
        await parseResponseError(
          response,
          `Project assistant request failed with status ${response.status}.`,
        ),
      );
    }

    const json = (await response.json()) as Partial<
      CanvasAgentResponse & { assistantMessage?: string }
    >;

    return {
      actions: Array.isArray(json.actions) ? json.actions : [],
      executedTools: Array.isArray(json.executedTools) ? json.executedTools : [],
      message: json.assistantMessage ?? json.message ?? '',
      pinContext: Array.isArray(json.pinContext) ? json.pinContext : [],
      playbackSteps: Array.isArray(json.playbackSteps) ? json.playbackSteps : [],
      projectOverviewPatch: json.projectOverviewPatch,
      threadSummary: json.threadSummary,
    } satisfies CanvasAgentResponse;
  }

  if (!env.canvasAiEndpoint) {
    throw new Error(getCanvasAssistantRuntime().statusMessage);
  }

  const response = await fetch(env.canvasAiEndpoint, {
    body: JSON.stringify({
      messages,
      nodes,
      prompt,
      selectedNodeId,
    }),
    headers: {
      'Content-Type': 'application/json',
      ...(env.canvasAiToken ? { Authorization: `Bearer ${env.canvasAiToken}` } : {}),
    },
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error(
      await parseResponseError(response, `Canvas AI request failed with status ${response.status}.`),
    );
  }

  const json = (await response.json()) as Partial<CanvasAgentResponse>;

  if (!json.message || !Array.isArray(json.actions)) {
    throw new Error('Canvas AI response is missing the expected message/actions shape.');
  }

  return json as CanvasAgentResponse;
};
