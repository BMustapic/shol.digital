// Writes dist/sw.js with the list of files to keep on the phone. Runs after `expo export`.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .filter((file) => file !== 'sw.js' && file !== 'metadata.json')
  .sort();

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(dist, file)));
const version = hash.digest('hex').slice(0, 12);
const urls = files.map((file) => (file === 'index.html' ? '/' : encodeURI(`/${file}`)));

const worker = readFileSync(new URL('service-worker.js', import.meta.url), 'utf8')
  .replace(/^\/\* global .*\n/, '')
  .replace('__VERSION__', () => JSON.stringify(version))
  .replace('__FILES__', () => JSON.stringify(urls, null, 2));
new Script(worker); // Stops the build on a syntax error; without this file nothing works offline.
writeFileSync(join(dist, 'sw.js'), worker);
console.log(`Service worker ${version}: ${urls.length} files`);
