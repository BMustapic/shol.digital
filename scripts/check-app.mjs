// Opens an installed app in Chrome and pairs it like a new phone. Then runs a command that stops the
// server, opens the app again and expects the same entry. Set CHROME if Chrome has another name,
// and LAPTOP_IP if the server isn't on this computer.
//   node scripts/check-app.mjs https://expenses.local 12345678 "Note to find" "systemctl stop caddy"
import { execSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 9222;
const STEP_MS = 30_000;
const TOTAL_MS = 120_000;
const [url, code, note, stopServer] = process.argv.slice(2);

const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless',
  '--no-sandbox',
  '--accept-lang=en-GB', // The texts below are the English ones.
  '--ignore-certificate-errors',
  `--host-resolver-rules=MAP *.local ${process.env.LAPTOP_IP ?? '127.0.0.1'}`,
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'check-app-'))}`,
  url,
]);

// A page that is stuck in a loop never answers, so the limit can't depend on it.
setTimeout(() => {
  console.error('Gave up: the page stopped answering');
  chrome.kill();
  process.exit(1);
}, TOTAL_MS).unref();

async function until(what, attempt) {
  const end = Date.now() + STEP_MS;
  while (Date.now() < end) {
    const result = await attempt().catch(() => null);
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out: ${what}`);
}

const pageErrors = [];

/** Returns a function that sends a command to the page and waits for its answer. */
async function connect() {
  const page = await until('Chrome to start', async () => {
    const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    return pages.find((p) => p.type === 'page');
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve));
  const replies = new Map();
  let id = 0;
  socket.addEventListener('message', ({ data }) => {
    const { id: replyTo, result, method, params } = JSON.parse(data);
    if (method === 'Runtime.exceptionThrown') {
      const { text, exception } = params.exceptionDetails;
      pageErrors.push(exception?.description ?? text);
    }
    replies.get(replyTo)?.(result);
  });
  return (method, params) =>
    new Promise((resolve) => {
      replies.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
}

async function check(send) {
  const evaluate = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true });
    return result.value;
  };
  const waitForText = (text) =>
    until(`"${text}" on the screen`, () =>
      evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`)
    );
  const type = async (label, text) => {
    await evaluate(`document.querySelector('[aria-label="${label}"]').focus()`);
    await send('Input.insertText', { text });
  };

  try {
    await send('Runtime.enable');
    await waitForText('Connect this phone');
    await type('Your name', 'Browser');
    await type('Household code', code);
    await evaluate(`[...document.querySelectorAll('[role="button"], button')]
      .find((b) => b.innerText === 'Connect').click()`);
    await waitForText('Spent in');
    await waitForText(note);
    console.log(`Paired, and "${note}" is on the screen`);

    await until('the app to be saved for offline use', () =>
      evaluate('navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === "activated")')
    );
    execSync(stopServer, { stdio: 'inherit' });
    await evaluate('window.openedBefore = true');
    await send('Page.reload');
    await until('the app to open again', () => evaluate('!window.openedBefore'));
    await waitForText(note);
    console.log(`Opened without the server, and "${note}" is still there`);
  } catch (error) {
    console.error(`The screen says:\n${await evaluate('document.body.innerText')}`);
    throw error;
  }
  if (pageErrors.length > 0) throw new Error('The page had errors');
}

try {
  await check(await connect());
} catch (error) {
  console.error([...pageErrors, error.message].join('\n'));
  process.exitCode = 1;
} finally {
  chrome.kill();
}
