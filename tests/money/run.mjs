/**
 * Runs the money tests against a fresh local database. Nothing here can reach the live project.
 *
 *   npm run test:money                         start, test, stop
 *   npm run test:money -- --keep               leave the database running afterwards
 *   npm run test:money -- --again              only the tests, on the database that is still running
 *   npm run test:money -- --sql changes.sql    try a database change first (can be repeated)
 *   npm run test:money -- --again --approve    accept the functions that are open now (see 5-access.test.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dropPass, fileHash, fingerprint, savePass } from './gate.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), WORK = path.join(HERE, '.work');
const args = process.argv.slice(2), has = (f) => args.includes(f);
const extra = args.flatMap((a, i) => (a === '--sql' ? [path.resolve(args[i + 1] ?? '')] : []));
const FUNCTIONS = ['_shared', 'tracking', 'checkout-sessions', 'paystack-webhook', 'dispense-nrt'];
const CLI = 'supabase@3.8.0'; // fixed, so a new version cannot change a result

function supabase(...a) {
  const r = spawnSync('npx', ['--yes', CLI, ...a, '--workdir', process.platform === 'win32' ? `"${WORK}"` : WORK], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  return { ok: r.status === 0, out: r.stdout ?? '', all: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function prepare() {
  const db = path.join(WORK, 'supabase'), setup = path.join(HERE, 'setup');
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(path.join(db, 'migrations'), { recursive: true });
  fs.copyFileSync(path.join(setup, 'config.toml'), path.join(db, 'config.toml'));
  // The live structure, then project migrations that are newer than it, then the files being tried out.
  const included = new Set(fs.readFileSync(path.join(setup, 'migrations-included.txt'), 'utf8').split(/\r?\n/));
  const dir = path.join(ROOT, 'supabase/migrations');
  const fresh = fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && !included.has(f)).sort().map((f) => path.join(dir, f));
  [...['before.sql', 'structure.sql', 'after.sql'].map((f) => path.join(setup, f)), ...fresh, ...extra].forEach((f, i) => {
    if (i > 2) console.log('Trying out', path.relative(ROOT, f));
    fs.copyFileSync(f, path.join(db, 'migrations', `${String(i + 1).padStart(5, '0')}_${path.basename(f).replace(/\W+/g, '_').replace(/_sql$/, '')}.sql`));
  });
  for (const f of FUNCTIONS) fs.cpSync(path.join(ROOT, 'supabase/functions', f), path.join(db, 'functions', f), { recursive: true });
}

let code = 1;
const before = fingerprint();
try {
  if (!has('--again')) dropPass(); // a failed or broken run leaves no pass
  if (!has('--again')) {
    console.log('Making a fresh database. The first time this takes a few minutes.');
    if (fs.existsSync(WORK)) supabase('stop', '--no-backup');
    prepare();
    const s = supabase('start');
    if (!s.ok) { console.error(s.all.slice(-4000)); throw new Error('The test database did not start. Is Docker running?'); }
  }
  const st = supabase('status', '-o', 'json');
  const keys = JSON.parse(st.out.slice(st.out.indexOf('{'), st.out.lastIndexOf('}') + 1));
  const env = { ...process.env, MONEY_URL: keys.API_URL, MONEY_ANON: keys.PUBLISHABLE_KEY ?? keys.ANON_KEY, MONEY_SECRET: keys.SECRET_KEY ?? keys.SERVICE_ROLE_KEY, MONEY_APPROVE: has('--approve') ? '1' : '' };
  const files = fs.readdirSync(HERE).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => path.join(HERE, f));
  if (files.length < 5) throw new Error('Some money tests are missing.');
  code = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=spec', ...files], { stdio: 'inherit', env, cwd: ROOT }).status ?? 1;
  // The lock on releases opens only after a full run on a fresh database, for exactly the code that was tested.
  if (code === 0 && !has('--again') && !has('--approve') && before === fingerprint()) { savePass(before, extra.map(fileHash)); console.log('Releases are open for this code.'); }
} catch (e) {
  code = 1;
  console.error(e.message);
} finally {
  if (!has('--keep') && !has('--again')) supabase('stop', '--no-backup');
}
process.exit(code);
