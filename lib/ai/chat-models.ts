import { PROVIDERS, resolveLLMConfig, type LLMConfig } from './config';

export interface ChatModel {
  id: string;
  provider: string;
  model: string;
  local: boolean;
}

const key = (cfg: LLMConfig) => `${cfg.provider}:${cfg.model}`;

// Only the default provider and explicitly enabled alternatives are selectable.
// A key configured for another app feature does not grant chat access.
async function configs() {
  const choices = new Map<string, LLMConfig>();
  let primary: LLMConfig | undefined;
  try {
    primary = resolveLLMConfig('chat');
    choices.set(key(primary), primary);
  } catch {
    // A configured alternative can still work without the default provider.
  }

  if (primary?.provider === 'ollama') {
    try {
      const response = await fetch(`${primary.baseUrl}/models`, {
        cache: 'no-store', signal: AbortSignal.timeout(1200),
      });
      if (response.ok) {
        const { data } = await response.json();
        for (const item of data ?? []) {
          if (typeof item?.id !== 'string' || !item.id || item.id.length > 200) continue;
          const config = { ...primary, model: item.id };
          choices.set(key(config), config);
        }
      }
    } catch {
      // Keep the configured model visible when Ollama is starting up.
    }
  }

  for (const raw of process.env.AI_CHAT_MODELS?.split(',') ?? []) {
    const [provider, ...parts] = raw.trim().split(':');
    const model = parts.join(':').trim();
    if (!model || !Object.hasOwn(PROVIDERS, provider)) continue;
    if (provider === primary?.provider) {
      const config = { ...primary, model };
      choices.set(key(config), config);
      continue;
    }
    const preset = PROVIDERS[provider];
    // Never reuse another provider's credentials or custom endpoint.
    if (!preset.apiKeyEnv || !process.env[preset.apiKeyEnv]?.trim()) continue;
    const config = resolveLLMConfig('chat', {
      ...process.env, AI_CHAT_PROVIDER: provider, AI_CHAT_MODEL: model, AI_CHAT_BASE_URL: undefined,
    });
    choices.set(key(config), config);
  }
  return choices;
}

export async function chatModels(): Promise<ChatModel[]> {
  return Array.from(await configs(), ([id, { provider, model, local }]) => ({ id, provider, model, local }));
}

export async function selectedChatConfig(id: unknown, task: 'chat' | 'summarize') {
  if (id === undefined) return resolveLLMConfig(task);
  if (typeof id !== 'string' || !id) return null;
  try {
    const primary = resolveLLMConfig('chat');
    if (id === key(primary)) return primary;
  } catch {
    // Check explicitly enabled alternatives.
  }
  return (await configs()).get(id) ?? null;
}
