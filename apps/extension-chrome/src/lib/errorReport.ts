// The same file is used by the web and desktop app, the phone app, the extension and the landing page (`node check-shared.mjs` compares them).

export type ErrorKind = 'crash' | 'script' | 'request' | 'app';
interface Setup {
  url: string; key: string; source: 'web' | 'desktop' | 'phone' | 'extension' | 'landing';
  /** Goes up with every release. A solved error opens again only when a newer build still has it. */
  build: number; version: string; device?: string;
  /** Collect nothing, for example while developing. */
  off?: boolean;
  /** Which page or screen is open. */
  place: () => string;
  /** The sign-in of this person, so an admin can see who met the error. */
  token?: () => string | null | undefined | Promise<string | null | undefined>;
}

/** Not faults of the app: lost internet, a page that was left, browser add-ons, and a harmless browser warning. */
const NOISE = /ResizeObserver loop|^Script error\.?$|AbortError|aborted|Failed to fetch$|Load failed$|NetworkError|Network request failed|network connection was lost|(chrome|moz|safari-web)-extension:/i;
/** Answers of the database that the app expects: a message for the person, no row, an old sign-in, an entry that exists already. */
const EXPECTED = /^(P0001|PT\d+|PGRST116|PGRST30\d|23505)$/;
/** Codes and ids in an address say who opened it, so only the kind of page is kept. */
const tidy = (path: string) => path.split(/[?#]/)[0].replace(/\/(go|unsubscribe|join)\/[^/]+/g, '/$1/…').replace(/\/(?=[^/]*\d)[\w-]{6,}(?=\/|$)/g, '/…').slice(0, 120);

export const versionNumber = (v: string) => v.split('.').slice(0, 3).reduce((n, x) => n * 1000 + (parseInt(x, 10) || 0), 0);

/** Collects errors and sends them together. It never throws, and never sends more than 30 kinds until the app starts again. */
export function createReporter(s: Setup) {
  const waiting = new Map<string, Record<string, unknown> & { n: number }>(), seen = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function flush() {
    clearTimeout(timer); timer = undefined;
    const next = [...waiting].slice(0, 10), list = next.map((x) => x[1]);
    for (const [key] of next) waiting.delete(key);
    if (!list.length) return;
    if (waiting.size) timer = setTimeout(() => void flush(), 2000);
    try {
      const post = (token?: string | null) => fetch(`${s.url}/rest/v1/rpc/report_errors`, {
        method: 'POST', keepalive: true, body: JSON.stringify({ p_errors: list }),
        headers: { 'Content-Type': 'application/json', apikey: s.key, ...(token && { Authorization: `Bearer ${token}` }) },
      });
      // Asking for the sign-in takes a moment on a phone. A closing page has no moment, so there it must answer at once.
      const found = s.token?.(), token = found instanceof Promise ? await found.catch(() => null) : found;
      const r = await post(token);
      if (r.status === 401 && token) await post(); // the sign-in is too old: send it without a name
    } catch { /* no internet: this report is lost, the app goes on */ }
  }

  function add(kind: ErrorKind, message: string, more: { stack?: string; more?: string; place?: string } = {}) {
    try {
      if (s.off || !message || (kind !== 'crash' && (NOISE.test(message) || /(chrome|moz|safari-web)-extension:/.test(more.stack ?? '') && s.source !== 'extension'))) return;
      const place = more.place ?? tidy(s.place()), key = `${kind}|${message}|${place}`, old = waiting.get(key);
      if (old) { old.n++; return; }
      if (!seen.has(key) && seen.size >= 30) return;
      seen.add(key);
      waiting.set(key, { source: s.source, kind, message: message.slice(0, 600), place, stack: more.stack?.slice(0, 4000), more: more.more?.slice(0, 1000), device: s.device, version: s.version, build: s.build, n: 1 });
      timer ??= setTimeout(() => void flush(), 2000);
    } catch { /* never make it worse */ }
  }

  return {
    flush, add,
    /** For anything that was thrown. */
    report(error: unknown, kind: ErrorKind = 'script', more?: string) {
      const e = error as { name?: string; message?: string; stack?: string } | null;
      // The database's own answers are objects without a stack. The request that got them is reported already.
      if (e && typeof e === 'object' && !(error instanceof Error) && 'code' in e) return;
      const text = e && typeof e === 'object' ? [e.name !== 'Error' && e.name, e.message].filter(Boolean).join(': ') || 'Unknown error' : String(error);
      add(kind, text, { stack: typeof e === 'object' ? e?.stack : undefined, more });
    },
    /** For every answer of the server. Reports the ones that mean something is broken, not "wrong password" or "balance too low". */
    async answer(url: string, method: string, r: Response) {
      try {
        if (r.ok || r.status === 401 || r.status === 406) return;
        const m = /\/(rest|functions|auth|storage)\/v1\/((?:rpc\/)?[\w-]+)/.exec(url);
        if (!m || m[2] === 'rpc/report_errors') return;
        const place = `${method.toUpperCase()} ${m[2]}`, where = tidy(s.place());
        // A server function reports its own errors, unless it was stopped before it could.
        if (m[1] === 'functions') { if ([502, 503, 504, 546].includes(r.status)) add('request', `The server function did not answer (${r.status})`, { place, more: where }); return; }
        const body = await r.clone().json().catch(() => null) as { code?: unknown; message?: string; msg?: string } | null, code = String(body?.code ?? '');
        if (m[1] === 'rest' ? r.status < 500 && (!code || EXPECTED.test(code)) : r.status < 500) return;
        if (m[1] === 'rest' && EXPECTED.test(code)) return;
        add('request', `${code || r.status}: ${body?.message ?? body?.msg ?? 'The server answered with an error'}`, { place, more: where });
      } catch { /* the page gets its answer in any case */ }
    },
  };
}
