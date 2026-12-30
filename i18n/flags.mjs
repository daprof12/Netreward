// Makes the small flag pictures from the package flag-icons (MIT). Browsers on Windows cannot draw flag emojis. Run again only when a flag changes:
//   node i18n/flags.mjs
import fs from 'node:fs'; import sharp from 'sharp';
const FROM = 'node_modules/flag-icons/flags/4x3', LANGUAGE_FLAGS = ['gb', 'fr', 'sa', 'es', 'br', 'cn'];
const all = fs.readdirSync(FROM).map((f) => f.replace('.svg', '')).filter((c) => /^[a-z]{2}$/.test(c));
const make = async (to, codes) => { fs.mkdirSync(to, { recursive: true }); await Promise.all(codes.map((c) => sharp(`${FROM}/${c}.svg`).resize(60, 45).webp({ quality: 82 }).toFile(`${to}/${c}.webp`))); console.log(to, codes.length); };
await make('public/flags', all);
for (const app of ['landing', 'extension-chrome']) if (fs.existsSync(`apps/${app}/public`)) await make(`apps/${app}/public/flags`, LANGUAGE_FLAGS);
