import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
const FILES = ['index.html', 'style.css', 'app.mjs', 'solar.mjs'];
const TZ_PKG = '@photostructure/tz-lookup@11.7.0';

rmSync(DIST, {recursive: true, force: true});
mkdirSync(DIST, {recursive: true});
for (const f of FILES) copyFileSync(join(SRC, f), join(DIST, f));

let tmp;
try {
  tmp = mkdtempSync(join(tmpdir(), 'tz-lookup-'));
  execFileSync('npm', ['pack', TZ_PKG, '--silent', '--pack-destination', tmp], {stdio: ['ignore', 'ignore', 'inherit']});
  const tgz = readdirSync(tmp).find(f => f.endsWith('.tgz'));
  if (!tgz) throw new Error('npm pack produced no tarball');
  execFileSync('tar', ['-xzf', join(tmp, tgz), '-C', tmp]);
  copyFileSync(join(tmp, 'package', 'tz.js'), join(DIST, 'tz.js'));
  copyFileSync(join(tmp, 'package', 'LICENSE'), join(DIST, 'tz-LICENSE.txt'));
} catch (err) {
  console.error(`Vendoring ${TZ_PKG} failed; this step needs network access to the npm registry.`);
  throw err;
} finally {
  if (tmp) rmSync(tmp, {recursive: true, force: true});
}

const ctx = vm.createContext({});
vm.runInContext(readFileSync(join(DIST, 'tz.js'), 'utf8'), ctx);
if (typeof ctx.tzlookup !== 'function' || ctx.tzlookup(31.2304, 121.4737) !== 'Asia/Shanghai') {
  throw new Error('vendored tz.js failed its sanity check');
}

console.log(`dist/ rebuilt: ${FILES.join(', ')}, tz.js, tz-LICENSE.txt`);
