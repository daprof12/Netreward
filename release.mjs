/**
 * The one way to release something from this computer. The money tests run first, unless they already passed for exactly this code.
 * When a test fails, nothing is released.
 *
 *   npm run release -- web                        build and upload the web app
 *   npm run release -- landing                    build and upload the landing page
 *   npm run release -- functions NAME NAME        put these server functions online (never all of them). Add --yes only after the owner agreed
 *   npm run release -- sql security-fixes/X.sql   run a database script on live
 *   npm run release -- android                    start an Android test build at Expo
 *   npm run release -- desktop | extension        make the installers or the store files
 *   npm run release -- check                      only the checks
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { whyNot } from './tests/money/gate.mjs';

const ROOT = import.meta.dirname, [what, ...rest] = process.argv.slice(2), names = rest.filter((a) => a !== '--yes'), yes = rest.includes('--yes') ? ' --yes' : '';
// Becomes https://app.netreward.online when the domain works.
const APP = process.env.RELEASE_APP ?? 'https://netreward.greatdaprof.workers.dev';
const project = /project_id = "(\w+)"/.exec(readFileSync(join(ROOT, 'supabase/config.toml'), 'utf8'))[1];
const stop = (m) => { console.error(`\nRELEASE STOPPED. ${m}\n`); process.exit(1); };
function run(title, command, { cwd = ROOT, env = {} } = {}) {
  console.log(`\n== ${title}`);
  if (spawnSync(command, { shell: true, stdio: 'inherit', cwd: join(ROOT, cwd === ROOT ? '' : cwd), env: { ...process.env, ...env } }).status !== 0) stop(`This step did not work: ${title}`);
}
const vite = 'node node_modules/vite/bin/vite.js build', wrangler = (name) => `node node_modules/wrangler/bin/wrangler.js deploy --config upload/${name}.json`;
const RELEASES = {
  web: () => { run('Build the web app', vite, { env: { VITE_SUPABASE_ANON_KEY: '' } }); run('Prepare the upload', `node prepare-upload.mjs ${APP}`); run('Upload the web app', wrangler('app')); },
  landing: () => { run('Build the landing page', `${vite} --outDir upload/site --emptyOutDir`, { cwd: 'apps/landing' }); run('Prepare the upload', `node prepare-upload.mjs ${APP}`); run('Upload the landing page', wrangler('landing')); },
  functions: () => run(`Put online: ${names.join(', ')}`, `npx --yes supabase@3.8.0 functions deploy ${names.join(' ')} --remote=${project}${yes}`),
  sql: () => run(`Run on live: ${names[0]}`, `npx --yes supabase@3.8.0 db query --remote=${project} --file "${names[0]}" --yes`),
  android: () => run('Start the Android test build', 'npx --yes eas-cli@latest build --platform android --profile preview --non-interactive --no-wait', { cwd: 'apps/mobile' }),
  desktop: () => run('Make the Windows installer', 'npm run build:win', { cwd: 'apps/desktop' }),
  extension: () => run('Make the store files', 'npm run build && node pack.mjs', { cwd: 'apps/extension-chrome' }),
  check: () => {},
};
if (!Object.hasOwn(RELEASES, what ?? '')) stop(`Choose one of: ${Object.keys(RELEASES).join(', ')}.`);
if (what === 'functions') { const all = readdirSync(join(ROOT, 'supabase/functions')).filter((f) => !f.startsWith('_')), odd = names.filter((n) => !all.includes(n)); if (!names.length || odd.length) stop(odd.length ? `Unknown function: ${odd.join(', ')}` : 'Name the functions. Some stay offline on purpose.'); }
if (what === 'sql' && (names.length !== 1 || !/^[\w./\\-]+\.sql$/.test(names[0]) || !existsSync(join(ROOT, names[0])))) stop('Name one .sql file of this project.');

run('Shared files', 'node check-shared.mjs');
const sql = what === 'sql' ? resolve(ROOT, names[0]) : undefined, no = whyNot(sql);
if (no) { console.log(`\n${no}`); run('Money tests: earning, claiming, paying, withdrawing', `node tests/money/run.mjs${sql ? ` --sql ${names[0]}` : ''}`); const still = whyNot(sql); if (still) stop(still); }
console.log('\nThe money tests passed for this code.');
RELEASES[what]();
console.log('\nDone.');
if (what === 'sql') console.log('Now run: npm run test:money:refresh');
