/** A gold trophy drawn in real 3D with WebGL. No 3D library: the shapes are made here from curves. */
type V3 = [number, number, number];
interface Shape { pos: number[]; nor: number[]; idx: number[] }
interface Part { vao: WebGLVertexArrayObject; n: number }

const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A smooth line through the points. */
function smooth(p: number[][], steps: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** Turns a side view (radius, height) around the middle. */
function turn(side: number[][], around = 72): Shape {
  const s: Shape = { pos: [], nor: [], idx: [] };
  side.forEach(([r, y], i) => {
    const a = side[Math.max(i - 1, 0)], b = side[Math.min(i + 1, side.length - 1)], [nr, ny] = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(nr, ny) || 1;
    for (let k = 0; k <= around; k++) {
      const t = (k / around) * Math.PI * 2, c = Math.cos(t), z = Math.sin(t);
      s.pos.push(Math.max(r, 0) * c, y, Math.max(r, 0) * z); s.nor.push((nr / l) * c, ny / l, (nr / l) * z);
      if (i && k) { const q = i * (around + 1) + k; s.idx.push(q, q - 1, q - around - 1, q - 1, q - around - 2, q - around - 1); }
    }
  });
  return s;
}

/** A round pipe along a line. */
function pipe(line: V3[], size: (t: number) => number, around = 14): Shape {
  const s: Shape = { pos: [], nor: [], idx: [] };
  line.forEach((p, i) => {
    const a = line[Math.max(i - 1, 0)], b = line[Math.min(i + 1, line.length - 1)], along = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const u = unit(cross(along, Math.abs(along[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1])), v = cross(along, u), r = size(i / (line.length - 1));
    for (let k = 0; k <= around; k++) {
      const t = (k / around) * Math.PI * 2, n: V3 = [0, 1, 2].map(j => u[j] * Math.cos(t) + v[j] * Math.sin(t)) as V3;
      s.pos.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); s.nor.push(...n);
      if (i && k) { const q = i * (around + 1) + k; s.idx.push(q, q - 1, q - around - 1, q - 1, q - around - 2, q - around - 1); }
    }
  });
  return s;
}

/** A star with a raised middle. `place` puts a flat point (x, y, height) where it belongs. */
function star(size: number, high: number, place: (x: number, y: number, h: number) => V3, bothSides = false): Shape {
  const s: Shape = { pos: [], nor: [], idx: [] };
  const flat = (a: V3, b: V3, c: V3) => {
    const n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    s.idx.push(s.pos.length / 3, s.pos.length / 3 + 1, s.pos.length / 3 + 2); s.pos.push(...a, ...b, ...c); s.nor.push(...n, ...n, ...n);
  };
  const tip = (i: number) => { const r = i % 2 ? size * 0.46 : size, t = Math.PI / 2 + (i * Math.PI) / 5; return [r * Math.cos(t), r * Math.sin(t)]; };
  for (let i = 0; i < 10; i++) {
    const [ax, ay] = tip(i), [bx, by] = tip(i + 1);
    flat(place(0, 0, high), place(ax, ay, 0), place(bx, by, 0));
    if (bothSides) flat(place(0, 0, -high), place(bx, by, 0), place(ax, ay, 0));
  }
  return s;
}
const join = (...all: Shape[]): Shape => all.reduce((o, s) => { const n = o.pos.length / 3; o.pos.push(...s.pos); o.nor.push(...s.nor); o.idx.push(...s.idx.map(i => i + n)); return o; }, { pos: [], nor: [], idx: [] } as Shape);

const SIDE = smooth([[0, -1], [0.6, -1], [0.66, -0.95], [0.66, -0.88], [0.6, -0.83], [0.47, -0.81], [0.45, -0.73], [0.38, -0.68], [0.2, -0.58], [0.13, -0.44], [0.13, -0.36], [0.2, -0.31], [0.21, -0.26], [0.15, -0.21], [0.33, -0.1], [0.56, 0.08], [0.71, 0.34], [0.77, 0.66], [0.79, 0.98], [0.86, 1.03], [0.89, 1.09], [0.86, 1.15], [0.8, 1.15], [0.75, 1.09], [0.73, 0.9], [0.67, 0.42], [0.45, 0.12], [0, 0.02]], 6);
/** How wide the cup is at a height. */
const wide = (y: number) => { const i = SIDE.findIndex((p, k) => k > 80 && p[1] >= y), a = SIDE[Math.max(i - 1, 0)], b = SIDE[Math.max(i, 0)]; return a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1] || 1))); };
const onCup = (back: boolean) => (x: number, y: number, h: number): V3 => { const r = wide(y + 0.58) + 0.012 + h, t = x / wide(0.58); return back ? [-r * Math.sin(t), y + 0.58, -r * Math.cos(t)] : [r * Math.sin(t), y + 0.58, r * Math.cos(t)]; };
const circle = (r: number, place: (x: number, y: number, h: number) => V3) => Array.from({ length: 49 }, (_, i) => place(r * Math.cos((i / 48) * Math.PI * 2), r * Math.sin((i / 48) * Math.PI * 2), 0));

