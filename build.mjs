import {copyFileSync, mkdirSync, readFileSync, rmSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = join(ROOT, 'dist');
const FILES = ['index.html', 'style.css', 'app.mjs', 'solar.mjs', 'tz.js', 'tz-LICENSE.txt'];
const EXPORTS = ['sun', 'tzOffset', 'plan', 'solarClock', 'latitudeModel', 'dateAt'];

rmSync(DIST, {recursive: true, force: true});
mkdirSync(DIST);
for (const f of FILES) copyFileSync(join(ROOT, f), join(DIST, f));

const ctx = vm.createContext({});
vm.runInContext(readFileSync(join(DIST, 'tz.js'), 'utf8'), ctx);
if (typeof ctx.tzlookup !== 'function' || ctx.tzlookup(31.2304, 121.4737) !== 'Asia/Shanghai') {
  throw new Error('tz.js failed its sanity check');
}

const solar = await import(pathToFileURL(join(DIST, 'solar.mjs')));
for (const name of EXPORTS) {
  if (typeof solar[name] !== 'function') throw new Error(`solar.mjs is missing export: ${name}`);
}

console.log(`dist/ rebuilt: ${FILES.join(', ')}`);
