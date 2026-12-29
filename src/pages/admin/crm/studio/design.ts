/** The drawing part of the social studio. A design is a list of pages with elements; one function draws it for the editor,
 *  the small previews, the pictures and the videos, so what you see is what gets posted. */
import kit from './kit.json';

export type Fx = 'up' | 'pop' | 'left' | 'drop' | 'fade';
export interface El {
  t: 'text' | 'box' | 'art' | 'image' | 'video' | 'chart'; x: number; y: number; w: number; h?: number;
  op?: number; rot?: number; g?: string; fx?: Fx; at?: number; lock?: boolean; hide?: boolean;
  text?: string; size?: number; font?: 'Outfit' | 'Inter'; weight?: number; color?: string; lh?: number; ls?: number; align?: 'left' | 'center' | 'right'; count?: [number, number];
  fill?: string; grad?: string[]; r?: number; shadow?: number; ring?: string; name?: string; src?: string;
  kind?: 'bars' | 'line' | 'rows'; data?: [string, number, string?][]; hi?: number; unit?: string;
}
export interface Page { bg: string; dur: number; els: El[]; }
export interface Design { w: number; h: number; pages: Page[]; sound?: number; }
export type Ground = 'lime' | 'ink' | 'deep' | 'mist';
export interface Sample { id: string; title: string; type: string; caption: string; design: Design; }

const K = kit as unknown as { icons: Record<string, string>; lines: string; bow: string; nodes: number[][]; samples: Sample[] };
export const SAMPLES = K.samples;
export const ICONS = Object.keys(K.icons);
export const TYPES: { id: string; label: string; w: number; h: number; video?: boolean }[] = [
  { id: 'post', label: 'Post', w: 1080, h: 1350 }, { id: 'carousel', label: 'Carousel', w: 1080, h: 1350 }, { id: 'ad', label: 'Ad', w: 1080, h: 1080 }, { id: 'story', label: 'Story', w: 1080, h: 1920 },
  { id: 'infographic', label: 'Infographic', w: 1080, h: 1920 }, { id: 'chart', label: 'Chart', w: 1080, h: 1350 }, { id: 'quote', label: 'Quote', w: 1080, h: 1080 }, { id: 'banner', label: 'Banner', w: 1500, h: 500 },
  { id: 'reel', label: 'Reel or short', w: 1080, h: 1920, video: true }, { id: 'video', label: 'Video', w: 1920, h: 1080, video: true },
];
export const typeOf = (id: string) => TYPES.find((t) => t.id === id) ?? TYPES[0];
export const SIZES = [['Portrait post', 1080, 1350], ['Square', 1080, 1080], ['Story, reel', 1080, 1920], ['Landscape video', 1920, 1080], ['Link picture, ad', 1200, 628], ['X banner', 1500, 500], ['Facebook cover', 1640, 624], ['LinkedIn cover', 2256, 382]] as [string, number, number][];
export const GROUNDS: Record<Ground, { bg: string; fg: string; sub: string; line: string; btn: string; btnfg: string }> = {
  lime: { bg: '#74d81f', fg: '#06170a', sub: '#12350f', line: '#ffffff', btn: '#06170a', btnfg: '#ffffff' }, ink: { bg: '#06170a', fg: '#ffffff', sub: '#c3d3c4', line: '#74d81f', btn: '#74d81f', btnfg: '#06170a' },
  deep: { bg: '#0a6b04', fg: '#ffffff', sub: '#dff5cd', line: '#74d81f', btn: '#ffffff', btnfg: '#06170a' }, mist: { bg: '#f3f8ef', fg: '#06170a', sub: '#4d5b50', line: '#1ca404', btn: '#0a6b04', btnfg: '#ffffff' },
};
export const COLORS = ['#74d81f', '#1ca404', '#0a6b04', '#06170a', '#f3f8ef', '#ffffff', '#dff5cd', '#4d5b50', '#c3d3c4'];

// ── Fonts and pictures ──────────────────────────────────────────────────────
let fonts: Promise<unknown> | null = null;
/** The brand's typefaces. Loaded only here, from Google Fonts. Without them the browser's own font is used. */
export const loadFonts = () => (fonts ??= Promise.all([
  ['Outfit', 'https://fonts.gstatic.com/s/outfit/v15/QGYvz_MVcBeNP4NJtEtq.woff2'], ['Inter', 'https://fonts.gstatic.com/s/inter/v21/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2'],
].map(([n, u]) => new FontFace(n, `url(${u})`, { weight: '100 900' }).load().then((f) => document.fonts.add(f)).catch(() => console.warn(`The font ${n} could not be loaded`)))));