function cup(): Shape {
  const handle = (s: number) => pipe(smooth([[0.77, 0.86], [0.95, 1.0], [1.19, 0.95], [1.29, 0.68], [1.16, 0.38], [0.9, 0.18], [0.72, 0.17], [0.7, 0.28], [0.8, 0.31]], 8).map(([x, y]) => [x * s, y, 0] as V3), t => 0.068 - 0.022 * t);
  return join(turn(SIDE), handle(1), handle(-1), ...[false, true].flatMap(b => [star(0.25, 0.055, onCup(b)), pipe(circle(0.35, onCup(b)), () => 0.022, 8)]));
}
const disc = (r: number, low: number, high: number) => { const e = 0.045; return turn([[0, low], [r - e, low], ...[0, 1, 2, 3, 4].map(i => [r - e + e * Math.sin((i * Math.PI) / 8), low + e - e * Math.cos((i * Math.PI) / 8)]), ...[4, 3, 2, 1, 0].map(i => [r - e + e * Math.sin((i * Math.PI) / 8), high - e + e * Math.cos((i * Math.PI) / 8)]), [0, high]], 72); };

const VERT = `#version 300 es
in vec3 pos; in vec3 nor; uniform vec4 at; uniform vec3 spin; uniform vec2 cam; uniform float ratio; out vec3 N; out vec3 P; out vec3 L;
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);} mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
void main(){ mat3 m=ry(spin.x)*rx(spin.y); L=pos; vec3 p=rx(cam.x)*(m*(pos*at.w)+at.xyz); N=rx(cam.x)*m*nor; P=p-vec3(0.,0.,cam.y);
 float f=2.9; gl_Position=vec4(P.x*f/ratio,P.y*f,-P.z*1.02-1.,-P.z); }`;
