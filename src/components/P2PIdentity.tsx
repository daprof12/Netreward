import { useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

/** Shown to people who cannot post an offer or sell yet. The database refuses them too. */
export default function P2PIdentity({ pending }: { pending: boolean }) {
  const navigate = useNavigate();
  return (
    <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
      <div className="flex items-center gap-2 text-amber-500">
        <ShieldAlert size={18} />
        <p className="text-sm font-bold">{pending ? 'Your identity check is being reviewed' : 'Identity check needed'}</p>
      </div>
      <p className="text-xs text-text-secondary leading-relaxed">
        {pending ? 'You can post offers and sell NRT as soon as it is approved.' : 'Only people with an approved identity check can post offers or sell NRT. It protects both sides of a trade.'}
      </p>
      {!pending && (
        <button onClick={() => navigate('/settings/kyc')} className="text-xs font-bold text-amber-500 underline underline-offset-4">
          Start the identity check
        </button>
      )}
    </div>
  );
}
