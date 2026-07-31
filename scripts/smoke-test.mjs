/**
 * End-to-end smoke test.
 *
 * Loads the built extension into a real Chrome, opens the field playground, and drives
 * the actual UI over the DevTools protocol: the bubble appears on a text field and not on
 * a password field, the compose window opens, and inserting a history entry writes into
 * a textarea, a React-style controlled input and a rich contenteditable.
 *
 * Run with: pnpm smoke
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(import.meta.dirname, '..');
const EXTENSION = join(ROOT, 'output', 'chrome-mv3');
const PLAYGROUND = join(ROOT, 'playground');
const PROFILE = join(ROOT, 'output', '.smoke-profile');
const PORT = 8787;
const DEBUG_PORT = 9333;
const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

let failures = 0;
function check(name, passed, detail = '') {
  const mark = passed ? '\u001b[32mPASS\u001b[0m' : '\u001b[31mFAIL\u001b[0m';
  console.log(`  ${mark}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!passed) failures += 1;
}

function servePlayground() {
  const server = createServer(async (req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    try {
      const body = await readFile(join(PLAYGROUND, path));
      res.writeHead(200, { 'Content-Type': MIME[extname(path)] ?? 'text/plain' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((done) => server.listen(PORT, () => done(server)));
}

/** Minimal CDP client over the built-in WebSocket. */
class Cdp {
  #socket;
  #next = 1;
  #pending = new Map();

  #handlers = new Map();

  static async attach(webSocketDebuggerUrl) {
    const client = new Cdp();
    client.#socket = new WebSocket(webSocketDebuggerUrl);
    client.#socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.method) {
        client.#handlers.get(message.method)?.(message.params);
        return;
      }
      const entry = client.#pending.get(message.id);
      if (!entry) return;
      client.#pending.delete(message.id);
      message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result);
    });
    await new Promise((done, fail) => {
      client.#socket.addEventListener('open', done, { once: true });
      client.#socket.addEventListener('error', fail, { once: true });
    });
    return client;
  }

  on(method, handler) {
    this.#handlers.set(method, handler);
  }

  send(method, params = {}) {
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? 'evaluation failed');
    }
    return result.value;
  }

  async waitFor(expression, { timeout = 6000, label = expression } = {}) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await this.evaluate(expression)) return true;
      await sleep(120);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }

  close() {
    this.#socket.close();
  }
}

async function cdpJson(path) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/${path}`);
      return await response.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(250);
  }
  throw new Error('Chrome never exposed a DevTools endpoint');
}

async function findTarget(match, { timeout = 15000, label } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const target = (await cdpJson('list')).find(match);
    if (target) return target;
    await sleep(250);
  }
  throw new Error(`Timed out waiting for target: ${label}`);
}

/** Helpers injected into the page so assertions stay readable. */
const PAGE_HELPERS = `
  window.__ac = {
    host: () => document.querySelector('ai-compose-ui'),
    shadow: () => document.querySelector('ai-compose-ui')?.shadowRoot ?? null,
    find: (selector) => document.querySelector('ai-compose-ui')?.shadowRoot?.querySelector(selector) ?? null,
    byText: (text) => [...(document.querySelector('ai-compose-ui')?.shadowRoot?.querySelectorAll('button') ?? [])]
      .find((el) => el.textContent.trim() === text) ?? null,
    click: (el) => {
      el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, composed: true }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      return true;
    },
  };
  true;