const FRAG = `#version 300 es
precision highp float; in vec3 N; in vec3 P; in vec3 L; uniform vec3 color; uniform float metal; uniform float time; uniform float alpha; out vec4 o;
float box(vec3 r, vec3 d, float a, float b){ return smoothstep(a,b,dot(r,normalize(d))); }
vec3 room(vec3 r){ // a photo studio: a bright sky, two soft lamps, a thin side lamp, a light that travels, and green from below
 vec3 c=mix(vec3(.30,.25,.17),vec3(.95,.92,.86),smoothstep(-.25,.95,r.y));
 c+=vec3(1.5,1.42,1.3)*box(r,vec3(-.65,.55,.65),.78,.93); c+=vec3(.75,.8,.9)*box(r,vec3(.9,.2,.35),.86,.96);
 c+=vec3(.85)*smoothstep(.10,.0,abs(r.x+.12-r.y*.1))*smoothstep(-.1,.35,r.y)*step(0.,r.z)*.5;
 float a=time*.9; c+=vec3(1.1,1.,.8)*box(r,vec3(sin(a),.35,cos(a)),.955,.99);
 c+=vec3(.20,.42,.08)*smoothstep(-.1,-.9,r.y); return c; }
void main(){
 if(metal<-.5){ float d=length(L.xz)/1.9; o=vec4(0.,.05,0.,1.)*(smoothstep(1.,.25,d)*.5); return; }
 vec3 n=normalize(N), v=normalize(-P); if(dot(n,v)<0.) n=-n; vec3 r=reflect(-v,n); float f=pow(1.-max(dot(n,v),0.),4.); vec3 c;
 if(metal>.5){ c=room(r)*mix(color,vec3(1.,.95,.8),f*.7)*1.3+color*.2; c*=mix(.74,1.,smoothstep(-1.05,-.2,L.y)); }
 else { float d=max(dot(n,normalize(vec3(-.5,.8,.6))),0.); c=color*(.42+.75*d)+room(r)*mix(.05,.4,f); }
 c=c/(1.+max(max(c.r,c.g),c.b)*.28)*1.22; o=vec4(pow(c,vec3(.94)),1.)*alpha; }`;

export interface TrophyScene { stop: () => void; cheer: () => void }

