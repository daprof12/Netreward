import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Download, Eye, EyeOff, Image as ImageIcon, Layers, LayoutTemplate, Lock, Minus, Pause, Play, Plus, Redo2, Shapes, Trash2, Type, Undo2, Unlock, Upload, Volume2, VolumeX } from 'lucide-react';
import { confirmAction } from '@/lib/confirm';
import { act, inputCls } from '../lib';
import { clone, COLORS, compose, drawAt, drawPage, GROUNDS, groundOf, heightOf, ICONS, lengthOf, loadFonts, loadMedia, newGroup, PARTS, reground, resize, SAMPLES, SIZES, toImages, toVideo, type Design, type El, type Fx, type Ground, type Page } from './design';
import { saveBlob } from './Preview';
import { Button } from '@/components/ui/Button';

interface Props { title: string; design: Design; video: boolean; saving: boolean; onSave: (d: Design) => Promise<boolean>; onClose: () => void; upload: (f: File) => Promise<string>; }
const Tab = { text: Type, parts: LayoutTemplate, shapes: Shapes, uploads: ImageIcon, layers: Layers } as const;
const TabName: Record<keyof typeof Tab, string> = { text: 'Text', parts: 'Brand parts', shapes: 'Shapes and icons', uploads: 'Your files', layers: 'Layers' };
const box = (els: El[]) => { const x = Math.min(...els.map((e) => e.x)), y = Math.min(...els.map((e) => e.y)); return { x, y, w: Math.max(...els.map((e) => e.x + e.w)) - x, h: Math.max(...els.map((e) => e.y + heightOf(e))) - y }; };
const nameOf = (e: El) => e.t === 'text' ? (e.text || 'Empty text').slice(0, 28) : e.t === 'art' ? (e.name === 'cube' ? 'NRT box' : e.name === 'mark' ? 'Logo' : e.name === 'lattice' ? 'Logo lines' : `Icon: ${e.name}`) : { box: 'Shape', image: 'Picture', video: 'Clip', chart: 'Chart' }[e.t];