`;

const SEEDED_TEXT = 'Thanks for the intro. Thursday afternoon works well on my end.';
const MULTILINE_TEXT = 'Hi Sam,\nThursday at 2pm works.\nTalk soon.';

/** Replaces stored history with a single entry, so the panel has a known row. */
function seedHistory(worker, text) {
  return worker.evaluate(`
    chrome.storage.local.set({
      history: [{
        id: 'smoke-' + Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        original: 'rough draft',
        variants: [{ label: 'Direct', text: ${JSON.stringify(text)} }],
        hostname: '127.0.0.1',
        title: 'playground',
      }],
    }).then(() => true)
  `);
}

async function main() {
  if (!existsSync(EXTENSION)) {
    throw new Error('Build the extension first: pnpm build');
  }
  if (!existsSync(CHROME)) {
    throw new Error(`Chrome not found at ${CHROME}. Set CHROME_PATH.`);
  }

  await rm(PROFILE, { recursive: true, force: true });
  const server = await servePlayground();

  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      // Chrome 137+ dropped --load-extension; extensions now load over CDP, which
      // this switch unlocks.
      '--enable-unsafe-extension-debugging',
      `--user-data-dir=${PROFILE}`,
      `--remote-debugging-port=${DEBUG_PORT}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let browser;
  let page;
  let worker;
  try {
    const version = await cdpJson('version');
    browser = await Cdp.attach(version.webSocketDebuggerUrl);

    console.log('\nExtension loading');
    const { id: extensionId } = await browser.send('Extensions.loadUnpacked', {
      path: EXTENSION,
    });
    check('extension loads unpacked', Boolean(extensionId), extensionId);

    const workerTarget = await findTarget(
      (t) => t.type === 'service_worker' && t.url.includes(extensionId),
      { label: 'background service worker' },
    );
    check('background service worker is running', Boolean(workerTarget));

    // Seed history through the extension's own storage so the insert path is real.
    worker = await Cdp.attach(workerTarget.webSocketDebuggerUrl);
    await seedHistory(worker, SEEDED_TEXT);

    const { targetId } = await browser.send('Target.createTarget', {
      url: `http://127.0.0.1:${PORT}/`,
    });
    const pageTarget = await findTarget((t) => t.id === targetId, {
      label: 'playground tab',
    });
    page = await Cdp.attach(pageTarget.webSocketDebuggerUrl);

    await page.waitFor("!!document.querySelector('ai-compose-ui')", {
      label: 'content script to mount its shadow host',
      timeout: 15000,
    });
    check('content script mounts its shadow host', true);

    await page.evaluate(PAGE_HELPERS);

    console.log('\nField detection');
    await page.evaluate("document.getElementById('ta').focus(); true");
    await page.waitFor("!!__ac.find('button[aria-label=\"Write with AI\"]')", {
      label: 'bubble on a textarea',
    });
    check('bubble appears on a focused textarea', true);

    await page.evaluate("document.getElementById('pw').focus(); true");
    await sleep(400);
    check(
      'bubble stays hidden on a password field',
      !(await page.evaluate("!!__ac.find('button[aria-label=\"Write with AI\"]')")),
    );

    await page.evaluate("document.getElementById('ro').focus(); true");
    await sleep(400);
    check(
      'bubble stays hidden on a read-only field',
      !(await page.evaluate("!!__ac.find('button[aria-label=\"Write with AI\"]')")),
    );

    console.log('\nStacking above the page');
    const hostStyle = await page.evaluate(
      "(() => { const s = getComputedStyle(__ac.host()); return { position: s.position, zIndex: s.zIndex }; })()",
    );
    check(
      'shadow host survives the WXT style reset',
      hostStyle.position === 'fixed' && hostStyle.zIndex === '2147483647',
      `position: ${hostStyle.position}, z-index: ${hostStyle.zIndex}`,
    );

    // The chat bar sits at a near-max z-index like a real messaging widget, so a bubble
    // anchored to it is only clickable if our host really is the topmost layer.
    await page.evaluate("document.getElementById('chat').focus(); true");
    await page.waitFor("!!__ac.find('button[aria-label=\"Write with AI\"]')", {
      label: 'bubble on the chat bar',
    });
    // The bubble mounts transparent and fades in once it has been positioned, so settle
    // first: asserting straight away would measure the opening frame of the animation.
    const hit = await page.evaluate(`(async () => {
      const read = () => {
        const b = __ac.find('button[aria-label="Write with AI"]');
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { opacity: getComputedStyle(b).opacity, width: r.width, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      };
      let seen = read();
      for (let i = 0; i < 20 && !(seen && Number(seen.opacity) > 0.9); i++) {
        await new Promise((r) => setTimeout(r, 100));
        seen = read();
      }
      const top = seen && document.elementFromPoint(seen.cx, seen.cy);
      return { ...seen, tag: top ? top.tagName.toLowerCase() : null };
    })()`);
    check(
      'bubble is visible, not transparent or collapsed',
      Number(hit.opacity) > 0.9 && hit.width > 0,
      `opacity: ${hit.opacity}, width: ${hit.width}`,
    );
    check(
      'bubble is clickable above a high z-index overlay',
      hit.tag === 'ai-compose-ui',
      `topmost element at the bubble: ${hit.tag}`,
    );

    console.log('\nInserting into fields');
    for (const [label, id, read] of [
      ['plain textarea', 'ta', "document.getElementById('ta').value"],
      ['React-style controlled input', 'controlled', "document.getElementById('controlled').value"],
      ['rich contenteditable', 'chat', "document.getElementById('chat').innerText"],
    ]) {
      await insertFromHistory(page, id);
      const value = await page.evaluate(read);
      check(`${label} receives the text`, value.trim() === SEEDED_TEXT, value.trim().slice(0, 40));
    }

    const mirror = await page.evaluate("document.getElementById('mirror').textContent");
    check(
      'controlled input fired a real input event',
      mirror.trim() === SEEDED_TEXT,
      mirror.trim().slice(0, 40),
    );

    const sent = await page.evaluate("document.querySelectorAll('#sent li').length");
    check('Enter-to-send composer was not submitted', sent === 0, `${sent} messages sent`);

    console.log('\nMulti-line text');
    await seedHistory(worker, MULTILINE_TEXT);
    await page.evaluate("document.getElementById('chat').innerHTML = ''; true");
    await insertFromHistory(page, 'chat');
    const chat = await page.evaluate("document.getElementById('chat').innerText");
    check(
      'line breaks survive in a rich composer',
      chat.trim().split('\n').filter(Boolean).length === 3,
      JSON.stringify(chat.trim().slice(0, 50)),
    );
    check(
      'line breaks did not trigger a send',
      (await page.evaluate("document.querySelectorAll('#sent li').length")) === 0,
    );

    await seedHistory(worker, MULTILINE_TEXT);
    await insertFromHistory(page, 'subject');
    const subject = await page.evaluate("document.getElementById('subject').value");
    check(
      'single-line input flattens the line breaks',
      !subject.includes('\n') && subject.startsWith('Hi Sam'),
      JSON.stringify(subject.slice(0, 50)),
    );

    await checkExtensionPages(browser, extensionId);
    await checkGeneration(browser, worker, extensionId);
  } finally {
    page?.close();
    worker?.close();
    browser?.close();
    chrome.kill();
    server.close();
    // Chrome keeps writing to the profile for a moment after SIGTERM.
    await sleep(500);
    await rm(PROFILE, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }

  console.log(
    failures ? `\n\u001b[31m${failures} check(s) failed\u001b[0m\n` : '\n\u001b[32mAll checks passed\u001b[0m\n',
  );
  process.exit(failures ? 1 : 0);
}