type Media = HTMLImageElement | HTMLVideoElement;
const media = new Map<string, Media | null>();
export const getMedia = (src: string) => media.get(src) ?? null;
export function loadMedia(d: Design) {
  const all = d.pages.flatMap((p) => p.els).filter((e) => (e.t === 'image' || e.t === 'video') && e.src && !media.has(e.src));
  return Promise.all(all.map((e) => new Promise<void>((ok) => {
    const src = e.src!;
    const el = e.t === 'video' ? document.createElement('video') : new Image();
    el.crossOrigin = 'anonymous';
    if (el instanceof HTMLVideoElement) { el.muted = true; el.loop = true; el.playsInline = true; el.preload = 'auto'; el.onloadeddata = () => { media.set(src, el); ok(); }; } else el.onload = () => { media.set(src, el); ok(); };
    el.onerror = () => { media.set(src, null); ok(); };
    el.src = src;
  })));
}

// ── Text ────────────────────────────────────────────────────────────────────
let mctx: CanvasRenderingContext2D | null = null;
const measure = () => (mctx ??= document.createElement('canvas').getContext('2d')!);
const setFont = (c: CanvasRenderingContext2D, e: El) => { c.font = `${e.weight ?? 500} ${e.size ?? 32}px ${e.font ?? 'Inter'}, system-ui, sans-serif`; c.letterSpacing = `${(e.ls ?? 0) * (e.size ?? 32)}px`; };
export function lines(e: El, text = e.text ?? ''): string[] {
  const c = measure(); setFont(c, e);
  return text.split('\n').flatMap((par) => {
    const out: string[] = []; let line = '';
    for (const word of par.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > e.w) { out.push(line); line = word; } else line = next; }
    return [...out, line];
  });
}
export const heightOf = (e: El) => e.t === 'text' ? lines(e, (e.text ?? '').replace('{n}', String(e.count?.[1] ?? ''))).length * (e.size ?? 32) * (e.lh ?? 1.35) : e.h ?? e.w;
export const widthOf = (e: El) => { const c = measure(); setFont(c, e); return Math.max(...(e.text ?? '').split('\n').map((l) => c.measureText(l).width)); };

