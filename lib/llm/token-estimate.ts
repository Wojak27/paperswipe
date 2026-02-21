// Rough token estimation for Gemini models.
// English text averages ~3.5 characters per token (conservative estimate).

const CHARS_PER_TOKEN = 3.5;
const MESSAGE_OVERHEAD = 4; // tokens overhead per message for role/formatting

export const MAX_CONTEXT_TOKENS = 128_000;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function estimateMessagesTokens(
  messages: Array<{ content: string }>
): number {
  let total = 0;
  for (const msg of messages) {
    total += estimateTokens(msg.content) + MESSAGE_OVERHEAD;
  }
  return total;
}

export function contextUsagePercent(
  messages: Array<{ content: string }>
): number {
  return Math.min(
    100,
    (estimateMessagesTokens(messages) / MAX_CONTEXT_TOKENS) * 100
  );
}
