import { useId, type CSSProperties, type ReactNode } from 'react';
import { AppWindow, ArrowLeftRight, Check, Clock, EyeOff, Gamepad2, Landmark, Lock, Play, Pointer, QrCode, Wifi, type LucideIcon } from 'lucide-react';
import NrtLogo from '@/components/ui/NrtLogo';
import './Scenes.css';

/* Three drawings for the welcome screens. Colours come from the theme, so they fit light and dark. All movement is in Scenes.css. */

const late = (s: number, path?: string) => ({ '--late': `${s}s`, ...(path && { offsetPath: `path('${path}')` }) }) as CSSProperties;

function Scene({ children, className = '' }: { children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 360 280" className={`ob ${className}`} aria-hidden="true">
      <defs><radialGradient id={id}><stop offset="0" className="ob-glow-in" /><stop offset="1" className="ob-glow-out" /></radialGradient></defs>
      <circle cx="180" cy="140" r="138" fill={`url(#${id})`} />
      <circle cx="180" cy="140" r="96" className="ob-ring" /><circle cx="180" cy="140" r="128" className="ob-ring" />
      {children}
    </svg>
  );
}

/** Parts of a drawing appear one after the other. */
const In = ({ at, children }: { at: number; children: ReactNode }) => <g className="ob-in" style={late(at)}>{children}</g>;

const Tile = ({ x, y, icon: Icon, wait, done }: { x: number; y: number; icon: LucideIcon; wait: number; done?: boolean }) => (
  <In at={0.15 + wait / 8}><g className="ob-float" style={late(-wait)}>
    <rect x={x} y={y} width="60" height="60" rx="18" className="ob-card" />
    <rect x={x} y={y} width="60" height="60" rx="18" className={done ? 'ob-lit ob-lit-end' : 'ob-lit'} style={late(wait)} />
    <Icon x={x + 16} y={y + 16} size={28} className="ob-accent" />
    {done && <g className="ob-tick" style={late(wait)}><circle cx={x + 56} cy={y + 6} r="11" className="ob-solid" /><Check x={x + 49} y={y - 1} size={14} strokeWidth={3.5} className="ob-white" /></g>}
  </g></In>
);

const Coin = ({ path, wait }: { path: string; wait: number }) => (
  <g className="ob-ride" style={late(wait, path)}><circle r="9" className="ob-coin" /><path d="M0-4.6 4-2.3V2.3L0 4.6-4 2.3V-2.3Z" className="ob-coin-mark" /></g>
);

const Way = ({ d }: { d: string }) => <path d={d} className="ob-way" />;

/** Games, apps, streaming and the internet at home send NRT to the phone. */
export function EarnScene() {
  const ways = ['M88 76C112 76 116 104 136 110', 'M84 190C108 190 114 172 136 168', 'M272 76C248 76 244 104 224 110', 'M276 190C252 190 246 172 224 168'];
  return (
    <Scene>
      {ways.map((d) => <Way key={d} d={d} />)}
      {ways.map((d, i) => <Coin key={d} path={d} wait={i * 0.9} />)}
      <In at={0}><rect x="134" y="48" width="92" height="188" rx="22" className="ob-card ob-deep" />
      <rect x="164" y="57" width="32" height="6" rx="3" className="ob-mute" />
      <g transform="translate(156 82)"><g className="ob-beat ob-logo"><NrtLogo size={48} animate="draw" /></g></g>
      <rect x="152" y="146" width="56" height="8" rx="4" className="ob-mute" />
      {[18, 30, 24, 42].map((h, i) => <rect key={h} x={152 + i * 15} y={216 - h} width="11" height={h} rx="4" className="ob-bar" style={late(i * 0.9)} />)}</In>
      <Tile x={28} y={46} icon={Gamepad2} wait={0} /><Tile x={24} y={160} icon={Play} wait={0.9} />
      <Tile x={272} y={46} icon={AppWindow} wait={1.8} /><Tile x={276} y={160} icon={Wifi} wait={2.7} />
      <g className="ob-gain"><rect x="139" y="12" width="82" height="28" rx="14" className="ob-solid" /><text x="180" y="31" className="ob-text">+2.5 NRT</text></g>
    </Scene>
  );
}