// ── Drawing ─────────────────────────────────────────────────────────────────
const paths = new Map<string, Path2D>();
const path = (d: string) => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };
const CUBE: [string, string][] = [['#b4f06a', 'M0 57 100 0 200 57 100 115Z'], ['#2fb40f', 'M0 57 100 115V230L0 172Z'], ['#0b7d05', 'M200 57 100 115V230L200 172Z'], ['#ffffff', 'M39 80 61 92 161 35 139 23ZM161 80 139 92 39 35 61 23Z'], ['#e3f7d3', 'M39 80 61 92V207L39 195Z'], ['#bfe3ad', 'M161 80 139 92V207L161 195Z']];
const CUBE_BOW = 'M100 57C74 48 34 32 34 5C34-13 52-20 66-15C86-8 94 24 100 57C106 24 114-8 134-15C148-20 166-13 166 5C166 32 126 48 100 57Z';
const round = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 0) => { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const lattice = (c: CanvasRenderingContext2D, color: string, a: number, b: number) => {
  c.strokeStyle = c.fillStyle = color; c.lineCap = c.lineJoin = 'round'; c.lineWidth = a; c.stroke(path(K.lines)); c.lineWidth = b; c.stroke(path(K.bow));
  for (const [x, y, r] of K.nodes) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
};
function art(c: CanvasRenderingContext2D, e: El, h: number) {
  const { w } = e, color = e.color ?? '#06170a';
  if (e.name === 'lattice' || e.name === 'lines') { const v = e.name === 'lines' ? [50, 50, 416, 426, 13, 15] : [80, 50, 356, 420, 7, 8], s = Math.min(w / v[2], h / v[3]); c.translate((w - v[2] * s) / 2, (h - v[3] * s) / 2); c.scale(s, s); c.translate(-v[0], -v[1]); lattice(c, color, v[4], v[5]); return; }
  if (e.name === 'mark') {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#6fd41c'); g.addColorStop(0.55, '#1ca404'); g.addColorStop(1, '#008c00');
    if (e.ring) { c.fillStyle = e.ring; round(c, -w * 0.045, -w * 0.045, w * 1.09, h * 1.09, w * 0.24); c.fill(); }
    c.fillStyle = g; round(c, 0, 0, w, h, w * 0.2); c.fill(); c.scale(w / 512, h / 512); lattice(c, '#fff', 13, 15); return;
  }
  if (e.name === 'cube') {
    c.scale(w / 200, w / 200); c.translate(0, 62);
    for (const [f, d] of CUBE) { c.fillStyle = f; c.fill(path(d)); }
    c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 11; c.stroke(path(CUBE_BOW)); c.strokeStyle = '#e3f7d3e6'; c.lineWidth = 4; c.stroke(path('M0 57 100 115 200 57M100 115V230')); return;
  }
  const d = K.icons[e.name ?? '']; if (!d) return;
  c.scale(w / 24, h / 24); c.strokeStyle = color; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.stroke(path(d));
}
function chart(c: CanvasRenderingContext2D, e: El, H: number, grow: number) {
  const W = e.w, d = e.data ?? [], max = Math.max(1, ...d.map((x) => x[1])), dark = e.color === '#ffffff' || e.kind === 'line', ink = dark ? '#ffffff' : '#06170a', soft = dark ? '#c3d3c4' : '#4d5b50', f = Math.min(W / 920, 1.4);
  const txt = (s: string, x: number, y: number, size: number, col: string, al: CanvasTextAlign = 'center', bold = false) => { c.font = `${bold ? 700 : 500} ${size}px ${bold ? 'Outfit' : 'Inter'}, sans-serif`; c.letterSpacing = '0px'; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); };
  if (e.kind === 'bars') {
    const bw = W / Math.max(1, d.length);
    d.forEach(([l, v], i) => { const hh = (v / max) * (H - 130 * f) * grow, x = i * bw + bw * 0.11, w = bw * 0.78, y = H - 64 * f - hh; c.fillStyle = i === e.hi ? '#0a6b04' : '#8fd860'; c.beginPath(); c.roundRect(x, y, w, hh, [12 * f, 12 * f, 0, 0]); c.fill(); if (grow > 0.9) txt(`${v}`, x + w / 2, y - 18 * f, 38 * f, ink, 'center', true); txt(l, x + w / 2, H - 14 * f, 32 * f, soft); });
    c.fillStyle = ink; c.fillRect(0, H - 64 * f, W, 3);
  } else if (e.kind === 'line') {
    const L = 104 * f, B = 70 * f, T = 30 * f, top = max <= 100 && (e.unit ?? '%') === '%' ? 100 : max, X = (i: number) => L + (i * (W - L - 30 * f)) / Math.max(1, d.length - 1), Y = (n: number) => T + (H - B - T) * (1 - n / top);
    for (const n of [0, top / 2, top]) { c.fillStyle = '#ffffff30'; c.fillRect(L, Y(n), W - L, 2); txt(`${Math.round(n)}${e.unit ?? '%'}`, L - 16 * f, Y(n) + 10 * f, 28 * f, soft, 'right'); }
    c.save(); c.beginPath(); c.rect(0, 0, L + (W - L) * grow, H); c.clip(); const p = new Path2D(); d.forEach(([, v], i) => (i ? p.lineTo(X(i), Y(v)) : p.moveTo(X(i), Y(v)))); const a = new Path2D(p); a.lineTo(X(d.length - 1), Y(0)); a.lineTo(L, Y(0)); c.fillStyle = '#74d81f26'; c.fill(a); c.strokeStyle = '#74d81f'; c.lineWidth = 7 * f; c.lineCap = c.lineJoin = 'round'; c.stroke(p); c.restore();
    const h = e.hi ?? -1; if (d[h] && grow > 0.9) { c.beginPath(); c.arc(X(h), Y(d[h][1]), 15 * f, 0, 7); c.fillStyle = '#fff'; c.fill(); txt(`${d[h][1]}${e.unit ?? '%'}`, X(h) - 24 * f, Y(d[h][1]) - 24 * f, 40 * f, '#fff', 'right', true); }
    const every = Math.ceil(d.length / 7); d.forEach(([l], i) => { if (i % every === 0) txt(l, X(i), H - 18 * f, 28 * f, soft); });
  } else {
    const rh = H / Math.max(1, d.length);
    d.forEach(([l, v, ic], i) => { const y = i * rh; let x = 0; if (ic && K.icons[ic]) { const s = 52 * f; x = s + 26 * f; c.save(); c.translate(0, y + rh * 0.4 - s / 2); art(c, { t: 'art', name: ic, x: 0, y: 0, w: s, h: s, color: ink }, s); c.restore(); } txt(l, x, y + rh * 0.36, 34 * f, ink, 'left'); txt(`${v}${e.unit ? ` ${e.unit}` : ''}`, W, y + rh * 0.36, 34 * f, ink, 'right', true); c.fillStyle = i === e.hi ? ink : '#0a6b04'; c.beginPath(); c.roundRect(x, y + rh * 0.48, Math.max(8, ((W - x) * v * grow) / max), rh * 0.26, [0, 8, 8, 0]); c.fill(); });
  }
}
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 4);
const bounce = (x: number) => { x = Math.min(1, Math.max(0, x)); return x === 0 ? 0 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2); };

