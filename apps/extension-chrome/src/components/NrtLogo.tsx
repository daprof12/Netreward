import { useId } from 'react';
import './NrtLogo.css';

const LINES = [
  'M258 160H413V392L258 456L103 392V160Z',
  'M258 158L179 210L103 160L152 268L103 392L179 340L258 381',
  'M258 158L337 210L413 160L364 268L413 392L337 340L258 381',
  'M258 456L179 340L152 268L179 210L258 268L179 340',
  'M258 456L337 340L364 268L337 210L258 268L337 340',
  'M258 158V456',
  'M152 268H364',
];
const BOWS = [
  'M258 158C218 144 156 120 156 91C156 73 179 66 199 72C225 81 241 116 258 158',
  'M258 158C298 144 360 120 360 91C360 73 337 66 317 72C291 81 275 116 258 158',
];
const NODES = [
  [258, 158, 17], [102, 162, 15], [414, 162, 15], [179, 210, 13], [337, 210, 13], [152, 268, 13], [258, 268, 14],
  [364, 268, 13], [179, 340, 13], [337, 340, 13], [103, 392, 15], [413, 392, 15], [258, 381, 13], [258, 454, 16],
];

export interface NrtLogoProps {
  size?: number;
  /** `draw` plays once when the logo appears, `loop` is for loading. */
  animate?: 'none' | 'draw' | 'loop';
  /** Read out by screen readers. Leave empty when the name stands next to the logo. */
  title?: string;
  className?: string;
}

export default function NrtLogo({ size = 32, animate = 'none', title, className = '' }: NrtLogoProps) {
  const fill = useId();
  return (
    <svg viewBox="0 0 512 512" width={size} height={size}
      className={`nrtl nrtl-${animate} ${className}`}
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <linearGradient id={fill} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#6fd41c" /><stop offset=".55" stopColor="#1ca404" /><stop offset="1" stopColor="#008c00" />
      </linearGradient>
      <rect className="nrtl-tile" width="512" height="512" rx="100" fill={`url(#${fill})`} />
      {animate === 'loop' && <path className="nrtl-line nrtl-faint" style={{ animation: 'none', strokeDasharray: 'none' }} d={[...LINES, ...BOWS].join('')} />}
      {LINES.map((d, i) => <path key={d} className="nrtl-line" pathLength={1} d={d} style={{ '--i': i } as React.CSSProperties} />)}
      {BOWS.map((d, i) => <path key={d} className={`nrtl-line nrtl-bow nrtl-bow-${i ? 'r' : 'l'}`} pathLength={1} d={d} style={{ '--i': 9 } as React.CSSProperties} />)}
      {NODES.map(([x, y, r], i) => <circle key={i} className="nrtl-node" cx={x} cy={y} r={r} style={{ '--i': i } as React.CSSProperties} />)}
    </svg>
  );
}
