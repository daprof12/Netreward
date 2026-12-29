import { confirmAction } from '@/lib/confirm';
import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, Target, Calendar, DollarSign, RefreshCw, Calculator, ArrowRight, X, MapPin, Edit3, Star, Settings, ChevronDown, AlertCircle } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '@/stores/useAuthStore';
import { useStoreStore, type StoreCampaign, type TargetLocation } from '@/stores/useStoreStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { useCurrencyStore } from '@/stores/useCurrencyStore';
import { useToastStore } from '@/stores/useToastStore';
import MapSelectionModal from '@/components/MapSelectionModal';

import { useFormStore } from '@/stores/useFormStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useSystemStore } from '@/stores/useSystemStore';

export default function CreateStoreCampaign() {
  usePageTitle('Create Campaign');
  const navigate = useNavigate();
  const { user, profile } = useAuthStore();
  const { addCampaign, services } = useStoreStore();
  const { balanceNRT, fetchBalance } = useWalletStore();
  const { selectedCurrency, convertNrt } = useCurrencyStore();
  const { showToast } = useToastStore();
  const { settings } = useSystemStore();
  
  // Persistence logic
  const { drafts, updateCampaignDraft, clearCampaignDraft } = useFormStore();
  const draft = drafts.campaign;

  useEffect(() => {
    // Reset form draft on mount to ensure a clean slate
    clearCampaignDraft();
    
    // Fetch fresh balance
    if (user) {
      fetchBalance(user.id);
    }

    // Check the live profile status instead of stale metadata
    if (profile && profile.kyc_store_status !== 'verified') {
      showToast('You must complete KYC verification before creating a campaign.', 'danger');
      navigate('/settings/kyc', { replace: true, state: { targetRole: 'store' } });
    }
  }, [profile, navigate, showToast, user, clearCampaignDraft]);

  const [showServiceDropdown, setShowServiceDropdown] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Service selection
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const approvedServices = services.filter(s => s.status === 'active' && s.verified);
  const selectedService = approvedServices.find(s => s.id === selectedServiceId);

  // Derived state from draft
  
  const name = draft.name;
  const targetLocations = draft.targetLocations;
  const budgetNrt = draft.budgetNrt;
  const startDate = draft.startDate;
  const endDate = draft.endDate;
  const isRecurring = draft.isRecurring;
  const isFeatured = draft.isFeatured;
  const customTargetIncentiveUsd = draft.customTargetIncentiveUsd;

  
  const setName = (val: string) => updateCampaignDraft({ name: val });
  const setTargetLocations = (val: any[]) => updateCampaignDraft({ targetLocations: val });
  const setBudgetNrt = (val: number | '') => updateCampaignDraft({ budgetNrt: val });
  const setStartDate = (val: string) => updateCampaignDraft({ startDate: val });
  const setEndDate = (val: string) => updateCampaignDraft({ endDate: val });
  const setIsRecurring = (val: boolean) => updateCampaignDraft({ isRecurring: val });
  const setIsFeatured = (val: boolean) => updateCampaignDraft({ isFeatured: val });
  const setCustomTargetIncentiveUsd = (val: number | '') => updateCampaignDraft({ customTargetIncentiveUsd: val });

  

  // Budget Calculator Logic
  const effectiveIncentiveUsd = (typeof customTargetIncentiveUsd === 'number' && customTargetIncentiveUsd > 0) 
    ? customTargetIncentiveUsd 
    : settings.targetReachCostUsd;

  const estimatedReach = useMemo(() => {
    if (!budgetNrt || typeof budgetNrt !== 'number') return 0;
    // (Budget in NRT * Price of NRT) / Target Cost per User Reach
    return Math.floor((budgetNrt * settings.nrtUsdValue) / effectiveIncentiveUsd);
  }, [budgetNrt, settings.nrtUsdValue, effectiveIncentiveUsd]);

  const removeLocation = (id: string) => {
    setTargetLocations(targetLocations.filter(l => l.id !== id));
  };

  const totalRequiredNrt = (budgetNrt || 0) + (isFeatured ? settings.featuredCampaignFeeNrt : 0);
  const isBudgetValid = budgetNrt && typeof budgetNrt === 'number' && totalRequiredNrt <= (balanceNRT || 0) && budgetNrt > 0;
  const canCreate = name.trim() && selectedServiceId && targetLocations.length > 0 && isBudgetValid && startDate && endDate;

  const handleCreate = async () => {
    if (!canCreate) return;
    const fee = isFeatured ? Number(settings.featuredCampaignFeeNrt) || 0 : 0;
    if (!(await confirmAction({
      title: 'Launch this campaign?',
      message: 'The budget leaves your wallet now and is kept for this campaign. When you stop it, what was not earned comes back to you.',
      details: [['Budget', `${Number(budgetNrt).toLocaleString()} NRT`], ...(fee > 0 ? [['Featured, not returned', `${fee.toLocaleString()} NRT`] as [string, string]] : []), ['Runs', `${startDate} – ${isRecurring ? 'until you stop it' : endDate}`]],
      confirmLabel: 'Launch',
    }))) return;
    setIsSubmitting(true);
    
    try {
      await addCampaign({
        serviceId: selectedServiceId,
        name,
        targetLocation: targetLocations,
        budgetNrt: Number(budgetNrt),
        rewardRate: 1 / settings.gbPerNrt, // Dynamic GB per NRT
        startDate,
        endDate,
        isRecurring,
        country: targetLocations[0]?.name?.split(',').pop()?.trim(),
        isFeatured,
        featuredFeeNrt: isFeatured ? settings.featuredCampaignFeeNrt : 0,
        customTargetIncentiveUsd: (typeof customTargetIncentiveUsd === 'number' && customTargetIncentiveUsd > 0) ? customTargetIncentiveUsd : null
      });
      showToast('Campaign successfully launched!', 'success');
      navigate(-1);
    } catch (e: any) {
      showToast(e.message || 'Error launching campaign', 'danger');
      setIsSubmitting(false);
    }
  };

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
        <h1 className="text-xl font-bold">New Campaign</h1>
        <div className="w-10" />
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-4 space-y-6"
      >
        {/* No approved services guard */}
        {approvedServices.length === 0 && (
          <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4 flex items-start gap-3">
            <AlertCircle size={18} className="text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-text-primary mb-1">No Approved Services</p>
              <p className="text-xs text-text-secondary leading-relaxed mb-3">
                You need at least one admin-approved store service to create a campaign.
              </p>
              <Link
                to="/campaigns/create-store-service"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-primary"
              >
                <Settings size={12} /> Create a Store Service →
              </Link>
            </div>
          </div>
        )}

        {/* Service Selector */}
        <div>
          <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Store Service *</label>
          {approvedServices.length === 0 ? (
            <div className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-secondary text-sm opacity-50 cursor-not-allowed">
              No approved services available
            </div>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowServiceDropdown(!showServiceDropdown)}
                className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-primary flex items-center justify-between"
              >
                {selectedService ? (
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-accent-primary/10 flex items-center justify-center overflow-hidden shrink-0">
                      {selectedService.logoUrl
                        ? <img src={selectedService.logoUrl} className="w-full h-full object-cover" />
                        : <span className="text-xs font-bold text-accent-primary uppercase">{selectedService.name[0]}</span>
                      }
                    </div>
                    <span className="font-semibold">{selectedService.name}</span>
                  </div>
                ) : (
                  <span className="text-text-secondary">Select a store service...</span>
                )}
                <ChevronDown size={18} className="text-text-secondary" />
              </button>
              <AnimatePresence>
                {showServiceDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="absolute z-20 w-full mt-2 bg-bg-primary border border-glass-border rounded-xl shadow-2xl overflow-hidden"
                  >
                    {approvedServices.map(svc => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => { setSelectedServiceId(svc.id); setShowServiceDropdown(false); }}
                        className={`w-full text-left px-4 py-3 hover:bg-bg-secondary transition-colors flex items-center gap-3 ${selectedServiceId === svc.id ? 'bg-accent-primary/5' : ''}`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-accent-primary/10 flex items-center justify-center overflow-hidden shrink-0">
                          {svc.logoUrl
                            ? <img src={svc.logoUrl} className="w-full h-full object-cover" />
                            : <span className="text-sm font-bold text-accent-primary uppercase">{svc.name[0]}</span>
                          }
                        </div>
                        <div>
                          <p className={`font-bold text-sm ${selectedServiceId === svc.id ? 'text-accent-primary' : 'text-text-primary'}`}>{svc.name}</p>
                          <p className="text-[11px] text-text-secondary">{svc.category === 'All' ? 'All Categories' : svc.category}</p>
                        </div>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2 block">Campaign Name</label>
            <input aria-label="Campaign Name" 
              type="text" 
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Summer Promo"
              className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-text-primary focus:outline-none focus:border-accent-primary"
            />
          </div>
        </div>

        {/* Target Location */}
        <div className="glass p-4 rounded-xl border border-glass-border space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Target size={16} className="text-accent-primary" />
            <h3 className="font-bold">Target Location</h3>
          </div>
          
          <button 
            type="button"
            onClick={() => setIsMapOpen(true)}
            className="flex items-center justify-center gap-2 w-full py-3.5 bg-accent-primary/10 text-accent-primary rounded-xl font-bold border border-accent-primary/20 hover:bg-accent-primary/20 transition-all active:scale-[0.98]"
          >
            <MapPin size={18} /> Open Map to Select Audience
          </button>

          {targetLocations.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {targetLocations.map((loc) => (
                <div key={loc.id} className="flex items-center gap-1.5 bg-bg-secondary border border-glass-border px-3 py-1.5 rounded-full text-xs font-medium">
                  {loc.name.split(',')[0]} <span className="text-accent-primary">(+{loc.radiusKm}km)</span>
                  <button aria-label="Remove" onClick={() => removeLocation(loc.id!)} className="text-text-secondary hover:text-destructive transition-colors">
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Budget Calculator */}
        <div className="glass p-4 rounded-xl border border-glass-border space-y-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
            <Calculator size={100} />
          </div>

          <div className="flex items-center gap-2 mb-1 relative z-10">
            <DollarSign size={16} className="text-accent-primary" />
            <h3 className="font-bold">Budget & Reach</h3>
          </div>
          
          <div className="relative z-10">
            <div className="flex justify-between items-end mb-2">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block">Total NRT Budget</label>
              <span className="text-[10px] font-bold text-accent-primary">Available: {balanceNRT.toLocaleString()} NRT</span>
            </div>
            
            <div className="flex gap-2 mb-3">
              {[10, 20, 50, 75, 100].map(pct => (
                <button
                  key={pct}
                  onClick={() => setBudgetNrt(balanceNRT * (pct / 100))}
                  className="flex-1 bg-bg-secondary hover:bg-glass-border border border-glass-border rounded-lg py-1 text-xs font-bold transition-colors"
                >
                  {pct === 100 ? 'MAX' : `${pct}%`}
                </button>
              ))}
            </div>

            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-text-secondary">NRT</span>
              <input 
                type="number"
                step="any"
                value={budgetNrt}
                onChange={e => {
                  const val = e.target.value;
                  if (val === '') { setBudgetNrt(''); return; }
                  const num = parseFloat(val);
                  if (!isNaN(num)) setBudgetNrt(num);
                }}
                placeholder="0.00"
                className="w-full bg-bg-secondary border border-glass-border rounded-xl pl-14 pr-4 py-3.5 text-lg font-bold text-text-primary focus:outline-none focus:border-accent-primary transition-colors"
              />
            </div>
            {budgetNrt !== '' && budgetNrt > balanceNRT && (
              <p className="text-[10px] text-destructive mt-1 font-bold">Insufficient NRT balance</p>
            )}
            <p className="text-[10px] text-text-secondary mt-2 flex items-center gap-1">
              <Calculator size={12} /> Rate: ~1 NRT per {settings.gbPerNrt}GB Data 
              {budgetNrt && typeof budgetNrt === 'number' && (
                <span className="text-green-500 font-bold ml-1">
                  (≈ {convertNrt(budgetNrt).symbol}{convertNrt(budgetNrt).amount} {selectedCurrency.split(' ')[0]})
                </span>
              )}
            </p>
          </div>

          {budgetNrt && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="bg-accent-primary/10 border border-accent-primary/20 rounded-xl p-4 flex justify-between items-center z-10 relative mt-2"
            >
              <div>
                <p className="text-xs font-bold text-accent-primary uppercase tracking-wider mb-1">Est. Users Reached</p>
                <p className="text-2xl font-bold text-text-primary">{estimatedReach.toLocaleString()}</p>
              </div>
              <div className="w-12 h-12 rounded-full bg-accent-primary/20 flex items-center justify-center text-accent-primary">
                <Target size={24} />
              </div>
            </motion.div>
          )}

          {/* Advanced Configuration */}
          <div className="pt-2 border-t border-glass-border/50 mt-4 space-y-4">
            <h4 className="text-xs font-bold text-text-secondary uppercase tracking-wider flex items-center gap-1.5">
              <Edit3 size={14} /> Advanced Configuration (Optional)
            </h4>

            {/* Custom Target Incentive */}
            <div>
              <label className="text-xs font-semibold text-text-primary mb-1 block">Custom Target User Incentive (USD)</label>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-text-secondary">$</span>
                <input aria-label="Custom Target User Incentive (USD)" 
                  type="number"
                  step="0.01"
                  value={customTargetIncentiveUsd}
                  onChange={e => {
                    const val = e.target.value;
                    if (val === '') { setCustomTargetIncentiveUsd(''); return; }
                    const num = parseFloat(val);
                    if (!isNaN(num)) setCustomTargetIncentiveUsd(num);
                  }}
                  placeholder={`Default: ${settings.targetReachCostUsd}`}
                  className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary"
                />
              </div>
              <p className="text-[10px] text-text-secondary mt-1">
                Increase the incentive value to attract users faster. By default, it costs ~${settings.targetReachCostUsd} to acquire 1 user engagement.
              </p>
            </div>

            {/* Featured Toggle */}
            <div className="flex items-start gap-3 bg-bg-secondary border border-glass-border rounded-xl p-3">
              <div className="mt-0.5">
                <button role="switch" aria-checked={isFeatured} aria-label="Featured campaign"
                  type="button"
                  onClick={() => setIsFeatured(!isFeatured)}
                  className={`w-10 h-5 rounded-full relative transition-colors ${isFeatured ? 'bg-accent-primary' : 'bg-glass-border'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${isFeatured ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                  <Star size={14} className={isFeatured ? 'text-amber-400 fill-amber-400' : 'text-text-secondary'} />
                  Feature this Campaign
                </p>
                <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
                  Pin your campaign to the top of the Available tab for {settings.featuredDurationDays} days to maximize visibility.
                </p>
                {isFeatured && (
                  <p className="text-[10px] font-bold text-amber-500 mt-1 flex items-center gap-1">
                    <DollarSign size={10} /> Extra Fee: {settings.featuredCampaignFeeNrt} NRT
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Schedule */}
        <div className="glass p-4 rounded-xl border border-glass-border space-y-4">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-accent-primary" />
              <h3 className="font-bold">Schedule</h3>
            </div>
            <button 
              onClick={() => setIsRecurring(!isRecurring)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                isRecurring ? 'bg-accent-primary/20 text-accent-primary' : 'bg-bg-secondary text-text-secondary'
              }`}
            >
              <RefreshCw size={12} className={isRecurring ? 'animate-spin-slow' : ''} />
              Recurring
            </button>
          </div>
          
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1 block">Start Date</label>
              <input aria-label="Start Date" 
                type="date" 
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full bg-bg-secondary border border-glass-border rounded-lg px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:border-accent-primary transition-colors"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-1 block">End Date</label>
              <input aria-label="End Date" 
                type="date" 
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full bg-bg-secondary border border-glass-border rounded-lg px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:border-accent-primary transition-colors"
              />
            </div>
          </div>
        </div>

        <button
          onClick={handleCreate}
          disabled={!canCreate || isSubmitting}
          className={`w-full py-4 mt-8 font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all ${
            canCreate && !isSubmitting
              ? 'bg-accent-primary text-primary-foreground shadow-accent-primary/20 active:scale-[0.98]' 
              : 'bg-bg-secondary text-text-secondary cursor-not-allowed opacity-50'
          }`}
        >
          {isSubmitting ? 'Launching...' : <>Launch Campaign <ArrowRight size={18} /></>}
        </button>
      </motion.div>

      <MapSelectionModal 
        isOpen={isMapOpen} 
        onClose={() => setIsMapOpen(false)} 
        onSave={setTargetLocations} 
        initialLocations={targetLocations} 
      />
    </div>
  );
}
