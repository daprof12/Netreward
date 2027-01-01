import LanguageSwitch from '@/components/LanguageSwitch';
import { ChooseScene, EarnScene, UseScene } from '@/components/onboarding/Scenes';
import { useEffect, useState } from 'react';
import { rememberPage } from '@/lib/returnTo';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Button } from '@/components/ui/Button';

const slides = [
  { title: 'Earn from what you already use', description: 'Games, apps, streaming, your internet. When a provider runs a campaign, you earn NRT for using it as you do every day.', Scene: EarnScene },
  { title: 'You decide what counts', description: 'Only campaigns you join count. The provider reports how much you used and for how long, never what you watched, wrote or visited. Leave at any time.', Scene: ChooseScene },
  { title: 'Use your NRT', description: 'Pay for services and subscriptions, trade it with other people, or withdraw it to your bank.', Scene: UseScene },
];
/** The old step leaves to one side while the new one comes in from the other. */
const picture = {
  from: (way: number) => ({ opacity: 0, x: way * 90, scale: 0.9 }),
  here: { opacity: 1, x: 0, scale: 1, transition: { type: 'spring' as const, stiffness: 220, damping: 26, opacity: { duration: 0.25 } } },
  away: (way: number) => ({ opacity: 0, x: way * -90, scale: 0.9, transition: { duration: 0.22, ease: 'easeIn' as const } }),
};
const words = {
  from: (way: number) => ({ opacity: 0, x: way * 32 }),
  here: (late: number) => ({ opacity: 1, x: 0, transition: { type: 'spring' as const, stiffness: 240, damping: 28, delay: 0.1 + late } }),
  away: (way: number) => ({ opacity: 0, x: way * -24, transition: { duration: 0.12 } }),
};
/** In Arabic the next step comes from the left. */
const side = () => (document.documentElement.dir === 'rtl' ? -1 : 1);

export default function Onboarding() {
  usePageTitle('Welcome');
  const [[index, way], setSlide] = useState([0, 1]), navigate = useNavigate(), { pathname, search, hash } = useLocation(), user = useAuthStore((s) => s.user);
  const last = index === slides.length - 1, { title, description, Scene } = slides[index];
  const [signingUp, setSigningUp] = useState(false);
  const finish = () => useAuthStore.getState().setHasOnboarded(true);
  /** A link somebody opened still leads to its page after signing up. */
  const signUp = () => {
    if (user) return finish();
    if (pathname !== '/login') rememberPage(pathname + search + hash);
    setSigningUp(true);
    navigate('/login?tab=register', { replace: true });
  };
  // Leave only once the address has changed. Earlier, the app would send the person to the Login tab.
  useEffect(() => { if (signingUp && pathname === '/login') useAuthStore.getState().setHasOnboarded(true); }, [signingUp, pathname]);
  const go = (to: number) => { if (to >= 0 && to < slides.length && to !== index) setSlide([to, (to > index ? 1 : -1) * side()]); };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      go(index + (e.key === 'ArrowRight' ? 1 : -1) * side());
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  });

  return (
    <div className="min-h-dvh bg-bg-primary text-text-primary flex flex-col relative overflow-hidden">
      <div className="absolute -top-1/4 -end-1/4 w-2/3 h-2/3 rounded-full bg-accent-primary/10 blur-[120px] pointer-events-none" />
      <div className="flex justify-between p-4 z-10 min-h-19">
        {index > 0 ? <button onClick={() => go(index - 1)} className="btn text-text-secondary">Back</button> : <LanguageSwitch />}
        {!last && <button onClick={finish} className="btn text-text-secondary">Skip</button>}
      </div>
      <motion.main className="flex-1 z-10 w-full max-w-5xl mx-auto flex flex-col lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:pb-16 px-6 touch-pan-y"
        onPanEnd={(_, d) => { if (Math.abs(d.offset.x) > 60 && Math.abs(d.offset.x) > Math.abs(d.offset.y)) go(index + (d.offset.x < 0 ? 1 : -1) * side()); }}>
        <div className="flex-1 grid place-items-center min-h-0">
          <AnimatePresence custom={way} initial={false}>
            <motion.div key={index} custom={way} variants={picture} initial="from" animate="here" exit="away"
              className="[grid-area:1/1] w-full max-w-sm lg:max-w-lg h-[min(36dvh-2.5rem,300px)] [@media(max-height:620px)]:h-[24dvh] lg:h-[min(60dvh,420px)]">
              <Scene />
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="w-full max-w-sm mx-auto lg:mx-0 pt-2 pb-6 lg:p-0 flex flex-col text-center lg:text-start">
          <div aria-live="polite" className="grid items-start min-h-46 lg:min-h-44">
            <AnimatePresence custom={way} initial={false}>
              <motion.div key={index} custom={way} variants={{ away: words.away }} exit="away" className="[grid-area:1/1]">
                <motion.h1 initial={words.from(way)} animate={words.here(0)} className="text-3xl [@media(max-height:620px)]:text-2xl lg:text-4xl font-bold tracking-tight mb-3 text-balance">{title}</motion.h1>
                <motion.p initial={words.from(way)} animate={words.here(0.07)} className="text-text-secondary text-base leading-relaxed text-pretty">{description}</motion.p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex justify-center lg:justify-start lg:-ms-1.5 my-1" role="group" aria-label={`Step ${index + 1} of ${slides.length}`}>
            {slides.map((s, i) => (
              <button key={s.title} type="button" onClick={() => go(i)} aria-label={`Go to step ${i + 1}`} aria-current={i === index ? 'step' : undefined} className="h-11 px-1.5 grid place-items-center">
                <span className={`h-2 rounded-full transition-all duration-500 ease-[cubic-bezier(.34,1.3,.64,1)] ${i === index ? 'w-7 bg-accent-primary' : 'w-2 bg-text-secondary/40'}`} />
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3 [@media(min-height:640px)]:min-h-27 justify-start">
            {last ? <>
              <Button onClick={signUp} className="w-full">Create a free account</Button>
              <Button variant="secondary" onClick={finish} className="w-full">Login</Button>
            </> : <Button onClick={() => go(index + 1)} className="w-full"><span>Next</span> <ArrowRight size={20} /></Button>}
          </div>
        </div>
      </motion.main>
    </div>
  );
}
