// Turns a fresh `supabase db dump` into structure.sql. Used by `npm run test:money:refresh`.
import fs from 'node:fs';
const [from, to] = process.argv.slice(2);
let sql = fs.readFileSync(from, 'utf8').replace(/\r/g, '');
const secret = sql.match(/eyJ[\w-]{20,}|sb_secret_\w{8,}|whsec_\w{12,}|sk_(live|test)_\w{8,}|[\w.+-]+@(gmail|yahoo|outlook)\.\w+/);
if (secret) throw new Error('The structure seems to hold a key or an address of a person. Nothing was saved.');
if (/^(COPY|INSERT INTO) "/m.test(sql)) throw new Error('The structure holds data. Nothing was saved.');
sql = sql
  .replace(/^ALTER SCHEMA "public" OWNER TO .*$/m, '')
  .replace(/^COMMENT ON SCHEMA "public".*$/m, '')
  .replace(/^CREATE EVENT TRIGGER[\s\S]*?;$/gm, '')
  .replace(/\n{3,}/g, '\n\n');
fs.writeFileSync(to, '-- The structure of the live database, without any data. Made by `npm run test:money:refresh`. Do not edit by hand.\n' + sql.trimStart());
console.log('Saved', to);