/** Confirms the React surfaces mount rather than blowing up on load. */
async function checkExtensionPages(browser, extensionId) {
  console.log('\nExtension pages');
  for (const [label, file] of [
    ['options page', 'options.html'],
    ['popup', 'popup.html'],
  ]) {
    let client;
    try {
      const { targetId } = await browser.send('Target.createTarget', {
        url: `chrome-extension://${extensionId}/${file}`,
      });
      const target = await findTarget((t) => t.id === targetId, { label });
      client = await Cdp.attach(target.webSocketDebuggerUrl);
      await client.waitFor("document.getElementById('root')?.children.length > 0", {
        label: `${label} to render`,
      });
      check(`${label} renders`, true);
    } catch (error) {
      check(`${label} renders`, false, error.message);
    } finally {
      client?.close();
    }
  }
}

/**
 * Exercises the background generation pipeline with the provider call intercepted, so
 * the request shape, JSON parsing and history recording are all covered without a key.
 */
async function checkGeneration(browser, worker, extensionId) {
  console.log('\nGeneration pipeline');

  const { targetId } = await browser.send('Target.createTarget', {
    url: `chrome-extension://${extensionId}/options.html`,
  });
  const optionsTarget = await findTarget((t) => t.id === targetId, {
    label: 'options page',
  });
  const options = await Cdp.attach(optionsTarget.webSocketDebuggerUrl);

  const generate = () =>
    options.evaluate(`
      chrome.runtime.sendMessage({
        type: 'generate',
        payload: {
          text: 'thanks for intro thursday pm works',
          toneId: 'professional',
          pageTitle: 'Messaging',
          url: 'https://www.linkedin.com/messaging/',
        },
      })
    `);

  await worker.evaluate(
    "chrome.storage.local.set({ settings: { provider: 'openai', providers: { openai: { apiKey: '', model: 'gpt-4o-mini' } } } }).then(() => true)",
  );
  const missingKey = await generate();
  check(
    'missing API key returns a readable error',
    missingKey?.ok === false && /API key/i.test(missingKey.error),
    missingKey?.error?.split('\n')[0],
  );

  await worker.evaluate(
    "chrome.storage.local.set({ settings: { provider: 'openai', providers: { openai: { apiKey: 'sk-test', model: 'gpt-4o-mini' } } }, history: [] }).then(() => true)",
  );

  let captured = null;
  worker.on('Fetch.requestPaused', async ({ requestId, request }) => {
    captured = request;
    const body = JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              variants: [
                { label: 'Direct', text: 'Thanks for the intro. Thursday afternoon works.' },
                { label: 'Warm', text: 'Really appreciate the intro. Thursday afternoon suits me.' },
                // Duplicate of the first, which the parser should drop.
                { label: 'Copy', text: 'Thanks for the intro. Thursday afternoon works.' },
              ],
            }),
          },
        },
      ],
    });
    await worker.send('Fetch.fulfillRequest', {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(body).toString('base64'),
    });
  });
  await worker.send('Fetch.enable', {
    patterns: [
      { urlPattern: 'https://api.openai.com/*' },
      { urlPattern: 'https://api.deepseek.com/*' },
    ],
  });

  const result = await generate();
  check('generate returns variants', result?.ok === true, result?.error?.split('\n')[0]);

  if (result?.ok) {
    check(
      'duplicate variants are removed',
      result.data.variants.length === 2,
      `${result.data.variants.length} variants`,
    );
    check('generation is recorded in history', Boolean(result.data.historyId));
  }

  check(
    'request carries the API key and model',
    captured?.headers?.Authorization === 'Bearer sk-test' &&
      captured?.postData?.includes('gpt-4o-mini'),
  );
  check(
    'prompt includes page context and the draft',
    captured?.postData?.includes('linkedin.com') &&
      captured?.postData?.includes('thanks for intro thursday pm works'),
  );

  const stored = await worker.evaluate(
    "chrome.storage.local.get('history').then((r) => r.history?.length ?? 0)",
  );
  check('history entry was written', stored === 1, `${stored} entries`);

  // DeepSeek speaks the same dialect but needs its own endpoint and thinking disabled.
  await worker.evaluate(
    "chrome.storage.local.set({ settings: { provider: 'deepseek', providers: { deepseek: { apiKey: 'sk-ds', model: 'deepseek-v4-flash' } } } }).then(() => true)",
  );
  captured = null;
  const deepseek = await generate();
  check(
    'deepseek generate returns variants',
    deepseek?.ok === true,
    deepseek?.error?.split('\n')[0],
  );
  check(
    'deepseek request goes to its own endpoint',
    captured?.url === 'https://api.deepseek.com/chat/completions' &&
      captured?.headers?.Authorization === 'Bearer sk-ds',
    captured?.url,
  );
  check(
    'deepseek request selects v4-flash with thinking disabled',
    captured?.postData?.includes('"deepseek-v4-flash"') &&
      captured?.postData?.includes('"thinking":{"type":"disabled"}'),
  );

  await worker.send('Fetch.disable');
  options.close();
}

/** Focus a field, open the compose window, and insert the seeded history entry. */
async function insertFromHistory(page, fieldId) {
  await page.evaluate(`document.getElementById('${fieldId}').focus(); true`);
  await page.waitFor("!!__ac.find('button[aria-label=\"Write with AI\"]')", {
    label: `bubble on #${fieldId}`,
  });
  await page.evaluate("__ac.click(__ac.find('button[aria-label=\"Write with AI\"]'))");

  await page.waitFor("!!__ac.find('[role=\"dialog\"]')", { label: 'compose window' });
  await page.evaluate("__ac.click(__ac.find('button[aria-label=\"History\"]'))");

  await page.waitFor("!!__ac.byText('Insert')", { label: 'history entry' });
  await page.evaluate("__ac.click(__ac.byText('Insert'))");
  await page.waitFor("!__ac.find('[role=\"dialog\"]')", {
    label: 'compose window to close after inserting',
  });
}

main().catch((error) => {
  console.error(`\n\u001b[31m${error.message}\u001b[0m\n`);
  process.exit(1);
});
