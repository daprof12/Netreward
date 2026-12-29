import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ChevronLeft, ExternalLink, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { supabase } from '@/lib/supabase';
import { useSystemStore } from '@/stores/useSystemStore';

export default function NrtTokenInfo() {
  usePageTitle('NRT Token Info');
  const navigate = useNavigate();

  const nrtUsdValue = useSystemStore(s => s.settings.nrtUsdValue);
  // Set in Admin > Token Config once the token has been created.
  const [mint, setMint] = useState('');

  useEffect(() => {
    supabase.from('kv_settings').select('value').eq('key', 'nrt_mint_address').maybeSingle()
      .then(({ data }) => setMint(typeof data?.value === 'string' ? data.value.replace(/"/g, '').trim() : ''));
  }, []);

  return (
    <motion.div
      className="space-y-6 pb-24 p-4 pt-8"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <div className="flex items-center gap-3">
        <button aria-label="Back" onClick={() => navigate(-1)} className="p-2 bg-bg-secondary rounded-full">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 className="text-xl font-bold">NetReward Token</h1>
          <p className="text-xs text-text-secondary">NRT • Solana SPL</p>
        </div>
      </div>

      <div className="glass p-6 rounded-3xl border border-glass-border flex flex-col items-center justify-center text-center space-y-2">
        <div className="w-16 h-16 rounded-full bg-accent-primary/20 flex items-center justify-center mb-2">
          <Zap size={32} className="text-accent-primary" />
        </div>
        <h2 className="text-3xl font-black">${nrtUsdValue.toLocaleString(undefined, { maximumFractionDigits: 7 })}</h2>
        <p className="text-xs text-text-secondary">NetReward platform rate, not a market price</p>
      </div>

      <div className="glass p-5 rounded-2xl border border-glass-border space-y-4">
        <h3 className="font-bold">On-Chain Info</h3>
        
        <div className="flex justify-between items-center text-sm border-b border-glass-border pb-3">
          <span className="text-text-secondary">Network</span>
          <span className="font-bold">Solana Mainnet</span>
        </div>
        <div className="flex justify-between items-center text-sm border-b border-glass-border pb-3">
          <span className="text-text-secondary">Standard</span>
          <span className="font-mono bg-bg-secondary px-2 py-0.5 rounded text-xs">Token-2022</span>
        </div>
        <div className="pt-2">
          <p className="text-xs text-text-secondary mb-2 block">Contract Address</p>
          {mint ? (
            <div className="flex items-center justify-between bg-bg-secondary p-3 rounded-xl border border-glass-border">
              <span className="font-mono text-xs text-text-primary break-all mr-4">{mint}</span>
              <a aria-label="Open in a new tab" href={`https://solscan.io/token/${encodeURIComponent(mint)}`} target="_blank" rel="noopener noreferrer" className="text-accent-primary shrink-0 hover:opacity-80">
                <ExternalLink size={14} />
              </a>
            </div>
          ) : (
            <p className="text-sm text-text-primary">Not launched yet. Any token sold as NRT today is not ours.</p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
