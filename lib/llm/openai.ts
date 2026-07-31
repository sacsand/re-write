import { createOpenAiCompatibleAdapter } from './openai-compatible';

export const openaiAdapter = createOpenAiCompatibleAdapter({
  provider: 'openai',
  url: 'https://api.openai.com/v1/chat/completions',
});