/** Draws one page. `time` is the second inside the page; leave it out for the finished picture. */
export function drawPage(c: CanvasRenderingContext2D, d: Design, p: Page, time?: number, first = true) {
  c.save(); c.fillStyle = p.bg; c.fillRect(0, 0, d.w, d.h);
  for (const e of p.els) {
    if (e.hide) continue;
    const h = heightOf(e); let op = e.op ?? 1, dx = 0, dy = 0, sx = 1, sy = 1, rot = e.rot ?? 0, x = 9;
    if (time !== undefined) {
      if (e.name === 'lattice') { rot += time * 1.4 - 2; sx = sy = 1 + time * 0.012; }
      if (e.fx) {
        x = time - (e.at ?? 0) - (first ? -0.25 : 0.15); const u = ease(x / 0.6); op *= e.fx === 'drop' ? (x > 0 ? 1 : 0) : Math.min(1, Math.max(0, x / 0.18));
        if (e.fx === 'up') dy = (1 - u) * 90; if (e.fx === 'left') dx = (1 - u) * 260; if (e.fx === 'pop') sx = sy = 0.6 + 0.4 * bounce(x / 0.45);
        if (e.fx === 'drop') { const q = Math.max(0, x), f = q < 0.32 ? Math.pow(q / 0.32, 2) : 1, s = q >= 0.32 ? Math.exp(-(q - 0.32) * 9) * Math.cos((q - 0.32) * 24) * 0.13 : 0, fl = q > 0.9 ? Math.sin((q - 0.9) * 2.4) * 9 : 0; dy = -(1 - f) * d.h * 0.7 + fl; sx = 1 + s; sy = 1 - s; }
      }
    }
    if (op <= 0.003) continue;
    c.save(); c.globalAlpha = op; const px = e.w / 2, py = e.fx === 'drop' ? h : h / 2; c.translate(e.x + dx + px, e.y + dy + py); if (rot) c.rotate((rot * Math.PI) / 180); c.scale(sx, sy); c.translate(-px, -py);
    if (e.t === 'text') {
      const n = e.count ? Math.round(e.count[0] + (e.count[1] - e.count[0]) * (time === undefined ? 1 : ease((time - (e.at ?? 0) - 0.65) / 0.7))) : 0, L = lines(e, (e.text ?? '').replace('{n}', n.toLocaleString('en'))), lh = (e.size ?? 32) * (e.lh ?? 1.35);
      setFont(c, e); c.fillStyle = e.color ?? '#06170a'; c.textBaseline = 'alphabetic'; c.textAlign = e.align ?? 'left'; const m = c.measureText('Hg'), base = (lh - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
      L.forEach((l, i) => c.fillText(l, e.align === 'center' ? e.w / 2 : e.align === 'right' ? e.w : 0, i * lh + base));
    } else if (e.t === 'box') {
      if (e.shadow) { c.shadowColor = '#06170a38'; c.shadowBlur = 60; c.shadowOffsetY = 26 * (c.getTransform().a || 1); }
      let f: string | CanvasGradient = e.fill ?? '#ffffff'; if (e.grad) { const g = c.createLinearGradient(0, 0, e.w, h); e.grad.forEach((s, i) => g.addColorStop(i / Math.max(1, e.grad!.length - 1), s)); f = g; }
      c.fillStyle = f; round(c, 0, 0, e.w, h, e.r); c.fill();
    } else if (e.t === 'art') art(c, e, h);
    else if (e.t === 'chart') chart(c, e, h, time === undefined || !e.fx ? 1 : ease(x / 0.9));
    else {
      const m = getMedia(e.src ?? ''); round(c, 0, 0, e.w, h, e.r); c.clip();
      if (m) { const mw = m instanceof HTMLVideoElement ? m.videoWidth : m.naturalWidth, mh = m instanceof HTMLVideoElement ? m.videoHeight : m.naturalHeight, s = Math.max(e.w / mw, h / mh); c.drawImage(m, (e.w - mw * s) / 2, (h - mh * s) / 2, mw * s, mh * s); } else { c.fillStyle = '#8b949e55'; c.fillRect(0, 0, e.w, h); }
    }
    c.restore();
  }
  c.restore();
}
export const lengthOf = (d: Design) => d.pages.reduce((s, p) => s + p.dur, 0);
/** Draws second `time` of a video, with each scene wiping over the one before it. */
export function drawAt(c: CanvasRenderingContext2D, d: Design, time: number) {
  let a = 0, i = 0; while (i < d.pages.length - 1 && time >= a + d.pages[i].dur) a += d.pages[i++].dur;
  const l = time - a;
  if (i > 0 && l < 0.4) { drawPage(c, d, d.pages[i - 1], d.pages[i - 1].dur + l, i === 1); const k = 1 - ease(l / 0.4); c.save(); c.beginPath(); c.rect(0, d.h * k, d.w, d.h); c.clip(); drawPage(c, d, d.pages[i], l, false); c.restore(); } else drawPage(c, d, d.pages[i], l, i === 0);
  return i;
}

// ── Files ───────────────────────────────────────────────────────────────────
const canvasFor = (d: Design) => { const k = document.createElement('canvas'); k.width = d.w; k.height = d.h; return k; };
export async function toImages(d: Design, mime: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob[]> {
  await loadFonts(); await loadMedia(d); const out: Blob[] = [];
  for (const p of d.pages) { const k = canvasFor(d); drawPage(k.getContext('2d')!, d, p); out.push(await new Promise((ok, no) => k.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), mime, 0.93))); }
  return out;
}
/** A quiet sound bed, made here, so no licence is needed. */
function soundBed(ctx: BaseAudioContext, d: Design) {
  const R = ctx.sampleRate, len = lengthOf(d), buf = ctx.createBuffer(1, Math.ceil(len * R), R), b = buf.getChannelData(0);
  const add = (t0: number, f: number, dur: number, a: number) => { const s = Math.round(t0 * R); for (let i = 0; i < dur * R && s + i < b.length; i++) { const t = i / R, e = Math.min(1, t * 200) * Math.exp((-t * 4.2) / dur); if (s + i >= 0) b[s + i] += a * e * (Math.sin(6.2832 * f * t) + 0.25 * Math.sin(12.566 * f * t)); } };
  const ch = [[220, 277.2, 329.6], [185, 220, 277.2], [146.8, 220, 293.7], [164.8, 246.9, 329.6]];
  for (let i = 0; i * 0.5 < len - 1; i++) { const q = ch[(i >> 2) % 4]; if (i % 2 === 0) add(i * 0.5, q[0] / 2, 0.9, 0.2); add(i * 0.5, q[i % 3] * 2, 0.4, 0.05); add(i * 0.5 + 0.25, q[(i + 1) % 3] * 2, 0.3, 0.03); }
  let a = 0; for (const p of d.pages) { for (const e of p.els) if (e.fx === 'drop') { add(a + (e.at ?? 0) + 0.4, 880, 0.6, 0.12); add(a + (e.at ?? 0) + 0.48, 1318.5, 0.8, 0.1); } a += p.dur; }
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * 1.3) * Math.min(1, (b.length - i) / R / 0.6);
  return buf;
}
export const videoMime = () => ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
/** Records the video in real time: a 14-second reel takes 14 seconds. The tab has to stay visible. */
export async function toVideo(d: Design, onProgress: (part: number) => void, stop?: AbortSignal): Promise<Blob> {
  const mime = videoMime(); if (!mime) throw new Error('This browser cannot make videos. Use Chrome or Edge.');
  await loadFonts(); await loadMedia(d);
  const k = canvasFor(d), c = k.getContext('2d', { alpha: false })!; drawAt(c, d, 0); const st = k.captureStream(30), len = lengthOf(d);
  let ac: AudioContext | null = null, src: AudioBufferSourceNode | null = null;
  if (d.sound) { ac = new AudioContext(); await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 1500))]); if (ac.state !== 'running') { void ac.close(); throw new Error('The browser has blocked the sound. Click anywhere on this page, then try again.'); } const dest = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = soundBed(ac, d); src.connect(dest); dest.stream.getAudioTracks().forEach((t) => st.addTrack(t)); }
  const clips = d.pages.flatMap((p) => p.els).map((e) => getMedia(e.src ?? '')).filter((m): m is HTMLVideoElement => m instanceof HTMLVideoElement); clips.forEach((v) => { v.currentTime = 0; void v.play(); });
  const rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 9_000_000, audioBitsPerSecond: 160_000 }), parts: Blob[] = []; rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise<void>((ok, no) => { rec.onstop = () => ok(); rec.onerror = () => no(new Error('The video could not be recorded.')); });
  try {
    rec.start(1000); src?.start(); const t0 = performance.now();
    await new Promise<void>((ok, no) => { const step = () => { const t = (performance.now() - t0) / 1000; if (stop?.aborted) return no(new Error('Stopped.')); if (document.hidden) return no(new Error('Keep this tab open while the video is being made.')); if (t >= len) return ok(); drawAt(c, d, t); onProgress(t / len); requestAnimationFrame(step); }; requestAnimationFrame(step); });
    drawAt(c, d, len - 0.01); await new Promise((r) => setTimeout(r, 120));
  } finally { if (rec.state !== 'inactive') rec.stop(); clips.forEach((v) => v.pause()); await done.catch(() => {}); void ac?.close(); }
  return new Blob(parts, { type: mime.split(';')[0] });
}

