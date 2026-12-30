// npm run test:money:refresh: reads the structure of the live database (no data) and saves it for the tests. Changes nothing on live.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), setup = path.join(HERE, 'setup'), ROOT = path.resolve(HERE, '../..');
const project = /project_id = "(\w+)"/.exec(fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8'))[1];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'money-')), file = path.join(dir, 'live.sql');
try {
  const r = spawnSync(`npx --yes supabase@3.8.0 db dump --remote=${project} --schema public,security_fix -f "${file}"`, { shell: true, stdio: 'inherit', cwd: ROOT });
  if (r.status !== 0 || !fs.existsSync(file)) throw new Error('Live could not be read. Nothing was changed.');
  execFileSync(process.execPath, [path.join(setup, 'clean-structure.mjs'), file, path.join(setup, 'structure.sql')], { stdio: 'inherit' });
  fs.writeFileSync(path.join(setup, 'migrations-included.txt'), fs.readdirSync(path.join(ROOT, 'supabase/migrations')).sort().join('\n') + '\n');
  console.log('Now run: npm run test:money');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