export default function Editor({ title, design, video, saving, onSave, onClose, upload }: Props) {
  const [hist, setHist] = useState({ past: [] as Design[], now: design, next: [] as Design[] }), [live, setLive] = useState<Design | null>(null);
  const d = live ?? hist.now, [pi, setPi] = useState(0), [sel, setSel] = useState<number[]>([]), [tab, setTab] = useState<keyof typeof Tab>('text'), [saved, setSaved] = useState(design);
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [ready, setReady] = useState(0), [making, setMaking] = useState<number | null>(null), [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), textBox = useRef<HTMLTextAreaElement>(null), lastEdit = useRef({ key: '', at: 0 }), clip = useRef<El[]>([]), stop = useRef<AbortController | null>(null), [scale, setScale] = useState(0.3);
  const page = d.pages[Math.min(pi, d.pages.length - 1)], chosen = sel.map((i) => page.els[i]).filter(Boolean), one = chosen.length === 1 ? chosen[0] : null, dirty = hist.now !== saved;

  /** `key` joins quick changes of the same kind, such as typing, into one step back. */
  const commit = useCallback((n: Design, key = '') => { const quick = key && lastEdit.current.key === key && Date.now() - lastEdit.current.at < 1200; lastEdit.current = { key, at: Date.now() }; setLive(null); setHist((h) => ({ past: quick ? h.past : [...h.past.slice(-79), h.now], now: n, next: [] })); }, []);
  const setPage = (p: Page, key = '') => commit({ ...d, pages: d.pages.map((q, i) => (i === pi ? p : q)) }, key);
  const patch = (c: Partial<El>, key = Object.keys(c).join()) => setPage({ ...page, els: page.els.map((e, i) => (sel.includes(i) ? { ...e, ...c } : e)) }, `${key}${sel.join()}`);
  const back = () => { setSel([]); setHist((h) => h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], next: [h.now, ...h.next] } : h); };
  const forth = () => { setSel([]); setHist((h) => h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h); };
  const add = (els: El[]) => { const n = page.els.length; setPage({ ...page, els: [...page.els, ...els] }); setSel(els.map((_, i) => n + i)); };
  const remove = () => { setPage({ ...page, els: page.els.filter((e, i) => !sel.includes(i) || e.lock) }); setSel([]); };
  const paste = (from: El[]) => { const g = new Map<string, string>(); add(from.map((e) => ({ ...clone(e), x: e.x + 30, y: e.y + 30, ...(e.g ? { g: g.get(e.g) ?? (g.set(e.g, newGroup()), g.get(e.g)) } : {}) }))); };
  const order = (up: boolean) => { const els = [...page.els], set = new Set(chosen), idx = els.map((_, i) => i); if (up) idx.reverse(); for (const i of idx) { const j = up ? i + 1 : i - 1; if (set.has(els[i]) && els[j] && !set.has(els[j])) [els[i], els[j]] = [els[j], els[i]]; } setPage({ ...page, els }); setSel(els.flatMap((e, i) => (set.has(e) ? [i] : []))); };

  useEffect(() => { void loadFonts().then(() => setReady((r) => r + 1)); }, []);
  const files = d.pages.flatMap((p) => p.els.map((e) => e.src ?? '')).join();
  useEffect(() => { void loadMedia(d).then(() => setReady((r) => r + 1)); }, [files]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const s = stage.current; if (!s) return; const fit = () => setScale(Math.max(0.05, Math.min((s.clientWidth - 32) / d.w, (s.clientHeight - 32) / d.h))); fit(); const o = new ResizeObserver(fit); o.observe(s); return () => o.disconnect(); }, [d.w, d.h]);
  useEffect(() => { if (playing) return; const c = canvas.current?.getContext('2d'); if (c) drawPage(c, d, page); }, [d, page, ready, playing]);
  useEffect(() => {
    if (!playing) return; const len = lengthOf(d), t0 = performance.now(); let f = 0;
    const step = () => { const t = ((performance.now() - t0) / 1000) % len, c = canvas.current?.getContext('2d'); if (c) { const i = drawAt(c, d, t); setPi(i); setTime(t); } f = requestAnimationFrame(step); };
    f = requestAnimationFrame(step); return () => cancelAnimationFrame(f);
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = async () => { if (dirty && !(await confirmAction({ title: 'Leave without saving?', message: 'Your last changes are lost.', confirmLabel: 'Leave', danger: true }))) return; stop.current?.abort(); onClose(); };
  const save = async () => { const n = hist.now; if (await onSave(n)) setSaved(n); };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const typing = (e.target as HTMLElement).closest('input,textarea,select,[role=dialog]'), m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (m && k === 's') { e.preventDefault(); void save(); return; }
    if (typing) return;
    if (m && k === 'z') { e.preventDefault(); if (e.shiftKey) forth(); else back(); } else if (m && k === 'y') { e.preventDefault(); forth(); }
    else if (m && k === 'c') clip.current = clone(chosen); else if (m && k === 'v' && clip.current.length) paste(clip.current); else if (m && k === 'd' && chosen.length) { e.preventDefault(); paste(chosen); }
    else if (m && k === 'a') { e.preventDefault(); setSel(page.els.flatMap((x, i) => (x.lock || x.name === 'lattice' ? [] : [i]))); }
    else if ((k === 'delete' || k === 'backspace') && chosen.length) { e.preventDefault(); remove(); } else if (k === 'escape') setSel([]);
    else if (k.startsWith('arrow') && chosen.length) { e.preventDefault(); const s = e.shiftKey ? 20 : 2, dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0; setPage({ ...page, els: page.els.map((x, i) => (sel.includes(i) && !x.lock ? { ...x, x: x.x + dx, y: x.y + dy } : x)) }, `move${sel}`); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { if (!dirty) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [dirty]);

  // ── Mouse and finger ──
  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * d.w, y: ((e.clientY - r.top) / r.height) * d.h }; };
  const hit = (p: { x: number; y: number }) => { for (let i = page.els.length - 1; i >= 0; i--) { const e = page.els[i], h = heightOf(e); if (e.hide || e.lock || e.name === 'lattice') continue; const a = ((e.rot ?? 0) * -Math.PI) / 180, cx = e.x + e.w / 2, cy = e.y + h / 2, dx = p.x - cx, dy = p.y - cy, x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a), pad = 6 / scale; if (Math.abs(x) <= e.w / 2 + pad && Math.abs(y) <= h / 2 + pad) return i; } return -1; };
  const withGroup = (i: number) => { const g = page.els[i].g; return g ? page.els.flatMap((e, j) => (e.g === g ? [j] : [])) : [i]; };
  const drag = (e: PE, move: (dx: number, dy: number, free: boolean) => Page) => {
    const p0 = at(e), id = e.pointerId, el = e.currentTarget as HTMLElement; el.setPointerCapture(id); let n: Design | null = null;
    const mv = (v: PointerEvent) => { if (v.pointerId !== id) return; const p = at(v); if (!n && Math.hypot(p.x - p0.x, p.y - p0.y) * scale < 3) return; const q = move(p.x - p0.x, p.y - p0.y, v.altKey); n = { ...d, pages: d.pages.map((x, i) => (i === pi ? q : x)) }; setLive(n); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); setGuides({}); if (n) commit(n); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const down = (e: PE) => {
    if (playing) { setPlaying(false); return; } if (e.button) return; (document.activeElement as HTMLElement)?.blur?.(); stage.current?.focus({ preventScroll: true });
    const i = hit(at(e)); if (i < 0) { setSel([]); return; }
    let s = sel; const g = withGroup(i); if (e.shiftKey) s = sel.includes(i) ? sel.filter((x) => !g.includes(x)) : [...new Set([...sel, ...g])]; else if (!sel.includes(i)) s = g; setSel(s); if (!s.length) return;
    const start = page.els, b = box(s.map((x) => start[x])), xs = [0, d.w / 2, d.w, d.w * 0.075, d.w * 0.925], ys = [0, d.h / 2, d.h];
    drag(e, (dx, dy, free) => { // Things click into place at the middle, the edges and the margins. Hold Alt to move freely.
      const near = 8 / scale, G: { x?: number; y?: number } = {}; if (!free) { for (const o of [0, b.w / 2, b.w]) for (const x of xs) if (G.x === undefined && Math.abs(b.x + dx + o - x) < near) { dx = x - b.x - o; G.x = x; } for (const o of [0, b.h / 2, b.h]) for (const y of ys) if (G.y === undefined && Math.abs(b.y + dy + o - y) < near) { dy = y - b.y - o; G.y = y; } }
      setGuides(G); return { ...page, els: start.map((x, j) => (s.includes(j) ? { ...x, x: x.x + dx, y: x.y + dy } : x)) };
    });
  };
  const corner = (e: PE) => { e.stopPropagation(); const start = page.els, b = box(chosen); drag(e, (dx, dy) => { const k = Math.max(0.05, 1 + Math.max(dx / b.w, dy / b.h)); return { ...page, els: start.map((x, j) => (sel.includes(j) ? { ...x, x: b.x + (x.x - b.x) * k, y: b.y + (x.y - b.y) * k, w: x.w * k, h: x.h === undefined ? undefined : x.h * k, size: x.size && x.size * k, r: x.r && x.r * k } : x)) }; }); };
  const side = (e: PE, bottom: boolean) => { e.stopPropagation(); const s = one!, i = sel[0], h = heightOf(s); drag(e, (dx, dy) => ({ ...page, els: page.els.map((x, j) => (j === i ? { ...s, ...(bottom ? { h: Math.max(4, h + dy) } : { w: Math.max(20, s.w + dx) }) } : x)) })); };
  const dbl = (e: React.MouseEvent) => { const i = hit(at(e)); if (i < 0) return; setSel([i]); if (page.els[i].t === 'text') setTimeout(() => { textBox.current?.focus(); textBox.current?.select(); }, 0); };

  // ── Files ──
  const addFile = async (f?: File) => { if (!f) return; await act(async () => { const src = await upload(f), isClip = f.type.startsWith('video/'); let w = d.w * 0.6, h = w; if (!isClip) { const b = await createImageBitmap(f); h = (w * b.height) / b.width; if (h > d.h * 0.7) { h = d.h * 0.7; w = (h * b.width) / b.height; } } else h = (w * 9) / 16; add([{ t: isClip ? 'video' : 'image', src, x: (d.w - w) / 2, y: (d.h - h) / 2, w, h, r: 36 }]); }, 'File added.'); };
  const download = async () => act(async () => {
    if (video) { stop.current = new AbortController(); setPlaying(false); setMaking(0); try { const b = await toVideo(d, setMaking, stop.current.signal); saveBlob(b, `${title}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`); } finally { setMaking(null); setReady((r) => r + 1); } }
    else (await toImages(d)).forEach((b, i, a) => saveBlob(b, `${title}${a.length > 1 ? ` ${i + 1}` : ''}.png`));
  });

  const g = groundOf(page) ?? 'lime', C = GROUNDS[g], S = Math.min(d.w, d.h), mid = (w: number) => (d.w - w) / 2, y0 = d.h * 0.4;
  const b = chosen.length ? box(chosen) : null;
  const num = (label: string, v: number, set: (n: number) => void, o: { min?: number; max?: number; step?: number } = {}) => <label className="text-xs text-text-secondary flex-1 min-w-20">{label}<input type="number" className={`${inputCls} mt-1`} value={Math.round(v * 100) / 100} {...o} onChange={(e) => { const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n)) set(Math.min(o.max ?? 1e5, Math.max(o.min ?? -1e5, n))); }} /></label>;
  const colour = (label: string, v: string | undefined, set: (c: string) => void) => <div><p className="text-xs text-text-secondary mb-1">{label}</p><div className="flex flex-wrap gap-1.5">{COLORS.map((c) => <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={v === c} onClick={() => set(c)} className={`w-8 h-8 rounded-lg border ${v === c ? 'ring-2 ring-accent-primary border-transparent' : 'border-glass-border'}`} style={{ background: c }} />)}<input type="color" aria-label={`${label}, own colour`} value={(v ?? '#000000').slice(0, 7)} onChange={(e) => set(e.target.value)} className="w-8 h-8 rounded-lg bg-transparent cursor-pointer" /></div></div>;
  const tool = (label: string, icon: ReactNode, on: () => void, off = false) => <button type="button" title={label} aria-label={label} onClick={on} disabled={off} className="w-10 h-10 grid place-items-center rounded-lg hover:bg-glass-border disabled:opacity-35">{icon}</button>;
  const big = 'min-h-11 px-3 rounded-xl border border-glass-border bg-bg-secondary text-sm font-bold hover:border-accent-primary text-left';

  return createPortal(
    <div className="fixed inset-0 z-[150] text-text-primary bg-bg-primary flex flex-col" role="dialog" aria-modal="true" aria-label={`Editor: ${title}`}>
      <header className="flex items-center gap-1 px-2 sm:px-4 h-14 border-b border-glass-border shrink-0">
        {tool('Close the editor', <ArrowLeft size={18} />, () => void leave())}
        <h2 className="font-bold text-sm truncate flex-1 min-w-0">{title}{dirty && <span className="text-text-secondary font-normal"> · not saved</span>}</h2>
        {tool('Undo', <Undo2 size={18} />, back, !hist.past.length)}{tool('Redo', <Redo2 size={18} />, forth, !hist.next.length)}
        {video && tool(playing ? 'Pause' : 'Play', playing ? <Pause size={18} /> : <Play size={18} />, () => { setSel([]); setPlaying(!playing); })}
        {video && tool(d.sound ? 'Sound is on' : 'Sound is off', d.sound ? <Volume2 size={18} /> : <VolumeX size={18} />, () => commit({ ...d, sound: d.sound ? 0 : 1 }))}
        {tool(video ? 'Download the video' : 'Download as PNG', <Download size={18} />, () => void download(), making !== null)}
        <Button type="button" className="!min-h-10 !py-1.5" onClick={() => void save()} disabled={saving || !dirty}>{saving ? 'Saving…' : 'Save'}</Button>
      </header>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* What can be added */}
        <aside className="order-2 lg:order-1 lg:w-72 border-t lg:border-t-0 lg:border-r border-glass-border flex flex-col max-h-[30vh] lg:max-h-none shrink-0">
          <div className="flex gap-1 p-2 overflow-x-auto shrink-0" role="tablist">{(Object.keys(Tab) as (keyof typeof Tab)[]).map((k) => { const I = Tab[k]; return <button key={k} role="tab" aria-selected={tab === k} title={TabName[k]} aria-label={TabName[k]} onClick={() => setTab(k)} className={`flex-1 min-w-11 h-11 grid place-items-center rounded-lg ${tab === k ? 'bg-accent-primary text-white' : 'hover:bg-glass-border'}`}><I size={18} /></button>; })}</div>
          <div className="p-3 pt-1 overflow-y-auto space-y-3"><p className="text-xs font-bold">{TabName[tab]}</p>
            {tab === 'text' && <div className="grid gap-2">
              <button className={big} style={{ fontSize: 22 }} onClick={() => add([{ t: 'text', text: 'Your headline', x: S * 0.075, y: y0, w: d.w * 0.8, size: S * 0.12, font: 'Outfit', weight: 800, color: C.fg, lh: 1.02, ls: -0.025, ...(video ? { fx: 'up', at: 0.1 } : {}) }])}>Headline</button>
              <button className={big} onClick={() => add([{ t: 'text', text: 'Second headline', x: S * 0.075, y: y0, w: d.w * 0.7, size: S * 0.06, font: 'Outfit', weight: 700, color: C.fg, lh: 1.1, ls: -0.01, ...(video ? { fx: 'up', at: 0.3 } : {}) }])}>Second headline</button>
              <button className={`${big} !font-medium`} onClick={() => add([{ t: 'text', text: 'Write one or two sentences here.', x: S * 0.075, y: y0, w: d.w * 0.7, size: S * 0.036, font: 'Inter', weight: 500, color: C.sub, lh: 1.4, ...(video ? { fx: 'up', at: 0.4 } : {}) }])}>Text</button>
              {video && <button className={big} onClick={() => add([{ t: 'text', text: '{n} NRT', x: S * 0.075, y: y0, w: d.w * 0.7, size: S * 0.12, font: 'Outfit', weight: 800, color: C.fg, lh: 1, count: [0, 9], fx: 'up', at: 0.3 }])}>Number that counts up</button>}
              <button className={`${big} !font-medium`} onClick={() => add([{ t: 'text', text: 'The price of NRT can go up and down.', x: S * 0.075, y: d.h - S * 0.09, w: d.w * 0.7, size: S * 0.026, font: 'Inter', weight: 500, color: C.sub, lh: 1.3 }])}>Price notice, for every ad</button></div>}
            {tab === 'parts' && <div className="grid grid-cols-2 gap-2">
              <button className={big} onClick={() => add(PARTS.brand(S * 0.075, S * 0.07, S * 0.039, g))}>Logo</button>
              <button className={big} onClick={() => add([{ t: 'art', name: 'cube', x: mid(S * 0.3), y: y0, w: S * 0.3, h: S * 0.438, ...(video ? { fx: 'drop', at: 0.5 } : {}) }])}>NRT box</button>
              <button className={big} onClick={() => add(PARTS.receipt(S * 0.075, y0, S * 0.75, [{ icon: 'film', text: 'Watched a film', amount: '+4 NRT' }, { icon: 'game', text: 'Played a game', amount: '+3 NRT' }], 'Example', 'Total 7 NRT').map((e) => (video ? { ...e, fx: 'left' as Fx, at: 0.5 } : e)))}>Receipt</button>
              <button className={big} onClick={() => add(PARTS.button(S * 0.075, y0, S * 0.036, 'Join the waitlist', g))}>Button</button>
              <button className={big} onClick={() => add(PARTS.chip(S * 0.075, y0, S * 0.038, 'game', 'Games'))}>Label</button>
              <button className={big} onClick={() => setPage({ ...page, els: [{ t: 'art', name: 'lattice', x: d.w * 0.3, y: d.h * 0.4, w: S, h: S * 1.18, color: C.line, op: 0.3 }, ...page.els] })}>Logo lines</button>
              {(['bars', 'line', 'rows'] as const).map((k) => <button key={k} className={big} onClick={() => add([{ t: 'chart', kind: k, x: S * 0.075, y: y0, w: d.w - S * 0.15, h: S * 0.5, data: [['Mon', 4], ['Tue', 6], ['Wed', 9]], hi: 2, unit: k === 'line' ? '%' : k === 'rows' ? 'min' : '', color: C.fg }])}>{{ bars: 'Bar chart', line: 'Line graph', rows: 'Comparison' }[k]}</button>)}
              <div className="col-span-2 pt-2"><p className="text-xs font-bold mb-2">Style of this page</p><div className="grid grid-cols-4 gap-2">{(Object.keys(GROUNDS) as Ground[]).map((k) => <button key={k} aria-label={`Style ${k}`} aria-pressed={g === k} onClick={() => setPage(reground(page, k))} className={`h-12 rounded-xl border grid place-items-center font-black ${g === k ? 'ring-2 ring-accent-primary' : 'border-glass-border'}`} style={{ background: GROUNDS[k].bg, color: GROUNDS[k].fg }}>Aa</button>)}</div></div>
              <label className="field-label col-span-2">Size<select className={`${inputCls} mt-1`} value={`${d.w}x${d.h}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); setSel([]); commit(resize(d, w, h)); }}>{!SIZES.some((s) => s[1] === d.w && s[2] === d.h) && <option value={`${d.w}x${d.h}`}>{d.w} × {d.h}</option>}{SIZES.map(([l, w, h]) => <option key={l} value={`${w}x${h}`}>{l}, {w} × {h}</option>)}</select></label>
              <label className="field-label col-span-2">Start again from a sample<select className={`${inputCls} mt-1`} value="" onChange={(e) => { const s = SAMPLES.find((x) => x.id === e.target.value); if (s) { setPi(0); setSel([]); commit(clone(s.design)); } }}><option value="">Choose…</option>{SAMPLES.filter((s) => ['reel', 'video'].includes(s.type) === video).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label></div>}
            {tab === 'shapes' && <><div className="grid grid-cols-3 gap-2">{[['Box', 0], ['Rounded', 40], ['Circle', 999]].map(([l, r]) => <button key={l} className={big} onClick={() => add([{ t: 'box', x: mid(S * 0.3), y: y0, w: S * 0.3, h: S * 0.3, fill: C.btn, r: r as number }])}>{l}</button>)}</div><div className="grid grid-cols-6 gap-1">{ICONS.map((n) => <button key={n} title={n} aria-label={`Icon ${n}`} className="h-11 grid place-items-center rounded-lg hover:bg-glass-border" onClick={() => add([{ t: 'art', name: n, x: mid(S * 0.12), y: y0, w: S * 0.12, h: S * 0.12, color: C.fg }])}><IconPic name={n} /></button>)}</div></>}
            {tab === 'uploads' && <div className="space-y-2"><label className={`${big} flex items-center gap-2 cursor-pointer`}><Upload size={16} />Add a picture{video ? ' or clip' : ''}<input type="file" className="sr-only" accept={video ? 'image/png,image/jpeg,image/webp,video/mp4,video/webm' : 'image/png,image/jpeg,image/webp'} onChange={(e) => { void addFile(e.target.files?.[0]); e.target.value = ''; }} /></label><p className="text-xs text-text-secondary">Up to 100 MB. Use only pictures you may use. Ask people before you show them.{video ? ' The sound of a clip is not used.' : ''}</p></div>}
            {tab === 'layers' && <ul className="space-y-1">{page.els.map((e, i) => ({ e, i })).reverse().map(({ e, i }) => <li key={i} className={`flex items-center rounded-lg ${sel.includes(i) ? 'bg-accent-primary/15' : ''}`}><button className="flex-1 min-w-0 min-h-10 px-2 text-left text-xs truncate" onClick={() => setSel([i])}>{nameOf(e)}</button>{tool(e.hide ? 'Show' : 'Hide', e.hide ? <EyeOff size={14} /> : <Eye size={14} />, () => setPage({ ...page, els: page.els.map((x, j) => (j === i ? { ...x, hide: !x.hide } : x)) }))}{tool(e.lock ? 'Unlock' : 'Lock', e.lock ? <Lock size={14} /> : <Unlock size={14} />, () => setPage({ ...page, els: page.els.map((x, j) => (j === i ? { ...x, lock: !x.lock } : x)) }))}</li>)}</ul>}
          </div>
        </aside>
        {/* The picture itself */}
        <main className="order-1 lg:order-2 flex-1 min-h-0 min-w-0 flex flex-col bg-bg-secondary">
          <div ref={stage} tabIndex={-1} className="flex-1 min-h-0 grid place-items-center overflow-hidden outline-none" onPointerDown={(e) => { if (e.target === e.currentTarget) setSel([]); }}>
            <div className="relative shadow-xl touch-none select-none" style={{ width: d.w * scale, height: d.h * scale }} onPointerDown={down} onDoubleClick={dbl}>
              <canvas ref={canvas} width={d.w} height={d.h} className="block w-full h-full" aria-label={`Page ${pi + 1} of ${title}`} />
              {guides.x !== undefined && <i className="absolute top-0 bottom-0 w-px bg-fuchsia-500 pointer-events-none" style={{ left: guides.x * scale }} />}{guides.y !== undefined && <i className="absolute left-0 right-0 h-px bg-fuchsia-500 pointer-events-none" style={{ top: guides.y * scale }} />}
              {b && !playing && <div className="absolute border-2 border-fuchsia-500 pointer-events-none" style={{ left: b.x * scale - 2, top: b.y * scale - 2, width: b.w * scale + 4, height: b.h * scale + 4, transform: one?.rot ? `rotate(${one.rot}deg)` : undefined }}>
                {!chosen.some((e) => e.lock) && <><span role="presentation" data-handle="corner" onPointerDown={corner} className="absolute -right-3 -bottom-3 w-6 h-6 rounded-full bg-white border-2 border-fuchsia-500 pointer-events-auto cursor-nwse-resize" />{one && one.t !== 'art' && <span role="presentation" data-handle="side" onPointerDown={(e) => side(e, false)} className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-8 rounded-full bg-white border-2 border-fuchsia-500 pointer-events-auto cursor-ew-resize" />}{one && !['art', 'text'].includes(one.t) && <span role="presentation" onPointerDown={(e) => side(e, true)} className="absolute left-1/2 -bottom-2.5 -translate-x-1/2 w-8 h-5 rounded-full bg-white border-2 border-fuchsia-500 pointer-events-auto cursor-ns-resize" />}</>}</div>}
              {making !== null && <div className="absolute inset-0 bg-black/70 grid place-items-center text-white text-center p-4"><div><p className="font-bold">Making the video: {Math.round(making * 100)}%</p><p className="text-sm mt-1">Keep this tab open.</p><Button variant="secondary" className="mt-3" onClick={() => stop.current?.abort()}>Stop</Button></div></div>}
            </div>
          </div>
          {/* Pages or scenes */}
          <div className="h-24 shrink-0 border-t border-glass-border bg-bg-primary flex items-center gap-2 px-3 overflow-x-auto">
            {d.pages.map((p, i) => <button key={i} aria-label={`${video ? 'Scene' : 'Page'} ${i + 1}`} aria-pressed={i === pi} onClick={() => { setPlaying(false); setPi(i); setSel([]); }} className={`relative shrink-0 rounded-lg overflow-hidden border-2 ${i === pi ? 'border-accent-primary' : 'border-glass-border'}`}><Mini d={d} p={p} ready={ready} /><span className="absolute left-0 bottom-0 bg-black/70 text-white text-xs px-1">{i + 1}{video ? ` · ${p.dur}s` : ''}</span></button>)}
            {tool(video ? 'Add a scene' : 'Add a page', <Plus size={18} />, () => { const n = compose({ type: video ? (d.w > d.h ? 'video' : 'reel') : 'post', pages: [{ ground: g === 'lime' ? 'ink' : 'lime', headline: 'New page' }] }, [d.w, d.h]).pages[0]; commit({ ...d, pages: [...d.pages.slice(0, pi + 1), n, ...d.pages.slice(pi + 1)] }); setPi(pi + 1); setSel([]); }, d.pages.length >= 20)}
            {tool('Copy this page', <Copy size={16} />, () => { commit({ ...d, pages: [...d.pages.slice(0, pi + 1), clone(page), ...d.pages.slice(pi + 1)] }); setPi(pi + 1); }, d.pages.length >= 20)}
            {tool('Move page forward', <ArrowLeft size={16} />, () => { const q = [...d.pages]; [q[pi - 1], q[pi]] = [q[pi], q[pi - 1]]; commit({ ...d, pages: q }); setPi(pi - 1); }, pi === 0)}
            {tool('Delete this page', <Trash2 size={16} />, () => { commit({ ...d, pages: d.pages.filter((_, i) => i !== pi) }); setPi(Math.max(0, pi - 1)); setSel([]); }, d.pages.length < 2)}
            {video && <span className="text-xs text-text-secondary whitespace-nowrap ml-2">{playing ? `${time.toFixed(1)} / ` : ''}{lengthOf(d).toFixed(1)} s</span>}
          </div>
        </main>
        {/* What is chosen */}
        <aside className="order-3 lg:w-72 border-t lg:border-t-0 lg:border-l border-glass-border overflow-y-auto p-3 space-y-4 max-h-[34vh] lg:max-h-none shrink-0">
          {!chosen.length ? <><p className="text-sm font-bold">{video ? 'Scene' : 'Page'} {pi + 1}</p>{colour('Background', page.bg, (c) => setPage({ ...page, bg: c }, 'bg'))}{video && num('Seconds', page.dur, (n) => setPage({ ...page, dur: n }, 'dur'), { min: 0.8, max: 30, step: 0.1 })}<p className="text-xs text-text-secondary">Click something to change it. Double-click to pick one part of a group. Shift-click adds to the choice.</p></> : <>
            <div className="flex items-center"><p className="text-sm font-bold flex-1 truncate">{one ? nameOf(one) : `${chosen.length} parts`}</p>{tool('Forward', <ArrowUp size={16} />, () => order(true))}{tool('Back', <ArrowDown size={16} />, () => order(false))}{tool('Copy', <Copy size={16} />, () => paste(chosen))}{tool('Delete', <Trash2 size={16} />, remove)}</div>
            {one?.t === 'text' && <><label className="text-xs text-text-secondary">Text<textarea ref={textBox} rows={3} className={`${inputCls} mt-1`} value={one.text} onChange={(e) => patch({ text: e.target.value })} /></label>
              {one.count && <div className="flex gap-2">{num('Counts from', one.count[0], (n) => patch({ count: [n, one.count![1]] }))}{num('to', one.count[1], (n) => patch({ count: [one.count![0], n] }))}</div>}
              <div className="flex gap-2"><label className="text-xs text-text-secondary flex-1">Font<select className={`${inputCls} mt-1`} value={one.font} onChange={(e) => patch({ font: e.target.value as El['font'] })}><option>Outfit</option><option>Inter</option></select></label>{num('Size', one.size ?? 32, (n) => patch({ size: n }), { min: 6, max: 800 })}</div>
              <div className="flex gap-2"><label className="text-xs text-text-secondary flex-1">Weight<select className={`${inputCls} mt-1`} value={one.weight} onChange={(e) => patch({ weight: Number(e.target.value) })}>{[400, 500, 600, 700, 800].map((w) => <option key={w}>{w}</option>)}</select></label><label className="text-xs text-text-secondary flex-1">Align<select className={`${inputCls} mt-1`} value={one.align ?? 'left'} onChange={(e) => patch({ align: e.target.value as El['align'] })}><option value="left">Left</option><option value="center">Middle</option><option value="right">Right</option></select></label></div>{num('Line height', one.lh ?? 1.35, (n) => patch({ lh: n }), { min: 0.7, max: 3, step: 0.05 })}</>}
            {chosen.some((e) => e.t === 'text' || (e.t === 'art' && !['cube', 'mark'].includes(e.name ?? ''))) && colour('Colour', chosen.find((e) => e.t === 'text' || e.t === 'art')?.color, (c) => setPage({ ...page, els: page.els.map((e, i) => (sel.includes(i) && (e.t === 'text' || e.t === 'art') ? { ...e, color: c } : e)) }, `col${sel}`))}
            {one?.t === 'art' && ICONS.includes(one.name ?? '') && <label className="text-xs text-text-secondary">Icon<select className={`${inputCls} mt-1`} value={one.name} onChange={(e) => patch({ name: e.target.value })}>{ICONS.map((n) => <option key={n}>{n}</option>)}</select></label>}
            {one?.t === 'box' && <>{colour('Fill', one.fill, (c) => patch({ fill: c, grad: undefined }))}{num('Round corners', one.r ?? 0, (n) => patch({ r: n }), { min: 0, max: 999 })}<label className="flex items-center gap-2 text-sm min-h-11"><input type="checkbox" checked={!!one.shadow} onChange={(e) => patch({ shadow: e.target.checked ? 1 : 0 })} />Shadow</label></>}
            {(one?.t === 'image' || one?.t === 'video') && num('Round corners', one.r ?? 0, (n) => patch({ r: n }), { min: 0, max: 999 })}
            {one?.t === 'chart' && <><label className="text-xs text-text-secondary">Numbers, one per line<ChartText key={sel[0]} data={one.data ?? []} onChange={(data) => patch({ data })} /></label><div className="flex gap-2">{num('Stands out: line', (one.hi ?? 0) + 1, (n) => patch({ hi: Math.round(n) - 1 }), { min: 0, max: 40 })}<label className="text-xs text-text-secondary flex-1">Unit<input className={`${inputCls} mt-1`} value={one.unit ?? ''} onChange={(e) => patch({ unit: e.target.value })} /></label></div><p className="text-xs text-text-secondary">Write “Example” in the picture when the numbers are not real.</p></>}
            {num('See-through, 0 to 100', 100 - (chosen[0].op ?? 1) * 100, (n) => patch({ op: 1 - n / 100 }), { min: 0, max: 100 })}
            {one && <div className="flex gap-2">{num('Turn', one.rot ?? 0, (n) => patch({ rot: n }), { min: -360, max: 360 })}{num('Width', one.w, (n) => patch({ w: n }), { min: 4 })}</div>}
            <div className="grid grid-cols-3 gap-2">{([['Left', () => S * 0.075 - b!.x], ['Middle', () => (d.w - b!.w) / 2 - b!.x], ['Right', () => d.w - S * 0.075 - b!.w - b!.x]] as [string, () => number][]).map(([l, f]) => <Button key={l} variant="secondary" className="!px-2 !text-xs" onClick={() => { const dx = f(); setPage({ ...page, els: page.els.map((e, i) => (sel.includes(i) ? { ...e, x: e.x + dx } : e)) }); }}>{l}</Button>)}</div>
            {chosen.length > 1 && <Button variant="secondary" className="w-full" onClick={() => { const same = chosen.every((e) => e.g && e.g === chosen[0].g), id = same ? undefined : newGroup(); patch({ g: id }); }}>{chosen.every((e) => e.g && e.g === chosen[0].g) ? 'Split the group' : 'Make a group'}</Button>}
            {video && <div className="flex gap-2"><label className="text-xs text-text-secondary flex-1">Movement<select className={`${inputCls} mt-1`} value={chosen[0].fx ?? ''} onChange={(e) => patch({ fx: (e.target.value || undefined) as Fx | undefined, at: chosen[0].at ?? 0.3 })}><option value="">None</option><option value="up">Rise</option><option value="left">Slide in</option><option value="pop">Pop</option><option value="drop">Drop</option><option value="fade">Fade</option></select></label>{num('After, seconds', chosen[0].at ?? 0, (n) => patch({ at: n }), { min: 0, max: 30, step: 0.1 })}</div>}
            {one && (one.t === 'box' || one.t === 'image' || one.t === 'video') && <Button variant="secondary" className="w-full !text-xs"  onClick={() => patch({ x: 0, y: 0, w: d.w, h: d.h, r: 0 })}><Minus size={14} />Fill the page</Button>}
          </>}
        </aside>
      </div>
    </div>, document.body,
  );
}

function Mini({ d, p, ready }: { d: Design; p: Page; ready: number }) {
  const r = useRef<HTMLCanvasElement>(null), h = 64, w = Math.round((h * d.w) / d.h);
  useEffect(() => { const c = r.current?.getContext('2d'); if (!c) return; c.setTransform((w * 2) / d.w, 0, 0, (h * 2) / d.h, 0, 0); drawPage(c, d, p); }, [d, p, ready, w]);
  return <canvas ref={r} width={w * 2} height={h * 2} style={{ width: w, height: h }} className="block" />;
}
function IconPic({ name }: { name: string }) {
  const url = useMemo(() => { const k = document.createElement('canvas'); k.width = k.height = 44; drawPage(k.getContext('2d')!, { w: 44, h: 44, pages: [] }, { bg: '#ffffff', dur: 1, els: [{ t: 'art', name, x: 4, y: 4, w: 36, h: 36, color: '#06170a' }] }); return k.toDataURL(); }, [name]);
  return <img src={url} alt="" className="w-6 h-6 rounded" />;
}
function ChartText({ data, onChange }: { data: NonNullable<El['data']>; onChange: (d: NonNullable<El['data']>) => void }) {
  const [t, setT] = useState(() => data.map((x) => x.join(', ')).join('\n'));
  return <textarea rows={5} className={`${inputCls} mt-1 font-mono`} value={t} placeholder="Mon, 4" onChange={(e) => { setT(e.target.value); const n = e.target.value.split('\n').map((l) => l.split(',').map((s) => s.trim())).filter((x) => x[0] && Number.isFinite(Number(x[1])) && x[1] !== '' && x[1] !== undefined).slice(0, 40).map((x) => [x[0], Math.max(0, Number(x[1])), ...(x[2] ? [x[2]] : [])] as [string, number, string?]); if (n.length) onChange(n); }} />;
}