// ── Changing the style or the size of a whole page ──────────────────────────
export const groundOf = (p: Page) => (Object.keys(GROUNDS) as Ground[]).find((g) => GROUNDS[g].bg === p.bg);
export function reground(p: Page, to: Ground): Page {
  const from = groundOf(p), a = from && GROUNDS[from], b = GROUNDS[to]; if (!a) return { ...p, bg: b.bg };
  const boxes = p.els.filter((e) => e.t === 'box' && e.fill && e.fill !== a.btn), inBox = (e: El) => boxes.some((k) => e.x >= k.x - 1 && e.y >= k.y - 1 && e.x + Math.min(e.w, 40) <= k.x + k.w + 1 && e.y + 1 <= k.y + heightOf(k));
  const btn = new Set(p.els.filter((e) => e.t === 'box' && e.fill === a.btn && (e.r ?? 0) > 20 && !e.shadow).map((e) => e.g));
  return { ...p, bg: b.bg, els: p.els.map((e) => {
    if (e.name === 'mark') return { ...e, ring: to === 'lime' ? '#ffffff' : undefined }; if (e.name === 'lattice') return { ...e, color: b.line };
    if (e.g && btn.has(e.g)) return e.t === 'box' ? { ...e, fill: b.btn } : { ...e, color: b.btnfg };
    if (e.t === 'chart') return { ...e, color: b.fg };
    if (inBox(e)) return e; if (e.t === 'text' || e.t === 'art') return { ...e, color: e.color === a.sub ? b.sub : e.color === a.fg ? b.fg : e.color }; if (e.t === 'box' && e.fill === a.fg) return { ...e, fill: b.fg }; return e;
  }) };
}
export function resize(d: Design, w: number, h: number): Design {
  const s = Math.min(w / d.w, h / d.h), ox = (w - d.w * s) / 2, oy = (h - d.h * s) / 2;
  return { ...d, w, h, pages: d.pages.map((p) => ({ ...p, els: p.els.map((e) => ({ ...e, x: e.x * s + ox, y: e.y * s + oy, w: e.w * s, h: e.h === undefined ? undefined : e.h * s, size: e.size && e.size * s, r: e.r && e.r * s })) })) };
}
export const clone = <T,>(x: T): T => structuredClone(x);

