import { pressOnKey } from '@/lib/pressOnKey';
import { useState, useRef, useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, Globe, Smartphone, Play, Image as ImageIcon, CheckCircle2,
  Loader2, ArrowRight, ChevronDown, ShieldCheck, Terminal, Save
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStoreStore } from '@/stores/useStoreStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { webLink } from '@/lib/links';
import ApiKeyCard from '@/components/ApiKeyCard';
import MerchantWebhookCard from '@/components/MerchantWebhookCard';
import UsageReportingCard from '@/components/UsageReportingCard';

// Categories match SP categories + "All" option for multi-category stores
const STORE_CATEGORIES = [
  { value: 'All', label: 'All Categories', description: 'e.g. Play Store, Steam – covers all service types' },
  { value: 'Streaming', label: 'Streaming', description: 'Video, music, podcast streaming' },
  { value: 'SaaS', label: 'SaaS', description: 'Software as a service tools and platforms' },
  { value: 'Gaming', label: 'Gaming', description: 'Games, gaming marketplaces' },
  { value: 'Social', label: 'Social', description: 'Social media, communities' },
  { value: 'Browsing', label: 'Browsing', description: 'Browser-based services' },
  { value: 'Cloud', label: 'Cloud', description: 'Cloud storage, computing' },
  { value: 'Ecommerce', label: 'Ecommerce', description: 'Online shopping and retail' },
  { value: 'Other', label: 'Other', description: 'Other digital services' },
];

