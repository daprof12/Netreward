import { useWallet } from '@/hooks/useWallet';
import { pressOnKey } from '@/lib/pressOnKey';
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, Globe, Smartphone, Play, Image as ImageIcon, CheckCircle2, Loader2, ArrowRight, ChevronDown, Lock, ShieldCheck, Copy, Check, Gamepad2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSpStore, type SpService } from '@/stores/useSpStore';
import { useToastStore } from '@/stores/useToastStore';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';

import { SERVICE_CATEGORIES } from '@/lib/platformConstants';

import { useFormStore } from '@/stores/useFormStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useWalletStore } from '@/stores/useWalletStore';
import { TopUpModal } from '@/components/ui/TopUpModal';

export default function CreateService() {
  usePageTitle('Create Service');
  const navigate = useNavigate();
  const { addService } = useSpStore();
  const { showToast } = useToastStore();
  
  const { drafts, updateServiceDraft, clearServiceDraft } = useFormStore();
  const draft = drafts.service;

  useWallet(); // loads the balance shown below
  const { balanceNRT } = useWalletStore();
  const [showTopUpModal, setShowTopUpModal] = useState(false);

  useEffect(() => {
    clearServiceDraft();
  }, [clearServiceDraft]);

  const [step, setStep] = useState<'form' | 'verifying' | 'success'>('form');

  // Derived state from draft
  const name = draft.name;
  const description = draft.description;
  const category = draft.category;
  const webUrl = draft.webUrl;
  const androidUrl = draft.androidUrl;
  const iosUrl = draft.iosUrl;
  const logoPreview = draft.logoPreview;

  const setName = (val: string) => updateServiceDraft({ name: val });
  const setDescription = (val: string) => updateServiceDraft({ description: val });
  const setCategory = (val: string) => updateServiceDraft({ category: val });
  const setWebUrl = (val: string) => updateServiceDraft({ webUrl: val });
  const setAndroidUrl = (val: string) => updateServiceDraft({ androidUrl: val });
  const setIosUrl = (val: string) => updateServiceDraft({ iosUrl: val });
  const setLogoPreview = (val: string | null) => updateServiceDraft({ logoPreview: val });

  // Gaming platform URLs (only when category is Gaming)
  const playstationUrl = draft.playstationUrl || '';
  const xboxUrl = draft.xboxUrl || '';
  const steamUrl = draft.steamUrl || '';
  const oculusUrl = draft.oculusUrl || '';
  const nintendoUrl = draft.nintendoUrl || '';
  const setPlaystationUrl = (val: string) => updateServiceDraft({ playstationUrl: val });
  const setXboxUrl = (val: string) => updateServiceDraft({ xboxUrl: val });
  const setSteamUrl = (val: string) => updateServiceDraft({ steamUrl: val });
  const setOculusUrl = (val: string) => updateServiceDraft({ oculusUrl: val });
  const setNintendoUrl = (val: string) => updateServiceDraft({ nintendoUrl: val });

  const isGaming = category.toLowerCase() === 'gaming';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  
  const [credentials, setCredentials] = useState<{apiKey: string} | null>(null);

  const hasAnyPlatformUrl = webUrl.trim() || androidUrl.trim() || iosUrl.trim() ||
    (isGaming && (playstationUrl.trim() || xboxUrl.trim() || steamUrl.trim() || oculusUrl.trim() || nintendoUrl.trim()));
  const canContinue = name.trim().length > 0 && hasAnyPlatformUrl;

  const handleContinue = () => {
    if (!canContinue) return;
    setStep('verifying');

    // Simulate integration verification
    setTimeout(async () => {
      const generatedApiKey = 'nr_live_' + crypto.randomUUID().replace(/-/g, '').slice(0, 24);
      
      setCredentials({ apiKey: generatedApiKey });

      try {
        await addService({
          name,
          description,
          category,
          webUrl,
          androidUrl,
          iosUrl,
          logoUrl: logoPreview || undefined,
          apiKey: generatedApiKey,
          ...(isGaming && {
            playstationUrl: playstationUrl || undefined,
            xboxUrl: xboxUrl || undefined,
            steamUrl: steamUrl || undefined,
            oculusUrl: oculusUrl || undefined,
            nintendoUrl: nintendoUrl || undefined,
          }),
        });
        setStep('success');
      } catch (err: any) {
        showToast(err.message || 'Failed to create service', 'danger');
        setStep('form');
      }
    }, 4500);
  };

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const CopyButton = ({ text, id }: { text: string, id: string }) => (
    <button onClick={() => handleCopy(text, id)} className="text-accent-primary transition-all duration-300 shrink-0">
      <AnimatePresence mode="wait">
        {copiedId === id ? (
          <motion.div
            key="check"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="flex items-center gap-1 text-[8px] font-bold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded-full"
          >
            <Check size={8} strokeWidth={3} /> Copied
          </motion.div>
        ) : (
          <motion.div
            key="copy"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Copy size={14} />
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  );

  const handleFinish = () => {
    showToast('Service submitted. An admin will review it.', 'success');
    clearServiceDraft();
    if (balanceNRT === 0) {
      setShowTopUpModal(true);
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-bg-primary/80 backdrop-blur-lg border-b border-glass-border px-4 py-4 flex items-center justify-between">
        <button aria-label="Back"
          onClick={() => navigate(-1)}
          disabled={step === 'verifying'}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary hover:bg-glass-bg transition-colors disabled:opacity-50"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold">New Service</h1>
        <div className="w-10" />
      </div>

      <AnimatePresence mode="wait">
        {step === 'form' && (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 space-y-6"
          >
            {/* Logo Upload */}
            <div className="flex flex-col items-center">
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (e) => setLogoPreview(e.target?.result as string);
                    reader.readAsDataURL(file);
                  }
                }}
              />
              <div role="button" tabIndex={0} onKeyDown={pressOnKey}
                onClick={() => fileInputRef.current?.click()}
                className="w-24 h-24 rounded-3xl bg-bg-secondary border-2 border-dashed border-glass-border flex flex-col items-center justify-center text-text-secondary hover:text-accent-primary hover:border-accent-primary transition-colors cursor-pointer mb-2 overflow-hidden relative"
              >
                {logoPreview ? (
                  <img src={logoPreview} alt="Logo Preview" className="w-full h-full object-cover" />
                ) : (
                  <>
                    <ImageIcon size={28} className="mb-1" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">Logo</span>
                  </>
                )}
              </div>
            </div>

            {/* Basic Info */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Service Name</label>
                <input aria-label="Service Name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Netflix, Spotify"
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Description</label>
                <textarea aria-label="Description"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Briefly describe your service..."
                  rows={2}
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-primary resize-none"
                />
              </div>

              <div className="relative">
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Category</label>
                <button
                  type="button"
                  onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-primary flex items-center justify-between"
                >
                  {category}
                  <ChevronDown size={18} className="text-text-secondary" />
                </button>
                <AnimatePresence>
                  {showCategoryDropdown && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute z-10 w-full mt-2 bg-bg-primary border border-glass-border rounded-xl shadow-2xl max-h-60 overflow-y-auto"
                    >
                      {SERVICE_CATEGORIES.map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => { setCategory(cat); setShowCategoryDropdown(false); }}
                          className={`w-full text-left px-4 py-3 hover:bg-bg-secondary transition-colors ${category === cat ? 'text-accent-primary font-bold bg-accent-primary/5' : 'text-text-primary'}`}
                        >
                          {cat}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Platform URLs */}
            <div className="space-y-6 pt-4 border-t border-glass-border">
              <div>
                <h3 className="text-sm font-bold text-text-primary mb-1">Platform URLs</h3>
                <p className="text-xs text-text-secondary">URLs are used for tracking when users visit your platform or launch your app.</p>
              </div>

              {/* Web */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Globe size={14} className="text-accent-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Web Platform</span>
                </div>
                <div className="pl-4 border-l border-glass-border">
                  <input
                    type="url"
                    value={webUrl}
                    onChange={e => setWebUrl(e.target.value)}
                    placeholder="Web App URL (https://...)"
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              </div>

              {/* Android */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Smartphone size={14} className="text-[#3DDC84]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Android Platform</span>
                </div>
                <div className="pl-4 border-l border-glass-border">
                  <input
                    type="url"
                    value={androidUrl}
                    onChange={e => setAndroidUrl(e.target.value)}
                    placeholder="Play Store or App URL"
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#3DDC84]"
                  />
                </div>
              </div>

              {/* iOS */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Play size={14} className="text-[#007AFF]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">iOS Platform</span>
                </div>
                <div className="pl-4 border-l border-glass-border">
                  <input
                    type="url"
                    value={iosUrl}
                    onChange={e => setIosUrl(e.target.value)}
                    placeholder="App Store or App URL"
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#007AFF]"
                  />
                </div>
              </div>
            </div>

            {/* Gaming Console/Platform URLs — only shown when category is Gaming */}
            {isGaming && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-6 pt-4 border-t border-glass-border"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Gamepad2 size={16} className="text-accent-primary" />
                    <h3 className="text-sm font-bold text-text-primary">Console & Platform Store URLs</h3>
                  </div>
                  <p className="text-xs text-text-secondary">Enter the store listing URL for each platform where your game is available.</p>
                </div>

                {/* PlayStation */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <PlatformLogoCircle platform="playstation" size={22} iconSize={10} />
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">PlayStation Store</span>
                  </div>
                  <div className="pl-4 border-l-2" style={{ borderColor: '#003791' }}>
                    <input
                      type="url"
                      value={playstationUrl}
                      onChange={e => setPlaystationUrl(e.target.value)}
                      placeholder="https://store.playstation.com/..."
                      className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#003791]"
                    />
                  </div>
                </div>

                {/* Xbox */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <PlatformLogoCircle platform="xbox" size={22} iconSize={10} />
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Xbox / Microsoft Store</span>
                  </div>
                  <div className="pl-4 border-l-2" style={{ borderColor: '#107C10' }}>
                    <input
                      type="url"
                      value={xboxUrl}
                      onChange={e => setXboxUrl(e.target.value)}
                      placeholder="https://www.xbox.com/games/..."
                      className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#107C10]"
                    />
                  </div>
                </div>

                {/* Steam */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <PlatformLogoCircle platform="steam" size={22} iconSize={10} />
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Steam Store</span>
                  </div>
                  <div className="pl-4 border-l-2" style={{ borderColor: '#1B2838' }}>
                    <input
                      type="url"
                      value={steamUrl}
                      onChange={e => setSteamUrl(e.target.value)}
                      placeholder="https://store.steampowered.com/app/..."
                      className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#1B2838]"
                    />
                  </div>
                </div>

                {/* Oculus / Meta Quest */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <PlatformLogoCircle platform="oculus_vr" size={22} iconSize={10} />
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Meta Quest / Oculus</span>
                  </div>
                  <div className="pl-4 border-l-2" style={{ borderColor: '#8B5CF6' }}>
                    <input
                      type="url"
                      value={oculusUrl}
                      onChange={e => setOculusUrl(e.target.value)}
                      placeholder="https://www.meta.com/experiences/..."
                      className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                </div>

                {/* Nintendo eShop */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <PlatformLogoCircle platform="nintendo_switch" size={22} iconSize={10} />
                    <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Nintendo eShop</span>
                  </div>
                  <div className="pl-4 border-l-2" style={{ borderColor: '#E60012' }}>
                    <input
                      type="url"
                      value={nintendoUrl}
                      onChange={e => setNintendoUrl(e.target.value)}
                      placeholder="https://www.nintendo.com/store/..."
                      className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#E60012]"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            <button
              onClick={handleContinue}
              disabled={!canContinue}
              className={`w-full py-4 mt-8 font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all ${canContinue
                  ? 'bg-accent-primary text-primary-foreground shadow-accent-primary/20 active:scale-[0.98]'
                  : 'bg-bg-secondary text-text-secondary cursor-not-allowed opacity-50'
                }`}
            >
              Continue & Verify <ArrowRight size={18} />
            </button>
          </motion.div>
        )}

        {step === 'verifying' && (
          <motion.div
            key="verifying"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex flex-col items-center justify-center pt-24 px-6 text-center space-y-6"
          >
            <div className="relative">
              <div className="w-24 h-24 rounded-full border-4 border-bg-secondary flex items-center justify-center">
                <Loader2 size={40} className="text-accent-primary animate-spin" />
              </div>
              <div className="absolute inset-0 rounded-full border-t-4 border-accent-primary animate-spin" style={{ animationDuration: '2s' }} />
            </div>
            <div>
              <h2 className="text-2xl font-bold mb-2">Registering Service</h2>
              <p className="text-text-secondary">Setting up your service and generating your API key...</p>
            </div>

            <div className="w-full glass rounded-xl border border-glass-border p-4 space-y-3 mt-8">
              {[
                {text: 'Validating platform URLs...', done: true},
                {text: 'Generating API key...', done: true},
                {text: 'Submitting for review...', done: false},
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-3 text-sm text-left">
                  {item.done ? <CheckCircle2 size={14} className="text-green-500" /> : <Loader2 size={14} className="text-text-secondary animate-spin" />}
                  <span className={item.done ? 'text-text-primary' : 'text-text-secondary'}>{item.text}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {step === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center pt-12 px-6 text-center space-y-6"
          >
            <div className="w-20 h-20 rounded-full bg-green-500/10 border-4 border-green-500/20 flex items-center justify-center">
              <CheckCircle2 size={40} className="text-green-500" />
            </div>
            
            <div className="space-y-1">
              <h2 className="text-2xl font-bold">Registration Complete</h2>
              <p className="text-sm text-text-secondary">An admin will review your service. Once it is approved you can launch campaigns. To report usage, open Edit Service and create a signing secret.</p>
            </div>

            {/* Credentials Card */}
            {credentials && (
              <div className="w-full space-y-4 pt-4">
                <div className="glass rounded-2xl border border-glass-border p-5 space-y-4 text-left relative overflow-hidden bg-bg-secondary/50">
                  <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                    <Lock size={100} />
                  </div>
                  
                  <div className="space-y-4 relative z-10">
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-[10px] font-bold text-text-secondary uppercase tracking-widest">API Key</label>
                        <CopyButton text={credentials.apiKey} id="api-key" />
                      </div>
                      <div className="bg-bg-primary/50 border border-glass-border rounded-lg px-3 py-2 text-[11px] font-mono text-text-primary break-all">
                        {credentials.apiKey}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-accent-primary/5 border border-accent-primary/20 rounded-xl flex items-start gap-3 text-left">
                  <ShieldCheck size={20} className="text-accent-primary shrink-0" />
                  <p className="text-[10px] text-text-secondary leading-relaxed">
                    This key names your service in usage reports and payment checkout. You can view it later from your Service Settings.
                  </p>
                </div>
              </div>
            )}

            <button
              onClick={handleFinish}
              className="w-full py-4 mt-4 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 active:scale-[0.98] transition-all"
            >
              Finish & Exit
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <TopUpModal 
        isOpen={showTopUpModal}
        onClose={() => setShowTopUpModal(false)}
        onSkip={() => {
          setShowTopUpModal(false);
          navigate(-1);
        }}
      />
    </div>
  );
}
