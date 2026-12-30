import LanguageSwitch from '@/components/LanguageSwitch';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Eye, Handshake, Wallet } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Button } from '@/components/ui/Button';

const slides = [
  { title: 'Earn from what you already use', description: 'Games, apps, streaming, your internet. When a provider runs a campaign, you earn NRT for using it as you do every day.', icon: Handshake },
  { title: 'You decide what counts', description: 'Only campaigns you join count. The provider reports how much you used and for how long, never what you watched, wrote or visited. Leave at any time.', icon: Eye },
  { title: 'Use your NRT', description: 'Pay for services and subscriptions, trade it with other people, or withdraw it to your bank.', icon: Wallet },
];

export default function Onboarding() {
  usePageTitle('Welcome');
  const [[index, way], setSlide] = useState([0, 1]);
  const finish = () => useAuthStore.getState().setHasOnboarded(true);
  const go = (to: number) => (to >= slides.length ? finish() : to >= 0 && setSlide([to, to > index ? 1 : -1]));
  const { title, description, icon: Icon } = slides[index];

  return (
    <div className="min-h-dvh bg-bg-primary text-text-primary flex flex-col relative overflow-hidden">
      <div className="absolute -top-1/4 -end-1/4 w-2/3 h-2/3 rounded-full bg-accent-primary/10 blur-[120px] pointer-events-none" />
      <div className="flex justify-between p-4 z-10 min-h-19">
        {index > 0 ? <button onClick={() => go(index - 1)} className="btn text-text-secondary">Back</button> : <LanguageSwitch />}
        {index < slides.length - 1 && <button onClick={finish} className="btn text-text-secondary">Skip</button>}
      </div>
      <main className="flex-1 flex flex-col justify-center items-center px-6 text-center z-10" aria-live="polite">
        <AnimatePresence mode="wait" custom={way} initial={false}>
          <motion.div key={index} custom={way}
            initial={{ opacity: 0, x: way * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: way * -40 }} transition={{ duration: 0.22, ease: 'easeOut' }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} dragSnapToOrigin
            onDragEnd={(_, d) => { if (d.offset.x < -60) go(index + 1); else if (d.offset.x > 60) go(index - 1); }}
            className="flex flex-col items-center max-w-sm touch-pan-y cursor-grab active:cursor-grabbing">
            <div className="w-28 h-28 mb-8 rounded-3xl bg-bg-card border border-glass-border shadow-xl flex items-center justify-center">
              <Icon size={52} className="text-accent-primary" aria-hidden />
            </div>
            <h1 className="text-3xl font-bold tracking-tight mb-4 text-balance">{title}</h1>
            <p className="text-text-secondary text-base leading-relaxed text-pretty">{description}</p>
          </motion.div>
        </AnimatePresence>
      </main>
      <div className="p-8 pb-12 z-10 flex flex-col items-center gap-8">
        <div className="flex gap-2" role="img" aria-label={`Step ${index + 1} of ${slides.length}`}>
          {slides.map((s, i) => <span key={s.title} className={`h-2 rounded-full transition-all duration-300 ${i === index ? 'w-8 bg-accent-primary' : 'w-2 bg-text-secondary/30'}`} />)}
        </div>
        <Button onClick={() => go(index + 1)} className="w-full max-w-sm">
          {index === slides.length - 1 ? 'Get started' : 'Next'} <ArrowRight size={20} />
        </Button>
      </div>
    </div>
  );
}
