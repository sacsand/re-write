import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: '.',
  // Not ".output": Finder hides dot-directories, which makes the build impossible to
  // pick in Chrome's "Load unpacked" dialog.
  outDir: 'output',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'AI Compose Assistant',
    description:
      'Write, dictate and rephrase with AI directly inside any input field on the web.',
    permissions: ['storage', 'activeTab', 'scripting'],
    host_permissions: [
      'https://api.openai.com/*',
      'https://generativelanguage.googleapis.com/*',
      'https://api.anthropic.com/*',
      'https://api.deepseek.com/*',
    ],
    // The mic host page is injected into web pages as an iframe, so the page and
    // its assets have to be reachable from any origin.
    web_accessible_resources: [
      {
        resources: ['mic.html'],
        matches: ['<all_urls>'],
      },
    ],
    commands: {
      'open-compose': {
        suggested_key: {
          default: 'Ctrl+Shift+K',
          mac: 'Command+Shift+K',
        },
        description: 'Open AI Compose on the focused field',
      },
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
