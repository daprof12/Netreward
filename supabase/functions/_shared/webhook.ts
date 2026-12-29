// Sends a signed message to an address that a merchant typed in. No remote imports, so it can be tested anywhere.
import { hmacHex } from './security.ts';

/** False for anything that is not on the public internet: this computer, private networks, cloud metadata, reserved ranges. */
export function isPublicAddress(ip: string): boolean {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
    const [a, b, c, d] = ip.split('.').map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return false;
    return !(a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32)
      || (a === 192 && ((b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99) || b === 168))
      || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
  }
  // IPv6: only the public range 2000::/3, without the parts that wrap an IPv4 address or are reserved.
  const parts = ip.toLowerCase().split(':');
  const first = parseInt(parts[0], 16);
  const second = parseInt(parts[1] || '0', 16);
  if (!ip.includes(':') || !(first >= 0x2000 && first <= 0x3fff)) return false;
  return !(first === 0x2002 || (first === 0x2001 && (second < 0x200 || second === 0xdb8)) || (first === 0x3fff && second < 0x1000));
}

export class RefusedAddress extends Error {}

/** Looks the name up once and returns the address to connect to. Every answer must be public. */
async function resolve(url: URL, allowLocalTest: boolean): Promise<string> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // Only exists inside Docker on a developer's computer.
  if (allowLocalTest && host === 'host.docker.internal') return host;
  if (url.protocol !== 'https:') throw new RefusedAddress('The address must start with https://');
  if (url.username || url.password) throw new RefusedAddress('The address must not contain a name or password');
  let ips = [host];
  if (!/^[\d.]+$/.test(host) && !host.includes(':')) {
    const look = (type: 'A' | 'AAAA') => Deno.resolveDns(host, type).catch(() => [] as string[]);
    ips = (await Promise.all([look('A'), look('AAAA')])).flat();
    if (!ips.length) throw new Error('The name of this address was not found');
  }
  if (!ips.every(isPublicAddress)) throw new RefusedAddress('Private and local addresses are not allowed');
  return ips[0]; // IPv4 first
}

/**
 * Posts `body` and returns the status code. fetch() would look the name up a second time, so a name that changes in
 * between could lead into a private network, and it would follow redirects. This connects to the address that was checked.
 */
export async function postOnce(address: string, headers: Record<string, string>, body: string, opts: { allowLocalTest?: boolean; timeoutMs?: number } = {}): Promise<number> {
  const url = new URL(address);
  let conn: Deno.Conn | undefined;
  let over = false;
  let timer: number | undefined;
  const send = async () => {
    const ip = await resolve(url, opts.allowLocalTest === true);
    const secure = url.protocol === 'https:';
    const tcp = await Deno.connect({ hostname: ip, port: Number(url.port) || (secure ? 443 : 80) });
    conn = tcp;
    if (over) { tcp.close(); throw new Error('Too late'); }
    if (secure) conn = await Deno.startTls(tcp, { hostname: url.hostname }); // also checks the certificate
    const data = new TextEncoder().encode(body);
    const head = [`POST ${url.pathname}${url.search} HTTP/1.1`, `Host: ${url.host}`, `Content-Length: ${data.length}`, 'Connection: close',
      ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`), '', ''].join('\r\n');
    const all = new Uint8Array([...new TextEncoder().encode(head), ...data]);
    for (let sent = 0; sent < all.length;) sent += await conn.write(all.subarray(sent));
    // Only the status line matters. The answer itself is never kept or shown.
    let text = '';
    const chunk = new Uint8Array(4096);
    while (text.length < 32768) {
      const n = await conn.read(chunk);
      if (n === null) break;
      text += new TextDecoder('latin1').decode(chunk.subarray(0, n));
      text = text.replace(/^(HTTP\/1\.[01] 1\d\d[^\r\n]*\r\n(?:[^\r\n]+\r\n)*\r\n)+/, ''); // "wait" answers come first
      const status = /^HTTP\/1\.[01] ([2-5]\d\d)[^\r\n]*\r\n/.exec(text);
      if (status) return Number(status[1]);
    }
    throw new Error('The server did not give a valid answer');
  };
  try {
    return await Promise.race([
      send(),
      new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('The server took too long to answer')), opts.timeoutMs ?? 10000); }),
    ]);
  } finally {
    over = true;
    clearTimeout(timer);
    try { conn?.close(); } catch { /* already closed */ }
  }
}

/** The receiver makes the same HMAC-SHA256 of `timestamp + "." + body`, and refuses old timestamps. */
export async function signedHeaders(id: string, event: string, secret: string, body: string) {
  const time = String(Math.floor(Date.now() / 1000));
  return {
    'Content-Type': 'application/json',
    'User-Agent': 'NetReward-Webhook/1',
    'x-nrt-event': event,
    'x-nrt-event-id': id,
    'x-nrt-timestamp': time,
    'x-nrt-signature': await hmacHex('SHA-256', secret, `${time}.${body}`),
  };
}
