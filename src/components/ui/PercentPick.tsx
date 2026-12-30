const PARTS = [5, 10, 25, 50, 75, 100];

/** Buttons that fill in a part of an amount. "All" is the exact amount, the others are rounded down. */
export default function PercentPick({ base, value, onPick, decimals = 6, prefix = '', caption }: {
  base: number; value: string; onPick: (amount: string) => void; decimals?: number; prefix?: string; caption: string;
}) {
  const part = (p: number) => p === 100 ? String(base) : String(Math.floor(base * p / 100 * 10 ** decimals + 1e-6) / 10 ** decimals);
  return (
    <div>
      <p className="text-xs text-text-secondary mb-2 font-medium">{caption}</p>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {PARTS.map(p => {
          const amount = part(p), empty = !(Number(amount) > 0), on = !empty && value === amount;
          return (
            <button key={p} type="button" disabled={empty} aria-pressed={on} onClick={() => onPick(amount)}
              className={`min-h-[48px] min-w-0 px-1 py-1.5 rounded-xl border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${on ? 'bg-accent-primary/10 border-accent-primary' : 'bg-bg-secondary border-glass-border hover:border-accent-primary/50'}`}>
              <span className="block text-sm font-bold text-text-primary">{p === 100 ? 'All' : `${p}%`}</span>
              <span className="block text-xs text-text-secondary truncate">{prefix}{Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