/** A link field with its own error line. */
function LinkField({ icon, label, value, onChange, placeholder }: { icon: ReactNode; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const [touched, setTouched] = useState(false);
  const bad = touched && isBadLink(value);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">{label}</span>
      </div>
      <div className="pl-4 border-l border-glass-border">
        <input
          type="url"
          aria-label={label}
          aria-invalid={bad}
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={placeholder}
          className={`w-full bg-bg-secondary border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-primary ${bad ? 'border-red-500' : 'border-glass-border'}`}
        />
        {bad && <p role="alert" className="text-xs text-red-500 mt-1.5">Enter the full address, starting with https://</p>}
      </div>
    </div>
  );
}

const isBadLink = (v: string) => !!v.trim() && !webLink(v.trim());

/** Adds a store service, or edits one when the address has a service id. */
export default function CreateStoreService() {
  const { serviceId } = useParams();
  const editing = !!serviceId;
  usePageTitle(editing ? 'Edit Store Service' : 'Create Store Service');
  const navigate = useNavigate();
  const { addStoreService, updateStoreService, replaceServiceKey, services, profileId, isLoading } = useStoreStore();
  const service = editing ? services.find(s => s.id === serviceId) : undefined;
  const { showToast } = useToastStore();

  const [step, setStep] = useState<'form' | 'submitting' | 'success'>('form');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [webUrl, setWebUrl] = useState('');
  const [androidUrl, setAndroidUrl] = useState('');
  const [iosUrl, setIosUrl] = useState('');
  const [linuxUrl, setLinuxUrl] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessRegNumber, setBusinessRegNumber] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const loadedId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!editing) return;
    if (service) {
      if (loadedId.current === service.id) return; // keep unsaved edits when the list reloads
      loadedId.current = service.id;
      setName(service.name);
      setDescription(service.description || '');
      setCategory(service.category);
      setLogoPreview(service.logoUrl || null);
      setWebUrl(service.webUrl || '');
      setAndroidUrl(service.androidUrl || '');
      setIosUrl(service.iosUrl || '');
      setLinuxUrl(service.linuxUrl || '');
      setBusinessAddress(service.businessAddress || '');
      setBusinessRegNumber(service.businessRegNumber || '');
    } else if (profileId && !isLoading) { // the store's data has arrived and this service is not in it
      showToast('Service not found', 'danger');
      navigate('/campaigns?tab=services', { replace: true });
    }
  }, [editing, service, profileId, isLoading, navigate, showToast]);

  const hasAnyPlatformUrl = webUrl.trim() || androidUrl.trim() || iosUrl.trim() || linuxUrl.trim();
  const canSubmit = name.trim().length > 0 && category && hasAnyPlatformUrl && ![webUrl, androidUrl, iosUrl, linuxUrl].some(isBadLink);

  const handleSubmit = async () => {
    if (!canSubmit || isSaving) return;
    const values = {
      name: name.trim(),
      description: description.trim(),
      category,
      logoUrl: logoPreview || undefined,
      webUrl: webUrl.trim(),
      androidUrl: androidUrl.trim(),
      iosUrl: iosUrl.trim(),
      linuxUrl: linuxUrl.trim(),
      businessAddress: businessAddress.trim(),
      businessRegNumber: businessRegNumber.trim(),
    };
    if (serviceId) {
      setIsSaving(true);
      try {
        await updateStoreService(serviceId, values);
        showToast('Service updated', 'success');
        navigate('/campaigns?tab=services');
      } catch (err: any) {
        showToast(err.message || 'Could not save the service', 'danger');
        setIsSaving(false);
      }
      return;
    }
    setStep('submitting');
    try {
      await addStoreService(values);
      setStep('success');
    } catch (err: any) {
      showToast(err.message || 'Failed to submit service', 'danger');
      setStep('form');
    }
  };

  const handleFinish = () => {
    navigate(-1);
  };

  return (
    <div className="min-h-screen bg-bg-primary pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-bg-primary/80 backdrop-blur-lg border-b border-glass-border px-4 py-4 flex items-center justify-between">
        <button aria-label="Back"
          onClick={() => navigate(-1)}
          disabled={step === 'submitting'}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary hover:bg-glass-bg transition-colors disabled:opacity-50"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold">{editing ? 'Edit Store Service' : 'New Store Service'}</h1>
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
                className="w-24 h-24 rounded-3xl bg-bg-secondary border-2 border-dashed border-glass-border flex flex-col items-center justify-center text-text-secondary hover:text-accent-primary hover:border-accent-primary transition-colors cursor-pointer mb-2 overflow-hidden"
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
              <p className="text-xs text-text-secondary">Tap to upload store logo</p>
            </div>

            {/* Basic Info */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Store / Business Name *</label>
                <input aria-label="Store / Business Name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Steam, Play Store, Nike Digital"
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Description</label>
                <textarea aria-label="Description"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Briefly describe your store or digital service..."
                  rows={2}
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-primary resize-none"
                />
              </div>

              {/* Category Dropdown */}
              <div className="relative">
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Service Category *</label>
                <button
                  type="button"
                  onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-primary flex items-center justify-between"
                >
                  <div className="text-left">
                    {category ? (
                      <>
                        <span className="font-semibold">{STORE_CATEGORIES.find(c => c.value === category)?.label}</span>
                        <p className="text-xs text-text-secondary mt-0.5">
                          {STORE_CATEGORIES.find(c => c.value === category)?.description}
                        </p>
                      </>
                    ) : (
                      <span className="text-text-secondary">Select a category...</span>
                    )}
                  </div>
                  <ChevronDown size={18} className="text-text-secondary shrink-0 ml-2" />
                </button>
                <AnimatePresence>
                  {showCategoryDropdown && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute z-20 w-full mt-2 bg-bg-primary border border-glass-border rounded-xl shadow-2xl max-h-72 overflow-y-auto"
                    >
                      {STORE_CATEGORIES.map(cat => (
                        <button
                          key={cat.value}
                          type="button"
                          onClick={() => { setCategory(cat.value); setShowCategoryDropdown(false); }}
                          className={`w-full text-left px-4 py-3 hover:bg-bg-secondary transition-colors border-b border-glass-border/50 last:border-0 ${category === cat.value ? 'bg-accent-primary/5' : ''}`}
                        >
                          <p className={`font-semibold text-sm ${category === cat.value ? 'text-accent-primary' : 'text-text-primary'}`}>
                            {cat.label}
                            {cat.value === 'All' && (
                              <span className="ml-2 text-[9px] bg-accent-primary/10 text-accent-primary px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                                Multi-Category
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-text-secondary mt-0.5">{cat.description}</p>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Platform URLs */}
            <div className="space-y-5 pt-4 border-t border-glass-border">
              <div>
                <h3 className="text-sm font-bold text-text-primary mb-1">Platform URLs *</h3>
                <p className="text-xs text-text-secondary">
                  Provide at least one URL where your service is accessible. Used to track user engagement.
                </p>
              </div>

              <LinkField icon={<Globe size={14} className="text-accent-primary" />} label="Web Platform" value={webUrl} onChange={setWebUrl} placeholder="https://your-store.com" />
              <LinkField icon={<Smartphone size={14} className="text-[#3DDC84]" />} label="Android" value={androidUrl} onChange={setAndroidUrl} placeholder="Play Store or APK URL" />
              <LinkField icon={<Play size={14} className="text-[#007AFF]" />} label="iOS / Apple" value={iosUrl} onChange={setIosUrl} placeholder="App Store URL" />
              <LinkField icon={<Terminal size={14} className="text-orange-400" />} label="Linux / Desktop App" value={linuxUrl} onChange={setLinuxUrl} placeholder="Download or install URL for Linux/Desktop" />
            </div>

            {/* Optional Business Info */}
            <div className="space-y-4 pt-4 border-t border-glass-border">
              <div>
                <h3 className="text-sm font-bold text-text-primary mb-1">Business Information <span className="text-text-secondary font-normal">(Optional)</span></h3>
                <p className="text-xs text-text-secondary">Providing these speeds up admin verification.</p>
              </div>
              <div>
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Business / Physical Address</label>
                <input aria-label="Business / Physical Address"
                  type="text"
                  value={businessAddress}
                  onChange={e => setBusinessAddress(e.target.value)}
                  placeholder="e.g. 123 Main St, Lagos, Nigeria"
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-primary"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Business Registration Number</label>
                <input aria-label="Business Registration Number"
                  type="text"
                  value={businessRegNumber}
                  onChange={e => setBusinessRegNumber(e.target.value)}
                  placeholder="e.g. RC1234567"
                  className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-primary"
                />
              </div>
            </div>

            {service && (service.verified ? (
              <>
                <ApiKeyCard apiKey={service.apiKey} onReplace={() => replaceServiceKey(service.id)} />
                <MerchantWebhookCard kind="service" id={service.id} />
                <UsageReportingCard kind="service" id={service.id} />
              </>
            ) : (
              <p className="text-sm text-text-secondary bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
                {service.status === 'suspended'
                  ? 'This service is suspended. Contact support if you think this is a mistake.'
                  : 'This service is waiting for approval. You can still correct it. The API key and usage reporting appear here once it is approved.'}
              </p>
            ))}

            <button
              onClick={handleSubmit}
              disabled={!canSubmit || isSaving}
              className={`w-full py-4 mt-4 font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all ${
                canSubmit
                  ? 'bg-accent-primary text-primary-foreground shadow-accent-primary/20 active:scale-[0.98]'
                  : 'bg-bg-secondary text-text-secondary cursor-not-allowed opacity-50'
              }`}
            >
              {editing
                ? <>{isSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Save Changes</>
                : <>Submit for Approval <ArrowRight size={18} /></>}
            </button>
          </motion.div>
        )}

        {step === 'submitting' && (
          <motion.div
            key="submitting"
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
              <h2 className="text-2xl font-bold mb-2">Submitting Service</h2>
              <p className="text-text-secondary">Sending your store service for admin review...</p>
            </div>
            <div className="w-full glass rounded-xl border border-glass-border p-4 space-y-3 mt-8">
              {[
                { text: 'Validating platform URLs...', done: true },
                { text: 'Creating service record...', done: true },
                { text: 'Queuing for admin review...', done: false },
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
            <div className="w-20 h-20 rounded-full bg-amber-500/10 border-4 border-amber-500/20 flex items-center justify-center">
              <CheckCircle2 size={40} className="text-amber-500" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-bold">Application Submitted!</h2>
              <p className="text-sm text-text-secondary max-w-xs mx-auto leading-relaxed">
                Your store service is under admin review. Once approved, your API key will appear on your dashboard automatically.
              </p>
            </div>

            <div className="w-full glass rounded-2xl border border-glass-border p-5 space-y-3 text-left">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                  <ShieldCheck size={20} className="text-amber-500" />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">What happens next?</p>
                  <p className="text-xs text-text-secondary">Usually reviewed within 24 hours</p>
                </div>
              </div>
              <div className="space-y-2 pl-1">
                {[
                  'Admin reviews your submission',
                  'Service is approved & API key generated',
                  'Create campaigns linked to your service',
                ].map((step, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-text-secondary">
                    <div className="w-5 h-5 rounded-full bg-accent-primary/10 text-accent-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                      {i + 1}
                    </div>
                    {step}
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={handleFinish}
              className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 active:scale-[0.98] transition-all"
            >
              Back to Campaigns
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
