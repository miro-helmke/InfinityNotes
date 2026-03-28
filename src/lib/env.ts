const trimEnv = (value: string | undefined) => value?.trim() ?? '';

export const env = {
  canvasAiEndpoint: trimEnv(import.meta.env.VITE_CANVAS_AI_ENDPOINT),
  canvasOrchestratorUrl: trimEnv(import.meta.env.VITE_CANVAS_ORCHESTRATOR_URL),
  canvasAiToken: trimEnv(import.meta.env.VITE_CANVAS_AI_TOKEN),
};