/** The person switches campaigns on. The report holds amounts and time; the rest stays hidden. */
export function ChooseScene() {
  const rows: [LucideIcon, number, string][] = [[Gamepad2, 84, 'ob-on-1'], [Play, 64, 'ob-on-2'], [Wifi, 74, '']];
  return (
    <Scene className="rtl:-scale-x-100">
      <In at={0}><rect x="56" y="22" width="248" height="156" rx="24" className="ob-card ob-deep" />
      {rows.map(([Icon, w, on], i) => {
        const y = 38 + i * 44;
        return (
          <g key={w} className={on ? undefined : 'ob-off-row'}>
            <rect x="72" y={y} width="36" height="36" rx="12" className="ob-soft" /><Icon x={81} y={y + 9} size={18} className="ob-accent" />
            <rect x="120" y={y + 8} width={w} height="7" rx="3.5" className="ob-strong" /><rect x="120" y={y + 21} width={w * 0.6} height="6" rx="3" className="ob-mute" />
            <rect x="246" y={y + 7} width="42" height="23" rx="11.5" className="ob-track" />
            {on && <rect x="246" y={y + 7} width="42" height="23" rx="11.5" className={`ob-track-on ${on}`} />}
            <circle cx="258" cy={y + 18.5} r="8.5" className={on ? `ob-knob ${on}` : 'ob-knob'} />
          </g>
        );
      })}
      <g className="ob-hand"><Pointer x={258} y={56} size={30} className="ob-hand-icon" /></g></In>
      <In at={0.18}><g className="ob-float" style={late(-1)}>
        <rect x="84" y="190" width="172" height="74" rx="20" className="ob-card ob-deep" />
        <Clock x={100} y={204} size={18} className="ob-accent" />
        <rect x="128" y="209" width="108" height="8" rx="4" className="ob-mute" /><rect x="128" y="209" width="108" height="8" rx="4" className="ob-meter" />
        <Lock x={100} y={233} size={18} className="ob-quiet" />
        {[0, 1, 2, 3, 4, 5].map((n) => <circle key={n} cx={133 + n * 15} cy="242" r="4" className="ob-dot" style={late(n * 0.12)} />)}
      </g></In>
      <In at={0.34}><g className="ob-beat"><circle cx="266" cy="194" r="23" className="ob-solid" /><EyeOff x={255} y={183} size={22} className="ob-white" /></g></In>
    </Scene>
  );
}

/** From the wallet to a payment, another person or a bank. */
export function UseScene() {
  const id = useId(), ways = ['M134 122C112 122 108 98 88 94', 'M226 122C248 122 252 98 272 94', 'M180 172V212'];
  return (
    <Scene>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#6fd41c" /><stop offset=".55" stopColor="#1ca404" /><stop offset="1" stopColor="#008c00" /></linearGradient></defs>
      {ways.map((d) => <Way key={d} d={d} />)}
      <g transform="translate(158 30)"><g className="ob-drop ob-logo"><NrtLogo size={44} animate="draw" /></g></g>
      {ways.map((d, i) => <Coin key={d} path={d} wait={i * 1.4} />)}
      <In at={0}><rect x="126" y="88" width="108" height="84" rx="20" fill={`url(#${id})`} className="ob-deep" />
      <path d="M126 112h108" stroke="#fff" strokeOpacity=".35" strokeWidth="2" /><rect x="198" y="120" width="44" height="28" rx="14" className="ob-card" /><circle cx="213" cy="134" r="5" className="ob-solid" />
      <rect x="142" y="126" width="34" height="7" rx="3.5" fill="#fff" fillOpacity=".85" /><rect x="142" y="140" width="22" height="6" rx="3" fill="#fff" fillOpacity=".5" /></In>
      <Tile x={26} y={62} icon={QrCode} wait={0} done /><Tile x={274} y={62} icon={ArrowLeftRight} wait={1.4} done /><Tile x={150} y={212} icon={Landmark} wait={2.8} done />
    </Scene>
  );
}
