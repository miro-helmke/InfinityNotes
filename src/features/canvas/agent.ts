import { getLocalAppConfig } from '@/lib/local-db';
import { ensureLocalOrchestratorRunning } from '@/lib/orchestrator';
import type { AppConfig } from '@/types/domain';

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

const defaultRuntimeConfig: AppConfig = {
  env_path: '',
  gemini_api_key: '',
  gemini_model: 'gemini-2.5-flash-lite',
  gemini_min_request_interval_ms: 12000,
  is_complete: false,
  onboarding_seen: false,
  orchestrator_url: 'http://localhost:8787',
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

export const getCanvasAssistantRuntime = (
  config: AppConfig | null | undefined = defaultRuntimeConfig,
): CanvasAssistantRuntime => {
  if (config?.orchestrator_url?.trim() && config.is_complete) {
    return {
      isConfigured: true,
      label: 'Gemini Orchestrator',
      mode: 'orchestrator',
      statusMessage:
        'Connected through your local Gemini orchestrator. Prompts stay project-aware and use function calling.',
    };
  }

  return {
    isConfigured: false,
    label: 'AI Setup Required',
    mode: 'missing',
    statusMessage:
      'Add your Gemini API key and local orchestrator URL to finish setup.',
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
  const config = await getLocalAppConfig().catch(() => defaultRuntimeConfig);
  const orchestratorUrl = config.orchestrator_url?.trim();

  if (orchestratorUrl && config.is_complete) {
    const isRunning = await ensureLocalOrchestratorRunning(orchestratorUrl);
    if (!isRunning) {
      throw new Error(
        'The local AI service could not be reached. Start the orchestrator from onboarding or Settings and try again.',
      );
    }

    const safeSelectedNodeIds = isUuid(selectedNodeId) ? [selectedNodeId] : [];
    const safePinnedContextIds = pinnedContextIds.filter(isUuid);

    let response: Response;
    try {
      response = await fetch(`${orchestratorUrl.replace(/\/$/, '')}/v1/chat/respond`, {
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
    } catch (error) {
      const started = await ensureLocalOrchestratorRunning(orchestratorUrl);
      if (!started) {
        throw new Error(
          'The local AI service is not running yet. Start it from onboarding or Settings and try again.',
        );
      }

      response = await fetch(`${orchestratorUrl.replace(/\/$/, '')}/v1/chat/respond`, {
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
      }).catch(() => {
        throw new Error(
          error instanceof Error
            ? error.message
            : 'The local AI service could not be reached.',
        );
      });
    }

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

  void messages;
  throw new Error(getCanvasAssistantRuntime(config).statusMessage);
};
