/**
 * The lock on every release. A full, clean run of the money tests leaves a pass for exactly the code it tested
 * (server functions, migrations, the database structure and the tests). Change one of them and the pass is gone.
 * Used by release.mjs, prepare-upload.mjs, the Cloudflare upload, the desktop and add-on builds and git push.
 *
 *   node tests/money/gate.mjs            says whether a release is allowed; stops with an error if not
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = import.meta.dirname, ROOT = resolve(HERE, '../..'), PASS = join(HERE, '.passed.json');
const text = (f) => readFileSync(f, 'utf8').replaceAll('\r', ''); // the same on Windows and Linux
const hash = (s) => createHash('sha256').update(s).digest('hex');
export const fileHash = (f) => hash(text(f));

export function fingerprint() {
  const files = ['supabase/functions', 'supabase/migrations', 'tests/money'].flatMap((d) => readdirSync(join(ROOT, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)))
    .map((f) => relative(ROOT, f).replaceAll('\\', '/')).filter((f) => /\.(ts|js|mjs|json|sql|toml|txt)$/.test(f) && !/\/\.(work|passed|temp)/.test(f)).sort();
  return hash(files.map((f) => `${f} ${fileHash(join(ROOT, f))}`).join('\n'));
}
export const savePass = (code, sqls) => writeFileSync(PASS, JSON.stringify({ code, at: new Date().toISOString(), sql: sqls }, null, 2));
export const dropPass = () => rmSync(PASS, { force: true });

/** Empty when a release is allowed, or the reason why not. `sql` is a database script that must have been part of the run. */
export function whyNot(sql) {
  // On GitHub the tests are a job of their own, and a release waits for it.
  if (process.env.GITHUB_ACTIONS === 'true' && !sql) return '';
  if (!existsSync(PASS)) return 'The money tests have not passed yet.';
  const p = JSON.parse(readFileSync(PASS, 'utf8'));
  if (p.code !== fingerprint()) return 'The server code changed after the money tests passed.';
  if (sql && !p.sql.includes(fileHash(sql))) return 'The money tests have not tried this database script, or it changed since.';
  return '';
}
export function requirePass(sql) {
  const no = whyNot(sql);
  if (no) { console.error(`\nRELEASE STOPPED. ${no}\nRun: npm run test:money${sql ? ` -- --sql ${relative(ROOT, sql).replaceAll('\\', '/')}` : ''}\n`); process.exit(1); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { requirePass(); console.log('The money tests passed for this code.'); }
