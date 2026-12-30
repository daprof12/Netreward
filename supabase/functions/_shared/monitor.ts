// Starts a server function, and tells the admins when it breaks (Security & System, Errors). Needs security-fixes/52; without it nothing is reported.
import { adminKey } from './keys.ts';

/** Words of a fault on our side. "Invalid amount" or "Unauthorized" is an answer to the person, not a fault. */
const FAULT = /not configured|is empty|could not|cannot read|undefined|is not a function|is not iterable|violates|does not exist|permission denied|schema cache|timeout|timed out|fetch failed|error sending request|unexpected token|not valid json|failed|do(es)? not match our record/i;

export function isFault(status: number, message: string) {
  if (status >= 500) return true;
  return status >= 400 && status !== 401 && status !== 403 && status !== 404 && status !== 429 && FAULT.test(message);
}

async function send(place: string, message: string, stack?: string, ref?: string) {
  try {
    const key = adminKey();
    await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/report_errors`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ p_errors: [{ source: 'function', kind: 'function', place, message: message.slice(0, 600), stack: stack?.slice(0, 4000), ref }] }),
    });
  } catch { /* reporting must never break a payment */ }
}

/** Reports without keeping the caller waiting. `ref` is the number of the payment, so an admin can find it. */
export function reportFault(place: string, error: unknown, ref?: unknown) {
  const e = error as { message?: string; stack?: string } | null, job = send(place, e?.message || String(error), e?.stack, ref ? String(ref) : undefined);
  // Supabase stops a function after its answer. This asks it to wait for the report.
  (globalThis as any).EdgeRuntime?.waitUntil?.(job);
  return job;
}

/** Use this in place of the usual `serve`. The answer to the caller stays exactly the same. */
export function serve(handler: (req: Request) => Response | Promise<Response>) {
  Deno.serve(async (req) => {
    const name = new URL(req.url).pathname.split('/').filter((x) => x && x !== 'functions' && x !== 'v1')[0] ?? 'function';
    try {
      const r = await handler(req);
      if (r.status >= 400 && req.method !== 'OPTIONS') {
        const text = await r.clone().text().catch(() => '');
        let message = text;
        try { const j = JSON.parse(text); message = String(j.error?.message ?? j.error ?? j.message ?? text); } catch { /* plain text */ }
        if (isFault(r.status, message)) reportFault(name, message || `Answered with ${r.status}`);
      }
      return r;
    } catch (error) {
      console.error(`${name}:`, error);
      reportFault(name, error);
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}
