import { startLocalOrchestrator } from '@/lib/local-db';

const sleep = (ms: number) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

export const checkLocalOrchestratorHealth = async (orchestratorUrl: string) => {
  const normalizedUrl = orchestratorUrl.trim().replace(/\/$/, '');
  if (!normalizedUrl) {
    return false;
  }

  try {
    const response = await fetch(`${normalizedUrl}/health`, {
      method: 'GET',
    });
    return response.ok;
  } catch {
    return false;
  }
};

export const waitForLocalOrchestrator = async (
  orchestratorUrl: string,
  {
    attempts = 18,
    delayMs = 350,
  }: {
    attempts?: number;
    delayMs?: number;
  } = {},
) => {
  for (let index = 0; index < attempts; index += 1) {
    if (await checkLocalOrchestratorHealth(orchestratorUrl)) {
      return true;
    }

    await sleep(delayMs);
  }

  return false;
};

export const ensureLocalOrchestratorRunning = async (orchestratorUrl: string) => {
  if (await checkLocalOrchestratorHealth(orchestratorUrl)) {
    return true;
  }

  await startLocalOrchestrator(orchestratorUrl);
  return waitForLocalOrchestrator(orchestratorUrl);
};
