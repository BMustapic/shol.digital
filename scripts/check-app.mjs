// Opens an installed app in Chrome, pairs it like a new phone and waits for a note to appear.
//   node scripts/check-app.mjs https://expenses.local 12345678 "Note to find"
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 9222;
const TIMEOUT_MS = 30_000;
const [url, code, note] = process.argv.slice(2);

const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless',
  '--no-sandbox',
  '--ignore-certificate-errors',
  '--host-resolver-rules=MAP *.local 127.0.0.1',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'check-app-'))}`,
  url,
]);

async function until(what, attempt) {
  const end = Date.now() + TIMEOUT_MS;
  while (Date.now() < end) {
    const result = await attempt().catch(() => null);
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out: ${what}`);
}

let send;
const run = async (expression) => {
  const { result } = await send('Runtime.evaluate', { expression });
  return result.value;
};
const see = (text) =>
  until(`"${text}" on the screen`, () =>
    run(`document.body.innerText.includes(${JSON.stringify(text)})`)
  );
const type = async (label, text) => {
  await run(`document.querySelector('[aria-label="${label}"]').focus()`);
  await send('Input.insertText', { text });
};

try {
  const page = await until('Chrome to start', async () => {
    const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    return pages.find((p) => p.type === 'page');
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve));
  const replies = new Map();
  let id = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') console.error(message.params.exceptionDetails);
    replies.get(message.id)?.(message.result);
  });
  send = (method, params) =>
    new Promise((resolve) => {
      replies.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send('Runtime.enable');

  await see('Connect this phone');
  await type('Your name', 'Browser');
  await type('Household code', code);
  await run(`[...document.querySelectorAll('[role="button"], button')]
    .find((b) => b.innerText === 'Connect').click()`);
  await see('Spent in');
  await see(note);
  console.log(`Paired, and "${note}" is on the screen`);
} catch (error) {
  console.error(error.message);
  if (send) console.error(`The screen says:\n${await run('document.body.innerText')}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
}
