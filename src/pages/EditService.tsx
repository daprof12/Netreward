import { pressOnKey } from '@/lib/pressOnKey';
import { confirmAction } from '@/lib/confirm';
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, Globe, Smartphone, Play, Image as ImageIcon, Loader2, ChevronDown, Save, Copy, Check, Gamepad2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSpStore, type SpService } from '@/stores/useSpStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { PlatformLogoCircle } from '@/components/ui/PlatformLogos';

import UsageReportingCard from '@/components/UsageReportingCard';
import MerchantWebhookCard from '@/components/MerchantWebhookCard';
import { SERVICE_CATEGORIES } from '@/lib/platformConstants';

export default function EditService() {
  usePageTitle('Edit Service');
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const { services, updateService, replaceServiceKey, isLoading: isStoreLoading } = useSpStore();
  const { showToast } = useToastStore();
  
  const [isSaving, setIsSaving] = useState(false);
  const [isReplacingKey, setIsReplacingKey] = useState(false);
  const loadedId = useRef<string | undefined>(undefined);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(SERVICE_CATEGORIES[0]);
  const [webUrl, setWebUrl] = useState('');
  const [androidUrl, setAndroidUrl] = useState('');
  const [iosUrl, setIosUrl] = useState('');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  
  // Gaming platform URLs
  const [playstationUrl, setPlaystationUrl] = useState('');
  const [xboxUrl, setXboxUrl] = useState('');
  const [steamUrl, setSteamUrl] = useState('');
  const [oculusUrl, setOculusUrl] = useState('');
  const [nintendoUrl, setNintendoUrl] = useState('');

  const [apiKey, setApiKey] = useState('');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const service = services.find(s => s.id === serviceId);
    if (service) {
      setApiKey(service.apiKey || '');
      if (loadedId.current === serviceId) return; // keep unsaved edits
      loadedId.current = serviceId;
      setName(service.name);
      setDescription(service.description || '');
      setCategory(service.category);
      setWebUrl(service.webUrl || '');
      setAndroidUrl(service.androidUrl || '');
      setIosUrl(service.iosUrl || '');
      setLogoPreview(service.logoUrl || null);
      setPlaystationUrl(service.playstationUrl || '');
      setXboxUrl(service.xboxUrl || '');
      setSteamUrl(service.steamUrl || '');
      setOculusUrl(service.oculusUrl || '');
      setNintendoUrl(service.nintendoUrl || '');
    } else if (!isStoreLoading) {
      showToast('Service not found', 'danger');
      navigate('/campaigns?tab=services');
    }
  }, [serviceId, services, isStoreLoading, navigate, showToast]);

  const isGaming = category.toLowerCase() === 'gaming';
  const hasAnyPlatformUrl = webUrl.trim() || androidUrl.trim() || iosUrl.trim() ||
    (isGaming && (playstationUrl.trim() || xboxUrl.trim() || steamUrl.trim() || oculusUrl.trim() || nintendoUrl.trim()));
  const canContinue = name.trim().length > 0 && hasAnyPlatformUrl;

  const handleReplaceKey = async () => {
    if (!serviceId || !(await confirmAction({ title: 'Create a new API key?', message: 'Any key you use now stops working right away, so update every app and website that uses it.', confirmLabel: 'Create key', danger: true }))) return;
    setIsReplacingKey(true);
    try {
      setApiKey(await replaceServiceKey(serviceId));
      showToast('New API key created', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not replace the key', 'danger');
    } finally {
      setIsReplacingKey(false);
    }
  };

  const handleSave = async () => {
    if (!canContinue || !serviceId) return;
    setIsSaving(true);
    
    try {
      await updateService(serviceId, {
        name,
        description,
        category,
        webUrl,
        androidUrl,
        iosUrl,
        logoUrl: logoPreview || undefined,
        ...(isGaming && {
          playstationUrl: playstationUrl || undefined,
          xboxUrl: xboxUrl || undefined,
          steamUrl: steamUrl || undefined,
          oculusUrl: oculusUrl || undefined,
          nintendoUrl: nintendoUrl || undefined,
        }),
      });
      showToast('Service updated successfully', 'success');
      navigate('/campaigns?tab=services');
    } catch (err: any) {
      showToast(err.message || 'Failed to update service', 'danger');
    } finally {
      setIsSaving(false);
    }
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

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-bg-primary/80 backdrop-blur-lg border-b border-glass-border px-4 py-4 flex items-center justify-between">
        <button aria-label="Back"
          onClick={() => navigate(-1)}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary hover:bg-glass-bg transition-colors"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold">Edit Service</h1>
        <button
          onClick={handleSave}
          disabled={!canContinue || isSaving}
          className="flex items-center gap-1.5 px-4 py-2 bg-accent-primary text-primary-foreground rounded-lg font-bold text-sm disabled:opacity-50 active:scale-95 transition-all"
        >
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Save
        </button>
      </div>

      <div className="p-4 space-y-6">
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

        {/* API Key (View Only) */}
        <div className="space-y-4 pt-4 border-t border-glass-border">
          <div>
            <h3 className="text-sm font-bold text-text-primary mb-1">API Key</h3>
            <p className="text-xs text-text-secondary font-medium">Names your service in usage reports and payment checkout.</p>
          </div>

          <div className="glass rounded-2xl border border-glass-border p-5 text-left relative overflow-hidden bg-bg-secondary/30">
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-[10px] font-bold text-text-secondary uppercase tracking-widest">API Key</label>
              <CopyButton text={apiKey} id="api-key" />
            </div>
            <div className="bg-bg-primary/50 border border-glass-border rounded-lg px-3 py-2 text-[11px] font-mono text-text-primary break-all">
              {apiKey || 'No key yet'}
            </div>
            <button type="button" onClick={handleReplaceKey} disabled={isReplacingKey} className="mt-3 text-xs font-bold text-accent-primary disabled:opacity-50">
              {isReplacingKey ? 'Replacing…' : 'Replace key'}
            </button>
          </div>
        </div>

        {serviceId && <MerchantWebhookCard kind="service" id={serviceId} />}

        {serviceId && <UsageReportingCard kind="service" id={serviceId} />}

        {/* Platform URLs */}
        <div className="space-y-6 pt-4 border-t border-glass-border">
          <div>
            <h3 className="text-sm font-bold text-text-primary mb-1">Platform URLs</h3>
            <p className="text-xs text-text-secondary">URLs used for tracking when users visit your platform.</p>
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

        {/* Gaming Console/Platform URLs */}
        {isGaming && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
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
                <input type="url" value={playstationUrl} onChange={e => setPlaystationUrl(e.target.value)} placeholder="https://store.playstation.com/..." className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#003791]" />
              </div>
            </div>

            {/* Xbox */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <PlatformLogoCircle platform="xbox" size={22} iconSize={10} />
                <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Xbox / Microsoft Store</span>
              </div>
              <div className="pl-4 border-l-2" style={{ borderColor: '#107C10' }}>
                <input type="url" value={xboxUrl} onChange={e => setXboxUrl(e.target.value)} placeholder="https://www.xbox.com/games/..." className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#107C10]" />
              </div>
            </div>

            {/* Steam */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <PlatformLogoCircle platform="steam" size={22} iconSize={10} />
                <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Steam Store</span>
              </div>
              <div className="pl-4 border-l-2" style={{ borderColor: '#1B2838' }}>
                <input type="url" value={steamUrl} onChange={e => setSteamUrl(e.target.value)} placeholder="https://store.steampowered.com/app/..." className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#1B2838]" />
              </div>
            </div>

            {/* Oculus / Meta Quest */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <PlatformLogoCircle platform="oculus_vr" size={22} iconSize={10} />
                <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Meta Quest / Oculus</span>
              </div>
              <div className="pl-4 border-l-2" style={{ borderColor: '#8B5CF6' }}>
                <input type="url" value={oculusUrl} onChange={e => setOculusUrl(e.target.value)} placeholder="https://www.meta.com/experiences/..." className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#8B5CF6]" />
              </div>
            </div>

            {/* Nintendo eShop */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <PlatformLogoCircle platform="nintendo_switch" size={22} iconSize={10} />
                <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">Nintendo eShop</span>
              </div>
              <div className="pl-4 border-l-2" style={{ borderColor: '#E60012' }}>
                <input type="url" value={nintendoUrl} onChange={e => setNintendoUrl(e.target.value)} placeholder="https://www.nintendo.com/store/..." className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-[#E60012]" />
              </div>
            </div>
          </motion.div>
        )}

        <div className="pt-4">
           <button
            onClick={handleSave}
            disabled={!canContinue || isSaving}
            className={`w-full py-4 font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all ${canContinue
                ? 'bg-accent-primary text-primary-foreground shadow-accent-primary/20 active:scale-[0.98]'
                : 'bg-bg-secondary text-text-secondary cursor-not-allowed opacity-50'
              }`}
          >
            {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