/** Starts drawing. Gives null when this browser cannot draw 3D. */
export function drawTrophy(canvas: HTMLCanvasElement, still: boolean, lost: () => void): TrophyScene | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const make = (kind: number, code: string) => { const s = gl.createShader(kind)!; gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s); };
  const prog = gl.createProgram()!;
  make(gl.VERTEX_SHADER, VERT); make(gl.FRAGMENT_SHADER, FRAG);
  gl.bindAttribLocation(prog, 0, 'pos'); gl.bindAttribLocation(prog, 1, 'nor'); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Trophy:', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const u = Object.fromEntries(['at', 'spin', 'cam', 'ratio', 'color', 'metal', 'time', 'alpha'].map(k => [k, gl.getUniformLocation(prog, k)]));
  const part = (s: Shape): Part => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    [s.pos, s.nor].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(s.idx), gl.STATIC_DRAW);
    return { vao, n: s.idx.length };
  };
  const gold: V3 = [1, 0.72, 0.2], lime: V3 = [0.44, 0.83, 0.16], green: V3 = [0.09, 0.44, 0.13];
  const trophy = part(cup()), top = part(disc(0.98, -1.2, -1.0)), glow = part(disc(1.12, -1.25, -1.2)), low = part(disc(1.32, -1.47, -1.25)), shade = part(disc(1.9, -1.481, -1.48));
  const small = part(star(1, 0.32, (x, y, h) => [x, y, h], true)), coin = part(turn([[0, -0.16], [0.8, -0.16], [0.86, -0.22], [0.97, -0.22], [1, -0.18], [1, 0.18], [0.97, 0.22], [0.86, 0.22], [0.8, 0.16], [0, 0.16]], 36));
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  const put = (p: Part, color: V3, metal: number, at: [number, number, number, number], yaw = 0, tip = 0, alpha = 1) => {
    gl.uniform3fv(u.color, color); gl.uniform1f(u.metal, metal); gl.uniform4fv(u.at, at); gl.uniform3f(u.spin, yaw, tip, 0); gl.uniform1f(u.alpha, alpha);
    gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0);
  };

  let bits: { p: V3; v: V3; s: number; kind: number; born: number }[] = [], turnBy = 0, push = 0, held: number | null = null, frame = 0, seen = true, began = 0, last = 0;
  const size = () => { const r = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } };
  const paint = (now: number) => {
    began ||= now; const t = (now - began) / 1000, dt = Math.min((now - (last || now)) / 1000, 0.05); last = now;
    size(); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const ratio = canvas.width / canvas.height;
    gl.uniform1f(u.ratio, ratio); gl.uniform1f(u.time, still ? 0.6 : t); gl.uniform2f(u.cam, 0.24, Math.max(5.6, 5.3 / ratio));
    // It grows in with a small bounce and a fast turn, then keeps turning calmly.
    const k = still ? 1 : Math.min(t / 1.1, 1), grow = still ? 1 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
    if (!still) { if (held === null) { push *= Math.exp(-dt * 1.8); turnBy += (0.55 + push) * dt; } }
    const yaw = still ? -0.45 : turnBy - 5 * (1 - k) ** 3, up = still ? 0 : 0.05 + Math.sin(t * 1.7) * 0.05;
    put(shade, green, -1, [0, 0, 0, 1]); put(low, green, 0, [0, 0, 0, 1]); put(glow, [0.75, 1.3, 0.35], 0, [0, 0, 0, 1]); put(top, lime, 0, [0, 0, 0, 1]);
    put(trophy, gold, 1, [0, -1 + grow + up, 0, Math.max(grow, 0.001)], yaw);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (still ? 0.4 : t * 0.35), y = -0.45 + ((i * 0.37) % 1) * 1.7 + (still ? 0 : Math.sin(t * 1.3 + i * 2) * 0.09), s = (i % 2 ? 0.1 : 0.115) * Math.max(grow, 0.001);
      put(i % 2 ? coin : small, i % 3 === 2 ? lime : gold, i % 3 === 2 ? 0 : 1, [Math.cos(a) * 1.52, y, Math.sin(a) * 1.52, s], t * 1.4 + i, i % 2 ? 1.2 : 0.2);
    }
    bits = bits.filter(b => now - b.born < 1900);
    for (const b of bits) {
      b.v[1] -= 3.4 * dt; b.p = [b.p[0] + b.v[0] * dt, b.p[1] + b.v[1] * dt, b.p[2] + b.v[2] * dt];
      const age = (now - b.born) / 1900; put(b.kind === 1 ? coin : small, b.kind === 2 ? lime : gold, b.kind === 2 ? 0 : 1, [...b.p, b.s * Math.min(1, (1 - age) * 3)], now / 160 + b.s * 90, now / 240);
    }
    frame = !still && seen && !document.hidden ? requestAnimationFrame(paint) : 0;
  };
  const go = () => { if (!frame) { last = 0; frame = requestAnimationFrame(paint); } };
  const cheer = () => { if (still) return; push = 9; const now = performance.now(); for (let i = 0; i < 26 && bits.length < 90; i++) { const a = Math.random() * 6.28; bits.push({ p: [0, 1.1, 0], v: [Math.cos(a) * (0.5 + Math.random()), 1.6 + Math.random() * 1.7, Math.sin(a) * (0.5 + Math.random())], s: 0.045 + Math.random() * 0.045, kind: i % 3, born: now }); } go(); };

  let from = 0, moved = 0;
  const down = (e: PointerEvent) => { if (still) return; held = e.pointerId; from = e.clientX; moved = 0; push = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } };
  const move = (e: PointerEvent) => { if (held !== e.pointerId) return; const d = e.clientX - from; from = e.clientX; moved += Math.abs(d); turnBy += d * 0.014; push = d * 0.35; };
  const release = (e: PointerEvent) => { if (held !== e.pointerId) return; held = null; if (e.type === 'pointerup' && moved < 6) cheer(); };
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }), fit = new ResizeObserver(go);
  const gone = (e: Event) => { e.preventDefault(); lost(); };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release); canvas.addEventListener('webglcontextlost', gone);
  document.addEventListener('visibilitychange', go); watch.observe(canvas); fit.observe(canvas); go();
  return {
    cheer,
    stop: () => {
      cancelAnimationFrame(frame); seen = false; frame = -1; watch.disconnect(); fit.disconnect(); document.removeEventListener('visibilitychange', go);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', release); canvas.removeEventListener('pointercancel', release); canvas.removeEventListener('webglcontextlost', gone);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
