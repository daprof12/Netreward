// Finds every text that people can see and writes the ones without a translation to i18n/todo.json.
//   node i18n/extract.mjs          look and count
//   node i18n/extract.mjs --write  also give each app the translations it needs
import fs from 'node:fs'; import path from 'node:path'; import ts from 'typescript';
export const LANGS = ['fr', 'ar', 'es', 'pt', 'zh'];
const APPS = { web: ['src', 'src/i18n/dict'], mobile: ['apps/mobile/src', 'apps/mobile/src/i18n/dict'], landing: ['apps/landing/src', 'apps/landing/src/i18n/dict'], extension: ['apps/extension-chrome/src', 'apps/extension-chrome/src/i18n/dict'] };
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name) ? [path.join(d, e.name).replace(/\\/g, '/')] : [])) : []);
// English only: the admin pages, and code that people do not read as text.
const SKIP = /\/admin\/|\/admin[A-Z]\w*\.ts|useAdmin|\/i18n\/|lib\/(solana|designTokens|countries|region|i18n|errorReport|security|treasury|worldMap|trophy3d|gameIds|netreward-sdk|audit)|-shim|\.bak/;
const SEEN = /^(placeholder|title|alt|aria-label|aria-description|label|description|hint|subtitle|sub|text|message|heading|header|\w+Label|empty|note|name|unit|suffix|prefix|cta|action|tooltip|accessibilityLabel|accessibilityHint|body|question|answer|q|a|tag|badge|desc|value|error|summary|intro|caption|lead|eyebrow|kicker|detail|status)$/;
const NOT = /^(className|class|style|id|key|type|to|href|src|d|viewBox|fill|stroke|path|rel|target|variant|size|color|role|name|autoComplete|inputMode|mode|position|method|event|channel|schema|select|as|layout|kind|icon|data-.*|on[A-Z].*|transition|ease)$/;
const words = (s) => (s.replace(/\{\d+\}/g, ' ').match(/\p{L}{2,}/gu) ?? []).filter((w) => !/^(NRT|GB|MB|KB|TB|USD|KYC|API|SDK|PIN|QR|ID|URL|ISP|SP|NGN|EUR|GBP|P2P|CSV|PDF|SOL|GHz)$/.test(w));
const tidy = (s) => s.replace(/\s+/g, ' ');
const codeLike = (raw) => { const s = raw.replace(/\{\d+\}/g, '0'); return /^[a-z0-9_\-./:#?=&%@[\]()*,+]+$/.test(s) || /^(https?:|\/|#|\.|@|bg-|text-|[a-z]+[A-Z]\w*$)/.test(s) || /\b(flex|grid|px-|py-|rounded|bg-|text-\w+-|border-|items-|hover:|absolute|w-full|w-\d|h-\d|gap-|font-\w+|shadow|inline-)\b/.test(s) || /^[A-Z0-9_]+$/.test(s) && s.length > 4 && s.includes('_') || /[{};]\s*$|=>|^\s*(select|insert|const|import|function)\b|\w+\(\w*\)[;,]?$|!inner|^M\d/.test(s); };
function read(file, out) {
  const s = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const put = (v, sure) => { let x = tidy(v); if (!/^\s*\{\d+\}|\{\d+\}\s*$/.test(x) || !/\{/.test(x)) x = /\{\d+\}/.test(x) ? x : x.trim(); if (!words(x).length || (!sure && codeLike(x.trim())) || x.length > 1500) return; out.set(x, file); };
  const jsxText = (n) => { // the same rules as the compiler: lines are joined, spaces at line breaks go away
    const lines = n.text.split(/\r\n|\n|\r/); if (lines.length === 1) return n.text; return lines.map((l, i) => { let r = l.replace(/\t/g, ' '); if (i) r = r.replace(/^ +/, ''); if (i < lines.length - 1) r = r.replace(/ +$/, ''); return r; }).filter(Boolean).join(' '); };
  const entity = (x) => x.replace(/&(amp|lt|gt|quot|apos|nbsp|middot|mdash|ndash|hellip|rsquo|lsquo|ldquo|rdquo|copy|bull|times|rarr|larr);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', middot: '·', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', copy: '©', bull: '•', times: '×', rarr: '→', larr: '←' })[e]).replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c));
  const template = (n) => { let i = 0; return n.head.text + n.templateSpans.map((p) => `{${i++}}` + p.literal.text).join(''); };
  const okString = (n) => {
    const p = n.parent;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isElementAccessExpression(p) || (ts.isBinaryExpression(p) && /^(===|!==|==|!=)$/.test(p.operatorToken.getText())) || ts.isCaseClause(p) || (ts.isPropertyAssignment(p) && p.name === n)) return 0;
    let a = p, up = 0; while (a && up++ < 8 && !ts.isJsxAttribute(a) && !ts.isPropertyAssignment(a) && !ts.isCallExpression(a) && !ts.isJsxExpression(a) && !ts.isBlock(a)) a = a.parent;
    if (a && ts.isJsxExpression(a) && a.parent && ts.isJsxAttribute(a.parent)) a = a.parent;
    if (a && (ts.isJsxAttribute(a) || ts.isPropertyAssignment(a))) { const k = a.name.getText().replace(/['"]/g, ''); if (ts.isJsxAttribute(a) ? !SEEN.test(k) : NOT.test(k) && k !== 'name') return 0; return SEEN.test(k) ? 2 : 1; }
    if (a && ts.isCallExpression(a)) { const c = a.expression.getText(); if (/(\.from|\.select|\.eq|\.neq|\.in|\.or|\.rpc|\.order|\.invoke|\.channel|console\.\w+|querySelector\w*|getItem|setItem|removeItem|startsWith|endsWith|includes|split|replace\w*|test|join|require|addEventListener|removeEventListener|navigate|useQuery|getContext|lazyPage|import|RegExp|localeCompare|\.on|indexOf|toLocale\w*|DateTimeFormat|NumberFormat|digest|createElement|setAttribute|setProperty|getElementById|\.get|\.set|\.append|\.has)$/.test(c)) return 0; if (/showToast|Error|setError|confirm|usePageTitle|toast|message|^t$|setMsg|setNote/i.test(c)) return 2; return 1; }
    return a && ts.isJsxExpression(a) ? 2 : 1;
  };
  const kids = (n) => {
    const list = n.children.flatMap((c) => (ts.isJsxText(c) ? (c.containsOnlyTriviaWhiteSpaces ? [] : [{ s: entity(jsxText(c)) }]) : ts.isJsxExpression(c) ? (!c.expression ? [] : ts.isStringLiteral(c.expression) || ts.isNoSubstitutionTemplateLiteral(c.expression) ? [{ s: c.expression.text }] : [{ d: 1 }]) : [{ d: 1 }]));
    if (!list.some((x) => x.s && words(x.s).length)) return;
    if (list.length === 1) put(list[0].s, true);
    else { let i = 0; const whole = list.map((x) => (x.d ? `{${i++}}` : tidy(x.s))).join(''); if (list.filter((x) => x.s?.trim()).length === 1 && list.every((x) => x.d || !x.s.trim() || (list.length < 4 && !/[ ]$|^[ ]/.test(x.s)))) put(list.find((x) => x.s?.trim()).s, true); else out.set(whole, file); }
  };
  const visit = (n) => {
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) kids(n);
    else if (ts.isTemplateExpression(n)) { const k = okString(n); if (k) { const v = template(n); if (words(v).length > (k === 2 ? 0 : 1) && !codeLike(v)) put(v, k === 2); } }
    else if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !ts.isJsxText(n)) { const k = okString(n); if (k === 2 ? /^[^a-z]*[A-Z“"0-9]|\s/.test(n.text) : k && /^(\d+\. )?([*`]+[A-Za-z.]|[A-Z“])/.test(n.text) && (/\s/.test(n.text) || /^[A-Z][a-z]{2,}$/.test(n.text))) put(n.text, false); }
    ts.forEachChild(n, visit);
  };
  visit(s);
}
const found = {}; for (const [app, [dir]] of Object.entries(APPS)) { const out = found[app] = new Map(); for (const f of walk(dir)) if (!SKIP.test(f)) read(f, out); }
const extra = fs.existsSync('i18n/extra.json') ? JSON.parse(fs.readFileSync('i18n/extra.json', 'utf8')) : []; // texts from the database and others that only show while the app runs
const skip = new Set(fs.existsSync('i18n/skip.json') ? JSON.parse(fs.readFileSync('i18n/skip.json', 'utf8')) : []);
const all = new Map(); for (const m of Object.values(found)) for (const [k, f] of m) if (!skip.has(k) && !all.has(k)) all.set(k, f); for (const k of extra) if (!all.has(k)) all.set(k, 'extra');
const have = Object.fromEntries(LANGS.map((l) => [l, fs.existsSync(`i18n/${l}.json`) ? JSON.parse(fs.readFileSync(`i18n/${l}.json`, 'utf8')) : {}]));
const todo = [...all].filter(([k]) => LANGS.some((l) => !have[l][k]));
console.log(Object.entries(found).map(([a, m]) => `${a} ${m.size}`).join(', '), '| together', all.size, 'texts,', [...all.keys()].join(' ').split(/\s+/).length, 'words | not translated', todo.length);
fs.writeFileSync('i18n/todo.json', JSON.stringify(todo.map(([text, file]) => ({ text, file })), null, 1));
if (process.argv.includes('--write')) for (const [app, [dir, to]] of Object.entries(APPS)) if (fs.existsSync(dir)) { fs.mkdirSync(to, { recursive: true }); for (const l of LANGS) fs.writeFileSync(`${to}/${l}.json`, JSON.stringify(Object.fromEntries([...new Set([...found[app].keys(), ...extra])].filter((k) => have[l][k]).map((k) => [k, have[l][k]])))); }
