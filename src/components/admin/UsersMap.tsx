import { useState } from 'react';
import { COUNTRIES, MAP_HEIGHT, MAP_WIDTH } from '@/lib/worldMap';
import { countryName } from '@/lib/countryName';

// One hue, step by step: light means few in the light theme, dark means few in the dark theme.
const FILL = ['fill-emerald-200 dark:fill-emerald-900', 'fill-emerald-400 dark:fill-emerald-600', 'fill-emerald-600 dark:fill-emerald-300', 'fill-emerald-800 dark:fill-emerald-50'];
const SWATCH = ['bg-emerald-200 dark:bg-emerald-900', 'bg-emerald-400 dark:bg-emerald-600', 'bg-emerald-600 dark:bg-emerald-300', 'bg-emerald-800 dark:bg-emerald-50'];

/** Where each colour starts: 1, 10, 100, 1,000 in a big platform, closer together in a small one. */
function steps(max: number) {
  if (max <= 4) return Array.from({ length: Math.max(max, 1) }, (_, i) => i + 1);
  const base = Math.max(2, Math.ceil(max ** 0.25));
  return [1, base, base ** 2, base ** 3].filter(s => s <= max);
}

interface Props { countries: { code: string | null; users: number }[]; selected: string; onSelect: (code: string) => void }

/** World map of users per country. Picking a country filters the dashboard, picking it again shows all of them. */
export default function UsersMap({ countries, selected, onSelect }: Props) {
  const [hover, setHover] = useState<{ code: string; x: number; y: number; width: number } | null>(null);
  const known = countries.filter((c): c is { code: string; users: number } => !!c.code).map(c => ({ ...c, users: Number(c.users) }));
  const users = new Map(known.map(c => [c.code, c.users]));
  const total = known.reduce((s, c) => s + c.users, 0);
  const missing = countries.reduce((s, c) => s + (c.code ? 0 : Number(c.users)), 0);
  const starts = steps(Math.max(0, ...known.map(c => c.users)));
  const level = (n: number) => starts.reduce((l, s, i) => (n >= s ? i : l), 0);
  const people = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'user' : 'users'}`;
  const pick = (code: string) => onSelect(selected === code ? 'Global' : code);
  const move = (code: string) => (e: React.PointerEvent) => {
    const box = e.currentTarget.closest('[data-map]')!.getBoundingClientRect();
    setHover({ code, x: e.clientX - box.left, y: e.clientY - box.top, width: box.width });
  };
  const shape = (code: string) => {
    const n = users.get(code) || 0;
    return {
      className: `${n ? `${FILL[level(n)]} cursor-pointer hover:opacity-80` : 'fill-black/10 dark:fill-white/10'} ${selected === code ? 'stroke-text-primary' : 'stroke-bg-card'}`,
      strokeWidth: selected === code ? 1.5 : 0.5, vectorEffect: 'non-scaling-stroke' as const, onPointerMove: move(code), onClick: n ? () => pick(code) : undefined,
    };
  };
  // Selected last, so its outline is not covered by a neighbour
  const codes = Object.keys(COUNTRIES).sort((a, b) => Number(a === selected) - Number(b === selected));

  return (
    <div>
      <div data-map className="relative" onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="w-full h-auto block" role="img" aria-label={`World map: ${people(total)} in ${known.length} ${known.length === 1 ? 'country' : 'countries'}. The list below has the numbers.`}>
          {codes.map(code => <path key={code} d={COUNTRIES[code][0]} {...shape(code)} />)}
          {/* Places too small to see get a dot when somebody lives there */}
          {codes.filter(code => COUNTRIES[code][3] && users.get(code)).map(code => <circle key={code} cx={COUNTRIES[code][1]} cy={COUNTRIES[code][2]} r={4.5} {...shape(code)} />)}
        </svg>
        {hover && (
          <div className="absolute z-10 pointer-events-none px-3 py-2 rounded-xl border border-glass-border bg-bg-card shadow-lg text-xs whitespace-nowrap"
            style={{ left: hover.x, top: hover.y, transform: `translate(${hover.x < 90 ? '0' : hover.x > hover.width - 90 ? '-100%' : '-50%'}, calc(-100% - 12px))` }}>
            <b className="block">{countryName(hover.code)}</b>
            <span className="text-text-secondary">{users.get(hover.code) ? `${people(users.get(hover.code)!)}, ${Math.round((users.get(hover.code)! / total) * 100)}%` : 'No users yet'}</span>
          </div>
        )}
      </div>

      {known.length > 0 ? (
        <>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-text-secondary" aria-label="Colours">
            {starts.map((s, i) => {
              const end = i + 1 < starts.length ? starts[i + 1] - 1 : null;
              return <li key={s} className="flex items-center gap-1.5"><span className={`w-3 h-3 rounded-sm ${SWATCH[i]}`} />{end === null ? `${s.toLocaleString()} or more` : end === s ? s : `${s.toLocaleString()} to ${end.toLocaleString()}`}</li>;
            })}
          </ul>
          <ul className="grid sm:grid-cols-2 gap-x-6 mt-3 max-h-48 overflow-y-auto relative">
            {known.map(c => (
              <li key={c.code}>
                <button onClick={() => pick(c.code)} aria-pressed={selected === c.code} className={`w-full min-h-11 flex justify-between items-center gap-3 px-3 rounded-lg text-sm text-left hover:bg-bg-secondary ${selected === c.code ? 'bg-bg-secondary font-bold' : ''}`}>
                  <span className="truncate">{countryName(c.code)}</span>
                  <span className="whitespace-nowrap"><b className="tabular-nums">{c.users.toLocaleString()}</b> <span className="text-xs text-text-secondary">{Math.round((c.users / total) * 100)}%</span></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="text-sm text-text-secondary text-center mt-3">No user has a country yet</p>}
      <p className="flex flex-wrap justify-between gap-x-4 text-xs text-text-secondary mt-3">
        <span>{missing > 0 && `${people(missing)} without a country`}</span>
        <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer" className="inline-block py-3.5 hover:underline">Map: mledoze/countries (ODbL)</a>
      </p>
    </div>
  );
}
