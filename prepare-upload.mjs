// Run after "npm run build". Makes upload/app and upload/landing with their Cloudflare settings (upload/app.json, upload/landing.json).
//   node prepare-upload.mjs                          links between the two sites use https://app.netreward.online
//   node prepare-upload.mjs https://other.address    links use that address instead (for testing before the domain works)
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { requirePass } from './tests/money/gate.mjs';

requirePass(); // no upload without the money tests
const here = import.meta.dirname;
const APP = 'https://app.netreward.online';
const app = process.argv[2] ?? APP;
// The website with the landing page, waitlist and blog.
const SITE = app === APP ? 'https://netreward.online' : 'https://nrt-landing.greatdaprof.workers.dev';
if (!/^https:\/\/[a-z0-9.-]+$/.test(app)) throw new Error('Give an address like https://netreward.example.workers.dev, without a slash at the end.');
// The Cloudflare account that has the two projects. Uploads with another account signed in are refused.
const ACCOUNT = 'd5dec85d1a6d046c617fa094bcf0a5d2';
const LEAVE_OUT = ['wrangler.json', 'test-gaming.html', '.assetsignore', '.htaccess'];
// Browsers check every file for a new version. A missing file answers with the start page, so a browser told to keep files could keep that page in place of code.
const HEADERS = `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=31536000

/assets/*
  Cache-Control: public, max-age=0, must-revalidate
`;

for (const [from, name, worker] of [['dist', 'app', 'netreward'], ['apps/landing/upload/site', 'landing', 'nrt-landing']]) {
  const out = join(here, 'upload', name);
  if (!existsSync(join(here, from, 'index.html'))) throw new Error(`${from} has no index.html. Build it first.`);
  rmSync(out, { recursive: true, force: true });
  cpSync(join(here, from), out, { recursive: true });
  for (const f of LEAVE_OUT) rmSync(join(out, f), { force: true });
  writeFileSync(join(out, '_headers'), HEADERS);
  // Unknown addresses open the start page through "not_found_handling" below, so the rule for that goes.
  const rules = join(out, '_redirects');
  if (existsSync(rules)) writeFileSync(rules, readFileSync(rules, 'utf8').replace(/^\/\* \/index\.html 200\r?\n?/m, ''));

  if (name === 'app') writeFileSync(rules, (existsSync(rules) ? readFileSync(rules, 'utf8').trimEnd() + '\n' : '') + ['/waitlist', '/blog', '/blog/*'].map((p) => `${p} ${SITE}${p.replace('*', ':splat')} 302\n`).join(''));

  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  let live = false;
  for (const f of files) {
    if (!/\.(js|html|json|css)$/.test(f.name) && f.name !== '_redirects') continue;
    const file = join(f.parentPath, f.name);
    let text = readFileSync(file, 'utf8');
    if (name === 'landing' && app !== APP && text.includes(APP)) writeFileSync(file, (text = text.replaceAll(APP, app)));
    const bad = /sb_secret_\w{8}|eyJhbGciOi\w|127\.0\.0\.1:543|[A-Z]:\\\\+Users/.exec(text);
    if (bad) throw new Error(`${name}/${f.name} contains something that must not go online (${bad[0].slice(0, 12)}…)`);
    live ||= text.includes('pmpeyfkbqipfnhokfksl');
  }
  if (!live) throw new Error(`${name} is not built for the live database.`);
  writeFileSync(join(here, 'upload', `${name}.json`), JSON.stringify({
    name: worker, account_id: ACCOUNT, compatibility_date: '2026-05-06', workers_dev: true,
    build: { command: 'node tests/money/gate.mjs', cwd: here }, // also stops an upload that is started by hand
    observability: { enabled: true },
    assets: { directory: `./${name}`, not_found_handling: 'single-page-application' },
  }, null, 2));
  console.log(`upload/${name}: ${files.length} files for the Cloudflare project "${worker}"`);
}
console.log(`Links to the app: ${app}`);