// ── Building a design from words ────────────────────────────────────────────
export interface Block { ground: Ground; headline: string; sub?: string; receipt?: { icon: string; text: string; amount: string }[]; receipt_note?: string; receipt_total?: string; chips?: { icon: string; text: string }[]; button?: string; chart?: { kind: 'bars' | 'line' | 'rows'; unit: string; points: { label: string; value: number }[]; highlight: number } | null; note?: string; }
export interface Brief { type: string; pages: Block[]; }
export const PARTS = {
  brand: (x: number, y: number, s: number, g: Ground): El[] => { const id = newGroup(); return [{ t: 'art', name: 'mark', x, y, w: s * 1.5, h: s * 1.5, g: id, ...(g === 'lime' ? { ring: '#ffffff' } : {}) }, { t: 'text', text: 'NetReward', x: x + s * 1.86, y: y + s * 0.25, w: s * 5.4, size: s, font: 'Outfit', weight: 700, color: GROUNDS[g].fg, lh: 1, ls: -0.01, g: id }]; },
  receipt: (x: number, y: number, w: number, rows: NonNullable<Block['receipt']>, note = '', total = ''): El[] => {
    const g = newGroup(), f = w / 760, pad = 34 * f, rh = 108 * f, H = 28 * f + rows.length * rh + (note || total ? 70 * f : 0), out: El[] = [{ t: 'box', x, y, w, h: H, fill: '#ffffff', r: 36 * f, shadow: 1, g }];
    rows.forEach((r, i) => { const Y = y + 14 * f + i * rh, zero = /^0\b/.test(r.amount); if (i) out.push({ t: 'box', x: x + pad, y: Y, w: w - pad * 2, h: 2, fill: '#e4ecdf', g }); out.push({ t: 'box', x: x + pad, y: Y + 21 * f, w: 66 * f, h: 66 * f, fill: zero ? '#edf0ec' : '#dff5cd', r: 20 * f, g }, { t: 'art', name: ICONS.includes(r.icon) ? r.icon : 'check', x: x + pad + 16 * f, y: Y + 37 * f, w: 34 * f, h: 34 * f, color: zero ? '#6b756d' : '#0a6b04', g }, { t: 'text', text: r.text, x: x + pad + 88 * f, y: Y + 32 * f, w: w - pad * 2 - 250 * f, size: 32 * f, font: 'Inter', weight: 500, color: '#06170a', lh: 1.35, g }, { t: 'text', text: r.amount, x: x + w - pad - 200 * f, y: Y + 32 * f, w: 200 * f, size: 35 * f, font: 'Outfit', weight: 700, color: zero ? '#6b756d' : '#0a6b04', lh: 1.25, align: 'right', g }); });
    if (note || total) { const Y = y + 14 * f + rows.length * rh; out.push({ t: 'box', x: x + pad, y: Y, w: w - pad * 2, h: 2, fill: '#e4ecdf', g }, { t: 'text', text: note, x: x + pad, y: Y + 20 * f, w: w * 0.55, size: 26 * f, font: 'Inter', weight: 500, color: '#4d5b50', lh: 1.35, g }, { t: 'text', text: total, x: x + w - pad - w * 0.36, y: Y + 19 * f, w: w * 0.36, size: 29 * f, font: 'Outfit', weight: 700, color: '#06170a', lh: 1.25, align: 'right', g }); }
    return out;
  },
  button: (x: number, y: number, size: number, text: string, g: Ground): El[] => { const id = newGroup(), T: El = { t: 'text', text, x: x + size * 1.3, y: y + size * 0.85, w: 0, size, font: 'Outfit', weight: 700, color: GROUNDS[g].btnfg, lh: 1, g: id }; T.w = widthOf(T) + size * 0.2; return [{ t: 'box', x, y, w: T.w + size * 3.9, h: size * 2.7, fill: GROUNDS[g].btn, r: 999, g: id }, T, { t: 'art', name: 'arrow', x: T.x + T.w + size * 0.3, y: y + size * 0.85, w: size, h: size, color: GROUNDS[g].btnfg, g: id }]; },
  chip: (x: number, y: number, size: number, icon: string, text: string): El[] => { const id = newGroup(), T: El = { t: 'text', text, x: x + size * 2.4, y: y + size * 0.6, w: 0, size, font: 'Inter', weight: 600, color: '#06170a', lh: 1, g: id }; T.w = widthOf(T) + size * 0.2; return [{ t: 'box', x, y, w: T.w + size * 3.2, h: size * 2.2, fill: '#ffffff', r: 999, shadow: 1, g: id }, { t: 'art', name: ICONS.includes(icon) ? icon : 'check', x: x + size * 0.95, y: y + size * 0.6, w: size, h: size, color: '#1ca404', g: id }, T]; },
};
let gid = 0;
export const newGroup = () => `n${Date.now().toString(36)}${gid++}`;

