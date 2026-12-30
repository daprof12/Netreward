import { formatNrt } from '@/lib/formatNrt';

/** An NRT amount, written as in the other apps: very small ones as 0.0₈89. */
export default function NrtAmount({ value, showSign = false, hideUnit = false }: { value: number | string | null | undefined; showSign?: boolean; hideUnit?: boolean }) {
  const r = formatNrt(value, { showSign });
  return (
    <span dir="ltr" title={r.type === 'plain' ? undefined : `${value} NRT`}>
      {r.type === 'plain' ? r.text : <>{r.prefix}<span aria-label={`${r.zeros} zeros`} style={{ fontSize: '0.6em', verticalAlign: 'sub', lineHeight: 1 }}>{r.zeros}</span>{r.suffix}</>}
      {!hideUnit && <span style={{ fontSize: '0.6em', marginInlineStart: 4, opacity: 0.9 }}>NRT</span>}
    </span>
  );
}
