import { TriangleAlert } from 'lucide-react';

/** Shown on settings that are saved but that no other part of the platform reads yet, so nobody relies on them. */
export default function NotEnforced({ what }: { what: string }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
      <TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
      <p className="text-sm leading-relaxed text-text-primary">
        <strong className="mr-2 inline-block rounded-md bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">Not applied yet</strong>
        You can save this, but {what}
      </p>
    </div>
  );
}