/** Lays words out in the brand style. The text shrinks until everything fits, so nothing overlaps. */
export function compose(b: Brief, size?: [number, number]): Design {
  const T = typeOf(b.type), [W, H] = size ?? [T.w, T.h], wide = W > H * 1.25, m = Math.round(Math.min(W, H) * 0.075), tall = H > W * 1.6 && b.type !== 'infographic', top = tall ? H * 0.14 : m, end = tall ? H * 0.8 : H - m * (wide && H < 700 ? 0.9 : 1.75), many = b.pages.length > 1 && !T.video;
  const pages = b.pages.map((q, n): Page => {
    const G = GROUNDS[q.ground] ?? GROUNDS.lime, bs = Math.min(W, H) * (wide ? 0.052 : 0.039), side = wide && !!(q.receipt?.length || q.chart), colW = wide ? W * (side ? 0.46 : 0.62) : W - m * 2;
    let els: El[] = [], y = 0;
    for (let k = 1; k > 0.3; k -= 0.05) {
      y = top + bs * 1.5 + m * 0.8 * k; els = []; const hs = Math.min(W, H) * (b.type === 'quote' ? 0.125 : 0.137) * k, gap = m * 0.55 * k;
      const H1: El = { t: 'text', text: b.type === 'quote' ? `“${q.headline.replace(/^["“]|["”]$/g, '')}”` : q.headline, x: m, y, w: colW, size: hs, font: 'Outfit', weight: 800, color: G.fg, lh: 1.02, ls: -0.025, fx: 'up', at: 0.1 }; els.push(H1); y += heightOf(H1) + gap;
      if (q.sub) { const P: El = { t: 'text', text: q.sub, x: m, y, w: Math.min(colW, W * 0.8), size: Math.min(W, H) * 0.037 * Math.max(k, 0.75), font: 'Inter', weight: 500, color: G.sub, lh: 1.4, fx: 'up', at: 0.35 }; els.push(P); y += heightOf(P) + gap; }
      const bx = side ? W * 0.55 : m, bw = side ? W * 0.45 - m : W - m * 2;
      if (q.receipt?.length) { const w = side ? bw : Math.min(bw, W * 0.78), r = PARTS.receipt(bx, side ? H * 0.28 : y, w, q.receipt, q.receipt_note, q.receipt_total).map((e) => ({ ...e, fx: 'left' as Fx, at: 0.55 })); if (side) r.forEach((e) => { e.y += Math.max(0, (H * 0.44 - (r[0].h ?? 0)) / 2); }); els.push(...r); if (!side) y += (r[0].h ?? 0) + gap; }
      if (q.chart?.points.length) { const h = side ? H * 0.6 : Math.min(H * 0.46, Math.max(H * 0.24, end - y - gap - (q.button ? bs * 4 : 0))); els.push({ t: 'chart', kind: q.chart.kind, x: bx, y: side ? H * 0.22 : y, w: bw, h, data: q.chart.points.map((p) => [p.label, p.value]), hi: q.chart.highlight, unit: q.chart.unit, color: G.fg, fx: 'fade', at: 0.5 }); if (!side) y += h + gap; }
      if (q.chips?.length) { let cx = m; const s = Math.min(W, H) * 0.036 * Math.max(k, 0.8); q.chips.forEach((c, i) => { let g = PARTS.chip(cx, y, s, c.icon, c.text); if (cx > m && cx + g[0].w > (side ? colW + m : W - m)) { cx = m; y += s * 2.8; g = PARTS.chip(cx, y, s, c.icon, c.text); } els.push(...g.map((e) => ({ ...e, fx: 'pop' as Fx, at: 0.5 + i * 0.2 }))); cx += g[0].w + s * 0.7; }); y += s * 2.2 + gap; }
      if (q.button) { const s = Math.min(W, H) * (wide ? 0.045 : 0.036) * Math.max(k, 0.8); els.push(...PARTS.button(m, y, s, q.button, q.ground).map((e) => ({ ...e, fx: 'pop' as Fx, at: 0.9 }))); y += s * 2.7; }
      if (y <= end) break;
    }
    const free = end - y, back: El[] = [{ t: 'art', name: 'lattice', x: W * (wide ? 0.55 : 0.3), y: wide ? -H * 0.25 : H * 0.42, w: Math.max(W, H) * (wide ? 0.5 : 0.72), h: Math.max(W, H) * (wide ? 0.59 : 0.85), color: G.line, op: q.ground === 'mist' ? 0.16 : 0.32 }];
    // The cube stands where there is room, never on the words.
    const cs = wide ? H * 0.42 : Math.min(W * 0.34, (free - m * 0.3) / 1.46); if (wide ? !side && b.type !== 'quote' : cs > W * 0.13) els.push({ t: 'art', name: 'cube', x: wide ? W * 0.74 : W - m - cs, y: wide ? (H - cs * 1.46) / 2 : y + free - cs * 1.46, w: cs, h: cs * 1.46, fx: 'drop', at: 0.8 });
    const fs = Math.min(W, H) * 0.026, fy = tall ? H * 0.8 + fs : H - m * 0.95, foot: El[] = [];
    if (!(wide && H < 700)) { if (many) b.pages.forEach((_, i) => foot.push({ t: 'box', x: m + (i > n ? 36 : 0) + i * 28, y: fy + fs * 0.3, w: i === n ? 52 : 16, h: 16, r: 9, fill: G.fg, op: i === n ? 1 : 0.28 })); else foot.push({ t: 'text', text: 'netreward.online', x: m, y: fy, w: W * 0.36, size: fs, font: 'Inter', weight: 600, color: G.fg, lh: 1.25 }); }
    if (q.note) foot.push({ t: 'text', text: q.note, x: W * 0.42, y: fy, w: W * 0.58 - m, size: fs, font: 'Inter', weight: 500, color: G.sub, lh: 1.25, align: 'right' });
    const strip = T.video ? undefined : (e: El) => { const { fx: _f, at: _a, ...r } = e; return r as El; }, all = [...back, ...PARTS.brand(m, top, bs, q.ground), ...els, ...foot];
    return { bg: G.bg, dur: Math.min(6, Math.max(2.4, 1.4 + (q.headline.length + (q.sub?.length ?? 0)) / 26)), els: strip ? all.map(strip) : all };
  });
  return { w: W, h: H, pages, ...(T.video ? { sound: 1 } : {}) };
}
