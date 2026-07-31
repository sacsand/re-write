import { createOpenAiCompatibleAdapter } from './openai-compatible';

export const deepseekAdapter = createOpenAiCompatibleAdapter({
  provider: 'deepseek',
  url: 'https://api.deepseek.com/chat/completions',
  // V4 reasons by default, which costs seconds and tokens we do not need for a
  // rewrite. JSON mode also truncates easily, so leave generous room.
  extraBody: { thinking: { type: 'disabled' } },
  maxTokens: 4096,
});
