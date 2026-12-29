import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, Settings, DollarSign, Gift, Users, Clock, Info, Activity } from 'lucide-react';
import { useToastStore } from '@/stores/useToastStore';
import { supabase } from '@/lib/supabase';
import { usePageTitle } from '@/hooks/usePageTitle';

/** Supabase returns errors instead of throwing them; without this a refused save looks like a success. */
async function must<T extends { error: any }>(query: PromiseLike<T>): Promise<T> {
  const result = await query;
  if (result.error) throw result.error;
  return result;
}

const CONDITION_LABELS: Record<string, string> = {
  first_reward: 'First Reward Earned',
  signup_only:  'Signup Only',
};

function ReferralTab() {
  const { showToast } = useToastStore();
  const [saving, setSaving] = useState(false);
  const [referralForm, setReferralForm] = useState({
    bonusNrt: 5,
    conditions: ['first_reward'],
    influencerBasePayNrt: 2.5,
    influencer24hBonusNrt: 1.0,
    influencer7dBonusNrt: 1.5,
    maxReferralsPerUser: 0,
    cooldownDays: 0,
  });

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('kv_settings')
        .select('value')
        .eq('key', 'referral_config')
        .maybeSingle();
      if (data?.value) {
        try {
          const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
          // Migrate old config format if needed
          if (parsed.condition && !parsed.conditions) {
            parsed.conditions = [parsed.condition];
            delete parsed.condition;
          }
          setReferralForm(f => ({ ...f, ...parsed }));
        } catch {}
      }
    })();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await must(supabase.from('kv_settings').upsert(
        {
          key: 'referral_config',
          value: JSON.stringify(referralForm),
          category: 'rewards',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      ));
      showToast('Referral reward settings saved.', 'success');
    } catch (e: any) {
      showToast(e.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewEarnings = referralForm.maxReferralsPerUser > 0
    ? `Up to ${(referralForm.bonusNrt * referralForm.maxReferralsPerUser).toLocaleString()} NRT max per user`
    : 'Unlimited earning potential';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Referral Program</h2>
          <p className="text-sm text-text-secondary">Configure the user referral bonus and payout rules</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 bg-accent-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-accent-primary/20 hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          {saving ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save size={16} />}
          Save Changes
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Bonus Amount */}
        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-glass-border pb-3">
            <Gift size={16} className="text-amber-400" />
            <h3 className="font-bold">Bonus Per Referral</h3>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">NRT Amount</label>
            <div className="flex items-center gap-3">
              <input
                id="referral-bonus-nrt"
                type="number"
                min="0"
                step="0.5"
                value={referralForm.bonusNrt}
                onChange={e => setReferralForm(f => ({ ...f, bonusNrt: Number(e.target.value) }))}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary"
              />
              <span className="text-sm font-bold text-text-secondary">NRT</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Instant wallet credit paid to the referrer when condition is met.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Payout Conditions (Apply all that apply)</label>
            <div className="space-y-2 mt-2">
              <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={referralForm.conditions.includes('first_reward')}
                  onChange={e => {
                    setReferralForm(f => ({
                      ...f,
                      conditions: e.target.checked 
                        ? [...f.conditions, 'first_reward'] 
                        : f.conditions.filter(c => c !== 'first_reward')
                    }));
                  }}
                  className="w-4 h-4 rounded text-accent-primary focus:ring-accent-primary/40 bg-bg-secondary border-glass-border"
                />
                First Reward Earned (Industry Standard)
              </label>
              <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={referralForm.conditions.includes('signup_only')}
                  onChange={e => {
                    setReferralForm(f => ({
                      ...f,
                      conditions: e.target.checked 
                        ? [...f.conditions, 'signup_only'] 
                        : f.conditions.filter(c => c !== 'signup_only')
                    }));
                  }}
                  className="w-4 h-4 rounded text-accent-primary focus:ring-accent-primary/40 bg-bg-secondary border-glass-border"
                />
                Signup Only (Higher Fraud Risk)
              </label>
              <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={referralForm.conditions.includes('influencer_earning_tasks')}
                  onChange={e => {
                    setReferralForm(f => ({
                      ...f,
                      conditions: e.target.checked 
                        ? [...f.conditions, 'influencer_earning_tasks'] 
                        : f.conditions.filter(c => c !== 'influencer_earning_tasks')
                    }));
                  }}
                  className="w-4 h-4 rounded text-accent-primary focus:ring-accent-primary/40 bg-bg-secondary border-glass-border"
                />
                Influencer Earning Task Completed
              </label>
            </div>
          </div>

          {referralForm.conditions.includes('influencer_earning_tasks') && (
            <div className="pt-4 border-t border-glass-border space-y-4">
              <h4 className="font-bold text-sm">Influencer Task Referral Rewards</h4>
              <p className="text-xs text-text-secondary">When a referred influencer completes tasks, the referrer earns these NRT bonuses.</p>
              
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Base Pay</label>
                  <input aria-label="Base Pay"
                    type="number" min="0" step="0.5"
                    value={referralForm.influencerBasePayNrt}
                    onChange={e => setReferralForm(f => ({ ...f, influencerBasePayNrt: Number(e.target.value) }))}
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-accent-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">24h Bonus</label>
                  <input aria-label="24h Bonus"
                    type="number" min="0" step="0.5"
                    value={referralForm.influencer24hBonusNrt}
                    onChange={e => setReferralForm(f => ({ ...f, influencer24hBonusNrt: Number(e.target.value) }))}
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-accent-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">7-Day Bonus</label>
                  <input aria-label="7-Day Bonus"
                    type="number" min="0" step="0.5"
                    value={referralForm.influencer7dBonusNrt}
                    onChange={e => setReferralForm(f => ({ ...f, influencer7dBonusNrt: Number(e.target.value) }))}
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-accent-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Live Preview */}
          <div className="bg-amber-500/5 rounded-lg p-3 border border-amber-500/10">
            <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1">Live Preview</p>
            <p className="text-sm text-text-primary font-bold">Standard Bonus: <span className="text-amber-400">{referralForm.bonusNrt} NRT</span></p>
            {referralForm.conditions.includes('influencer_earning_tasks') && (
              <p className="text-sm text-text-primary font-bold mt-1">Influencer Task Bonus: <span className="text-amber-400">{referralForm.influencerBasePayNrt} NRT</span> base</p>
            )}
            <p className="text-xs text-text-secondary mt-1">{previewEarnings}</p>
          </div>
        </div>

        {/* Limits & Controls */}
        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-glass-border pb-3">
            <Users size={16} className="text-blue-400" />
            <h3 className="font-bold">Limits & Controls</h3>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Max Referrals Per User</label>
            <div className="flex items-center gap-3">
              <input
                id="referral-max-per-user"
                type="number"
                min="0"
                step="1"
                value={referralForm.maxReferralsPerUser}
                onChange={e => setReferralForm(f => ({ ...f, maxReferralsPerUser: Number(e.target.value) }))}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary"
              />
              <span className="text-sm font-bold text-text-secondary">{referralForm.maxReferralsPerUser === 0 ? 'Unlimited' : 'max'}</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Set to 0 for unlimited referrals. Caps the total rewards a single user can earn.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Cooldown Between Payouts (Days)</label>
            <div className="flex items-center gap-3">
              <input
                id="referral-cooldown-days"
                type="number"
                min="0"
                step="1"
                value={referralForm.cooldownDays}
                onChange={e => setReferralForm(f => ({ ...f, cooldownDays: Number(e.target.value) }))}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary"
              />
              <span className="text-sm font-bold text-text-secondary">{referralForm.cooldownDays === 0 ? 'Off' : 'days'}</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">0 = no cooldown. Prevents a single user spamming referrals rapidly.</p>
          </div>

          <div className="bg-blue-500/5 rounded-lg p-3 border border-blue-500/10 flex gap-2">
            <Info size={14} className="text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[10px] font-bold text-blue-400 uppercase tracking-wider mb-1">Industry Standard</p>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                Most referral programs use <strong className="text-text-primary">"First Reward Earned"</strong> as the condition
                with no hard cap to maximise organic growth. Cooldowns are optional fraud mitigations.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RewardTab() {
  const { showToast } = useToastStore();
  const [form, setForm] = useState({ gbPerNrt: 1, nrtUsdValue: 0.042, spCashbackPct: 5, ispCashbackPct: 3, storeCashbackPct: 5, targetReachCostUsd: 0.10, instantPurchasePrice: 0.005 });
  // Saving is possible only once the saved rates were read, so that default numbers never replace them.
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data: rewards } = await must(supabase.from('kv_settings').select('value').eq('key', 'reward_config').maybeSingle());
        const { data: token } = await must(supabase.from('kv_settings').select('value').eq('key', 'token_config').maybeSingle());
        
        let initialForm = { gbPerNrt: 1, nrtUsdValue: 0.042, spCashbackPct: 5, ispCashbackPct: 3, storeCashbackPct: 5, targetReachCostUsd: 0.10, instantPurchasePrice: 0.005 };
        
        if (rewards?.value) { 
          try { initialForm = { ...initialForm, ...JSON.parse(rewards.value) }; } catch {} 
        }
        if (token?.value) {
          try { 
            const t = JSON.parse(token.value);
            if (t.currentValue) initialForm.instantPurchasePrice = Number(t.currentValue);
          } catch {}
        }
        
        setForm(initialForm);
        setLoaded(true);
      } catch { showToast('The saved rates could not be loaded. Reload the page before you change anything.', 'error'); }
    })();
  }, []);

  const handleSave = async () => {
    try {
      // Save Reward Config
      const rewardPayload = { ...form };
      delete (rewardPayload as any).instantPurchasePrice;

      await must(supabase.from('kv_settings').upsert(
        { key: 'reward_config', value: JSON.stringify(rewardPayload), category: 'rewards', updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      ));

      // Save Token Config (for Instant Purchase)
      const current = await must(supabase.from('kv_settings').select('value').eq('key', 'token_config').maybeSingle());
      const savedToken = typeof current.data?.value === 'string' ? JSON.parse(current.data.value) : current.data?.value || {};
      await must(supabase.from('kv_settings').upsert(
        { 
          key: 'token_config', 
          value: JSON.stringify({ ...savedToken, currentValue: form.instantPurchasePrice, lastUpdate: new Date().toISOString() }), 
          category: 'token', 
          updated_at: new Date().toISOString() 
        },
        { onConflict: 'key' }
      ));

      showToast('Reward and Instant Purchase settings updated.', 'success');
    } catch (e: any) { showToast(e.message || 'Save failed', 'error'); }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Reward Settings</h2>
          <p className="text-sm text-text-secondary">Configure global platform reward rates</p>
        </div>
        <button onClick={handleSave} disabled={!loaded} className="flex items-center gap-2 px-4 py-2 bg-accent-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-accent-primary/20 hover:opacity-90 transition-opacity disabled:opacity-50">
          <Save size={16} /> Save Changes
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h3 className="font-bold border-b border-glass-border pb-3">Data to NRT Rate</h3>
          
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">GB per NRT</label>
            <div className="flex items-center gap-3">
              <input aria-label="GB per NRT" type="number" value={form.gbPerNrt} onChange={e => setForm({ ...form, gbPerNrt: Number(e.target.value) })}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
              <span className="text-sm font-bold text-text-secondary">GB = 1 NRT</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Amount of data consumed to earn 1 NRT.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">NRT Base USD Value (Reference)</label>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-text-secondary">1 NRT = $</span>
              <input aria-label="1 NRT = $" type="number" step="0.001" value={form.nrtUsdValue} onChange={e => setForm({ ...form, nrtUsdValue: Number(e.target.value) })}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
            </div>
            <p className="text-xs text-text-secondary mt-1">Global reference value for earnings display.</p>
          </div>
        </div>

        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h3 className="font-bold border-b border-glass-border pb-3">Instant Purchase Settlement</h3>
          
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Instant Purchase Price (USD)</label>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-text-secondary">1 NRT = $</span>
              <input aria-label="1 NRT = $" type="number" step="0.0001" value={(form as any).instantPurchasePrice ?? ''} onChange={e => setForm({ ...form, instantPurchasePrice: Number(e.target.value) } as any)}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
            </div>
            <p className="text-xs text-text-secondary mt-1">The actual rate used for the user side "Instant Purchase" flow.</p>
          </div>

          <div className="pt-2">
            <div className="bg-accent-primary/5 rounded-lg p-3 border border-accent-primary/10">
              <p className="text-[10px] font-bold text-accent-primary uppercase tracking-wider mb-1">Live Preview</p>
              <p className="text-sm text-text-primary font-bold">$100.00 USD ≈ {((100 / (form as any).instantPurchasePrice)).toLocaleString(undefined, { maximumFractionDigits: 2 })} NRT</p>
            </div>
          </div>
        </div>

        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h3 className="font-bold border-b border-glass-border pb-3">Cashback / Revenue Share</h3>
          
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">SP Cashback %</label>
            <div className="flex items-center gap-3">
              <input aria-label="SP Cashback %" type="number" value={form.spCashbackPct} onChange={e => setForm({ ...form, spCashbackPct: Number(e.target.value) })}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
              <span className="text-sm font-bold text-text-secondary">%</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Percentage of NRT earned by users returned to SP.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">ISP Cashback %</label>
            <div className="flex items-center gap-3">
              <input aria-label="ISP Cashback %" type="number" value={form.ispCashbackPct} onChange={e => setForm({ ...form, ispCashbackPct: Number(e.target.value) })}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
              <span className="text-sm font-bold text-text-secondary">%</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Percentage of NRT earned by users returned to ISP.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Store/Platform Cashback %</label>
            <div className="flex items-center gap-3">
              <input aria-label="Store/Platform Cashback %" type="number" value={form.storeCashbackPct} onChange={e => setForm({ ...form, storeCashbackPct: Number(e.target.value) })}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
              <span className="text-sm font-bold text-text-secondary">%</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Percentage of NRT returned to integrating Store platforms (e.g. PlayStation, Steam).</p>
          </div>
        </div>

        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h3 className="font-bold border-b border-glass-border pb-3">Network Health Score (NHS)</h3>
          
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Base NHS Multiplier</label>
            <div className="flex items-center gap-3">
              <input aria-label="Base NHS Multiplier" type="number" step="0.1" value={(form as any).nhsMultiplier || 1.0} onChange={e => setForm({ ...form, nhsMultiplier: Number(e.target.value) } as any)}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
              <span className="text-sm font-bold text-text-secondary">x</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Manual scaling factor for global rewards. 1.0 is neutral.</p>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Target NHS Score</label>
            <div className="flex items-center gap-3">
              <input aria-label="Target NHS Score" type="number" value={(form as any).targetNhsScore || 65} onChange={e => setForm({ ...form, targetNhsScore: Number(e.target.value) } as any)}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
              <span className="text-sm font-bold text-text-secondary">/ 100</span>
            </div>
            <p className="text-xs text-text-secondary mt-1">Desired ecosystem health score. Impacts dynamic inflation.</p>
          </div>

          <div className="pt-2">
            <div className="bg-blue-500/5 rounded-lg p-3 border border-blue-500/10">
              <p className="text-[10px] font-bold text-blue-400 uppercase tracking-wider mb-1">Calculation Logic</p>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                NRT Earned = (Data GB / Rate) × <span className="text-blue-400 font-bold">{ (form as any).nhsMultiplier || 1.0 }</span>
                <br/>
                <span>Higher multipliers encourage usage during periods of high demand.</span>
              </p>
            </div>
          </div>
        </div>

        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h3 className="font-bold border-b border-glass-border pb-3">Campaign Reach Strategy</h3>
          
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Target User Incentive (USD)</label>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-text-secondary">$</span>
              <input aria-label="Target User Incentive (USD)" type="number" step="0.01" value={form.targetReachCostUsd} onChange={e => setForm({ ...form, targetReachCostUsd: Number(e.target.value) })}
                className="flex-1 bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
            </div>
            <p className="text-xs text-text-secondary mt-1">Average reward value given to a user to count as 1 "reach".</p>
          </div>

          <div className="pt-2">
            <div className="bg-emerald-500/5 rounded-lg p-3 border border-emerald-500/10">
              <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1">Reach Calculation Logic</p>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                Estimated Reach = (Budget NRT × NRT Price) / <span className="text-emerald-400 font-bold">${form.targetReachCostUsd}</span>
                <br/>
                <span>This helps SPs estimate how many users they can incentivize with their budget.</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeesTab() {
  const { showToast } = useToastStore();
  const [fees, setFees] = useState<any[]>([]);
  const [featuredConfig, setFeaturedConfig] = useState({
    feeNrt: 50,
    durationDays: 7,
    maxFeaturedSlots: 5
  });

  useEffect(() => {
    (async () => {
      try {
        const { data: feesData } = await supabase.from('processing_fees').select('*').order('fee_name');
        setFees((feesData || []).map((f: any) => ({ ...f, type: f.fee_name, feeType: f.calc_type })));

        const { data: featuredData } = await supabase.from('kv_settings').select('value').eq('key', 'featured_campaign_config').single();
        if (featuredData?.value) {
          const parsed = typeof featuredData.value === 'string' ? JSON.parse(featuredData.value) : featuredData.value;
          setFeaturedConfig(f => ({ ...f, ...parsed }));
        }
      } catch (e) { console.error(e); }
    })();
  }, []);

  const handleSave = async () => {
    try {
      for (const f of fees) {
        await must(supabase.from('processing_fees').update({ calc_type: f.feeType || f.calc_type, value: f.value, updated_at: new Date().toISOString() }).eq('id', f.id));
      }
      
      await must(supabase.from('kv_settings').upsert({
        key: 'featured_campaign_config',
        value: JSON.stringify(featuredConfig),
        category: 'fees',
        updated_at: new Date().toISOString()
      }, { onConflict: 'key' }));

      showToast('Processing fees updated.', 'success');
    } catch (e: any) { showToast(e.message || 'Save failed', 'error'); }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Processing Fees</h2>
          <p className="text-sm text-text-secondary">Configure flat and percentage-based fees</p>
        </div>
        <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-accent-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-accent-primary/20 hover:opacity-90 transition-opacity">
          <Save size={16} /> Save Changes
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {fees.map((fee, i) => (
          <div key={fee.type} className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
            <h3 className="font-bold border-b border-glass-border pb-3">{fee.type} Fee</h3>
            
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Fee Type</label>
                <select aria-label="Fee Type" value={fee.feeType} onChange={e => {
                  const newFees = [...fees];
                  newFees[i].feeType = e.target.value as 'flat' | 'percent';
                  setFees(newFees);
                }} className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm outline-none">
                  <option value="percent">Percentage (%)</option>
                  <option value="flat">Flat Rate (NRT)</option>
                </select>
              </div>

              <div className="flex-1">
                <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Amount / Rate</label>
                <div className="flex items-center gap-3">
                  <input aria-label="Amount / Rate" type="number" step={fee.feeType === 'percent' ? '0.1' : '1'} value={fee.value} onChange={e => {
                    const newFees = [...fees];
                    newFees[i].value = Number(e.target.value);
                    setFees(newFees);
                  }} className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
                  <span className="font-bold text-text-secondary text-sm">{fee.feeType === 'percent' ? '%' : 'NRT'}</span>
                </div>
              </div>
            </div>
            <p className="text-xs text-text-secondary">Applied automatically to all {fee.type.toLowerCase()} transactions.</p>
          </div>
        ))}
      </div>

      <h3 className="text-lg font-bold mt-8 mb-4">Featured Campaigns</h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h4 className="font-bold border-b border-glass-border pb-3">Placement Fee</h4>
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Fee (NRT)</label>
            <div className="flex items-center gap-3">
              <input aria-label="Fee (NRT)" type="number" step="1" value={featuredConfig.feeNrt} onChange={e => setFeaturedConfig(f => ({ ...f, feeNrt: Number(e.target.value) }))} className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
            </div>
            <p className="text-xs text-text-secondary mt-1">Cost to feature a campaign.</p>
          </div>
        </div>

        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h4 className="font-bold border-b border-glass-border pb-3">Duration</h4>
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Days</label>
            <div className="flex items-center gap-3">
              <input aria-label="Days" type="number" step="1" value={featuredConfig.durationDays} onChange={e => setFeaturedConfig(f => ({ ...f, durationDays: Number(e.target.value) }))} className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
            </div>
            <p className="text-xs text-text-secondary mt-1">How long the campaign stays featured.</p>
          </div>
        </div>

        <div className="bg-bg-card border border-glass-border rounded-xl p-5 space-y-4">
          <h4 className="font-bold border-b border-glass-border pb-3">Max Slots</h4>
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1 block uppercase tracking-wider">Slots</label>
            <div className="flex items-center gap-3">
              <input aria-label="Slots" type="number" step="1" value={featuredConfig.maxFeaturedSlots} onChange={e => setFeaturedConfig(f => ({ ...f, maxFeaturedSlots: Number(e.target.value) }))} className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary" />
            </div>
            <p className="text-xs text-text-secondary mt-1">Max number of featured campaigns active at once.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const LIMIT_ROWS: [string, string, string][] = [
  ['gaming', 'Gaming', 'Playing uses little data; installs and patches are huge.'],
  ['streaming', 'Streaming & Music', '4K video is about 7 GB an hour, HD about 3.'],
  ['social', 'Social', 'Feeds with pictures and short video.'],
  ['ai', 'SaaS, AI, Productivity & Finance', 'Text and documents.'],
  ['browsing', 'Browsing', 'Web pages and images.'],
  ['ecommerce', 'Ecommerce & Shopping', 'Product pages and images.'],
  ['cloud', 'Cloud', 'Working in files. Syncs and backups count as transfers.'],
  ['telecommunication', 'Telecommunication', 'Everything a customer does on this network.'],
  ['mobile_network', 'Mobile Network', 'Everything a customer does on this network.'],
  ['satellite', 'Satellite', 'Everything a customer does on this network.'],
  ['fiber', 'Fiber', 'Everything a customer does on this network.'],
  ['broadband', 'Broadband', 'Everything a customer does on this network.'],
  ['other', 'Other & All', 'Stores that cover every kind of app, and anything not listed.'],
];
const LIMIT_FIELDS: [string, string, number][] = [
  ['gb_per_hour', 'GB per hour', 1000], ['hours_per_day', 'Hours a day', 24], ['gb_per_day', 'GB a day', 10000],
  ['transfer_gb_per_day', 'Download GB a day', 10000], ['mb_per_sec', 'Download above MB/s', 10000],
];

function CategoryLimitsTab() {
  const { showToast } = useToastStore();
  const [saving, setSaving] = useState(false);
  const [limits, setLimits] = useState<Record<string, Record<string, string>> | null>(null);
  const [maxSpeed, setMaxSpeed] = useState('100');

  useEffect(() => {
    (async () => {
      try {
        const [speed, ...rows] = await Promise.all([
          supabase.from('kv_settings').select('value').eq('key', 'category_bandwidth_limits').maybeSingle(),
          ...LIMIT_ROWS.map(([category]) => supabase.rpc('usage_limits', { p_category: category })),
        ]);
        const failed = speed.error || rows.find(r => r.error)?.error;
        if (failed) throw failed;
        const saved = typeof speed.data?.value === 'string' ? JSON.parse(speed.data.value) : speed.data?.value;
        setMaxSpeed(String(saved?.default ?? 100));
        setLimits(Object.fromEntries(rows.map((r: any, i) => [LIMIT_ROWS[i][0], Object.fromEntries(LIMIT_FIELDS.map(([f]) => [f, String(r.data[f])]))])));
      } catch (e: any) { showToast(e.message || 'Could not load the limits', 'danger'); }
    })();
  }, []);

  const handleSave = async () => {
    if (!limits) return;
    const wrong = (v: string, max: number) => v.trim() === '' || !(Number(v) >= 0 && Number(v) <= max);
    for (const [category, label] of LIMIT_ROWS) for (const [field, name, max] of LIMIT_FIELDS) {
      if (wrong(limits[category][field], max)) { showToast(`${label}: "${name}" must be between 0 and ${max}.`, 'warning'); return; }
    }
    if (wrong(maxSpeed, 10000) || Number(maxSpeed) === 0) { showToast('The impossible speed must be more than 0.', 'warning'); return; }
    setSaving(true);
    try {
      const pick = (fields: string[]) => Object.fromEntries(LIMIT_ROWS.map(([c]) => [c, Object.fromEntries(fields.map(f => [f, Number(limits[c][f])]))]));
      const updated_at = new Date().toISOString();
      await must(supabase.from('kv_settings').upsert([
        { key: 'category_usage_limits', value: JSON.stringify(pick(['gb_per_hour', 'hours_per_day', 'gb_per_day', 'transfer_gb_per_day'])), category: 'rewards', updated_at },
        { key: 'category_bandwidth_limits', value: JSON.stringify({ ...Object.fromEntries(LIMIT_ROWS.map(([c]) => [c, Number(limits[c].mb_per_sec)])), default: Number(maxSpeed) }), category: 'rewards', updated_at },
      ], { onConflict: 'key' }));
      showToast('Category limits saved.', 'success');
    } catch (e: any) {
      showToast(e.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Category Limits</h2>
          <p className="text-sm text-text-secondary">How much use earns, per user and campaign, for every service and network category</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving || !limits}
          className="flex items-center gap-2 px-4 py-2 bg-accent-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-accent-primary/20 hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          {saving ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save size={16} />}
          Save Changes
        </button>
      </div>

      <div className="bg-bg-card border border-glass-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-bg-secondary text-xs text-text-secondary text-left">
            <tr>
              <th className="p-3 font-bold">Category</th>
              {LIMIT_FIELDS.map(([f, name]) => <th key={f} className="p-3 font-bold whitespace-nowrap">{name}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-glass-border">
            {!limits ? (
              <tr><td colSpan={6} className="p-6 text-center text-text-secondary">Loading…</td></tr>
            ) : LIMIT_ROWS.map(([category, label, desc]) => (
              <tr key={category}>
                <td className="p-3">
                  <p className="font-bold text-text-primary">{label}</p>
                  <p className="text-xs text-text-secondary">{desc}</p>
                </td>
                {LIMIT_FIELDS.map(([field, name]) => (
                  <td key={field} className="p-3">
                    <input
                      type="number" step="any" min="0" aria-label={`${label}: ${name}`}
                      value={limits[category][field]}
                      onChange={e => { const v = e.target.value; setLimits(l => l && ({ ...l, [category]: { ...l[category], [field]: v } })); }}
                      className="w-24 bg-bg-secondary border border-glass-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent-primary"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <label className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold">Impossible speed (MB/s)</span>
        <input aria-label="Impossible speed (MB/s)" type="number" step="any" min="0" value={maxSpeed} onChange={e => setMaxSpeed(e.target.value)}
          className="w-24 bg-bg-secondary border border-glass-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent-primary" />
        <span className="text-xs text-text-secondary">Use reported faster than this is refused and flagged.</span>
      </label>

      <div className="bg-blue-500/5 rounded-lg p-3 border border-blue-500/10 flex gap-2">
        <Info size={14} className="text-blue-400 shrink-0 mt-0.5" />
        <p className="text-xs text-text-secondary leading-relaxed">
          Use above a limit is recorded but not paid. Downloads, uploads and syncs earn nothing unless you give the category a daily amount.
          Use reported faster than "Download above" is treated as a download and flagged under Tracking &gt; Anomalies. A new day starts at 00:00 UTC.
        </p>
      </div>
    </div>
  );
}

export default function AdminRewardSettings() {
  usePageTitle('Admin — Rewards');
  const [activeTab, setActiveTab] = useState<'rewards' | 'referral' | 'fees' | 'limits'>('rewards');

  return (
    <motion.div className="space-y-5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div>
        <h1 className="text-2xl font-black">Rewards & Fees</h1>
        <p className="text-sm text-text-secondary">Manage global reward settings, referral bonuses, and processing fees</p>
      </div>

      <div className="flex bg-bg-secondary p-1 rounded-xl w-fit gap-1 max-w-full overflow-x-auto scrollbar-hide">
        <button
          onClick={() => setActiveTab('rewards')}
          className={`flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
            activeTab === 'rewards' ? 'bg-bg-primary shadow-sm text-text-primary' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <Settings size={16} /> Rewards
        </button>
        <button
          onClick={() => setActiveTab('referral')}
          className={`flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
            activeTab === 'referral' ? 'bg-bg-primary shadow-sm text-text-primary' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <Gift size={16} /> Referral
        </button>
        <button
          onClick={() => setActiveTab('fees')}
          className={`flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
            activeTab === 'fees' ? 'bg-bg-primary shadow-sm text-text-primary' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <DollarSign size={16} /> Fees
        </button>
        <button
          onClick={() => setActiveTab('limits')}
          className={`flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
            activeTab === 'limits' ? 'bg-bg-primary shadow-sm text-text-primary' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <Activity size={16} /> Limits
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
          {activeTab === 'rewards'  && <RewardTab />}
          {activeTab === 'referral' && <ReferralTab />}
          {activeTab === 'fees'     && <FeesTab />}
          {activeTab === 'limits'   && <CategoryLimitsTab />}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
