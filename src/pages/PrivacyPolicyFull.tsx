import { motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { PRIVACY, LEGAL_UPDATED } from '@/lib/legal';

export default function PrivacyPolicyFull() {
  usePageTitle('Privacy Policy');
  const navigate = useNavigate();

  return (
    <motion.div 
      className="min-h-screen bg-bg-primary pb-24"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <div className="sticky top-0 z-50 bg-bg-primary/80 backdrop-blur-lg border-b border-glass-border px-4 py-4 flex items-center justify-between">
        <button aria-label="Back" 
          onClick={() => navigate(-1)}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary hover:bg-glass-bg transition-colors"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold">Privacy Policy</h1>
        <div className="w-10" />
      </div>

      <div className="p-5 space-y-6 text-sm text-text-secondary">
        <div className="glass rounded-2xl p-5 border border-glass-border">
          {PRIVACY.map(([heading, text]) => (
            <div key={heading} className="mb-4 last:mb-0">
              <p className="font-semibold text-text-primary mb-2 text-base">{heading}</p>
              <p className="leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
        
        <p className="text-center text-xs opacity-50 mt-8">Last updated: {LEGAL_UPDATED}</p>
      </div>
    </motion.div>
  );
}
