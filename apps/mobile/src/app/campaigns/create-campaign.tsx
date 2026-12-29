import ToastHost from '@/components/ui/ToastHost';
import { confirmAction } from '@/lib/confirm';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator, Modal, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors, shadows } from '@/theme';
import { ChevronLeft, Target, Calendar as CalendarIcon, DollarSign, RefreshCw, Calculator, ArrowRight, X, ChevronDown, MapPin } from 'lucide-react-native';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSpStore, type TargetLocation } from '@/stores/useSpStore';
import { useStoreStore } from '@/stores/useStoreStore';
import { getRoleKycStatus } from '@/lib/kycUtils';
import { useWalletStore } from '@/stores/useWalletStore';
import { useSystemStore } from '@/stores/useSystemStore';
import { useToastStore } from '@/stores/useToastStore';
import { useFormStore } from '@/stores/useFormStore';
import MapSelectionModal from '@/components/MapSelectionModal';

/** Starts a campaign for a service provider, or for a store. */
export default function CreateCampaignScreen({ store = false }: { store?: boolean }) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  
  const { user, profile } = useAuthStore();
  const { showToast } = useToastStore();
  const useData = (store ? useStoreStore : useSpStore) as typeof useSpStore;
  const { services: allServices, addCampaign } = useData(), services = allServices.filter(s => s.verified && s.status === 'active');
  const kyc = getRoleKycStatus(profile, store ? 'store' : 'sp');
  useEffect(() => {
    if (!profile || kyc === 'verified') return;
    showToast('Verify your account before you create a campaign.', 'warning');
    router.replace({ pathname: '/settings/kyc', params: { targetRole: store ? 'store' : 'sp' } } as any);
  }, [profile, kyc]);
  const { balanceNRT, fetchBalance } = useWalletStore();
  const { settings } = useSystemStore();

  const { drafts, updateCampaignDraft, clearCampaignDraft } = useFormStore();
  const draft = drafts.campaign;

  useEffect(() => {
    clearCampaignDraft();
    if (user) fetchBalance(user.id);
  }, [user]);

  const [showServiceDropdown, setShowServiceDropdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false), [incentiveText, setIncentiveText] = useState('');

  const serviceId = draft.serviceId;
  const name = draft.name;
  const targetLocations = draft.targetLocations || [];
  const budgetNrt = draft.budgetNrt;
  const startDate = draft.startDate;
  const endDate = draft.endDate;
  const isRecurring = draft.isRecurring;
  const isFeatured = !!draft.isFeatured, incentive = draft.customTargetIncentiveUsd ?? '';
  const costPerUser = Number(incentive) > 0 ? Number(incentive) : settings.targetReachCostUsd, fee = isFeatured ? Number(settings.featuredCampaignFeeNrt) || 0 : 0;

  const selectedService = services.find(s => s.id === serviceId);

  const estimatedReach = useMemo(() => {
    if (!budgetNrt || typeof budgetNrt !== 'number') return 0;
    return Math.floor((budgetNrt * settings.nrtUsdValue) / costPerUser);
  }, [budgetNrt, settings.nrtUsdValue, costPerUser]);

  const removeLocation = (id: string) => {
    updateCampaignDraft({ targetLocations: targetLocations.filter((l: any) => l.id !== id) });
  };

  const handleMapSave = (locations: TargetLocation[]) => {
    updateCampaignDraft({ targetLocations: locations });
  };

  const isBudgetValid = budgetNrt && typeof budgetNrt === 'number' && budgetNrt + fee <= (balanceNRT || 0) && budgetNrt > 0;
  const canCreate = selectedService && name.trim() && targetLocations.length > 0 && isBudgetValid && startDate && endDate;

  const handleCreate = async () => {
    if (!canCreate) return;
    if (!(await confirmAction({
      title: 'Launch this campaign?',
      message: 'The budget leaves your wallet now and is kept for this campaign. When you stop it, what was not earned comes back to you.',
      details: [['Budget', `${Number(budgetNrt).toLocaleString()} NRT`], ...(fee > 0 ? [['Featured, not returned', `${fee.toLocaleString()} NRT`] as [string, string]] : []), ['Runs', `${startDate} – ${isRecurring ? 'until you stop it' : endDate}`]],
      confirmLabel: 'Launch',
    }))) return;
    setIsSubmitting(true);
    
    try {
      await addCampaign({
        serviceId,
        name,
        targetLocation: targetLocations,
        budgetNrt: Number(budgetNrt),
        rewardRate: 1 / settings.gbPerNrt,
        startDate,
        endDate,
        isRecurring,
        isFeatured,
        featuredFeeNrt: fee,
        customTargetIncentiveUsd: Number(incentive) > 0 ? Number(incentive) : null,
        country: targetLocations[0]?.name?.split(',').pop()?.trim() || 'Global'
      });
      showToast('Campaign successfully launched!', 'success');
      router.back();
    } catch (e: any) {
      showToast(e.message || 'Error launching campaign', 'danger');
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>{store ? 'New Store Campaign' : 'New Campaign'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        
        {/* Service Selection */}
        <View style={styles.section}>
          <Text style={styles.label}>Select Verified Service</Text>
          {services.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>{allServices.length ? 'Your service is waiting for approval. You can launch a campaign once an admin approves it.' : 'You need to create a Service first.'}</Text>
              {!allServices.length && <Pressable accessibilityRole="button" onPress={() => router.push((store ? '/campaigns/create-store-service' : '/campaigns/create-service') as any)} style={{ marginTop: 8 }}><Text style={{ color: colors.accentText, fontWeight: 'bold', textAlign: 'center' }}>Create a service</Text></Pressable>}
            </View>
          ) : (
            <>
              <Pressable onPress={() => setShowServiceDropdown(true)} style={styles.dropdownBtn}>
                <Text style={{ color: selectedService ? colors.textPrimary : colors.textSecondary }}>
                  {selectedService ? `${selectedService.name} (${selectedService.category})` : 'Select a service...'}
                </Text>
                <ChevronDown size={18} color={colors.textSecondary} />
              </Pressable>
            </>
          )}

          <Text style={[styles.label, { marginTop: 16 }]}>Campaign Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Summer Promo"
            placeholderTextColor={colors.textSecondary}
            value={name}
            onChangeText={(v) => updateCampaignDraft({ name: v })}
          />
        </View>

        {/* Target Location */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Target size={16} color={colors.accentText} style={{ marginRight: 8 }} />
            <Text style={styles.cardTitle}>Target Location</Text>
          </View>

          <Pressable onPress={() => setShowMapModal(true)} style={styles.openMapBtn}>
            <MapPin size={16} color={colors.accentText} style={{ marginRight: 8 }} />
            <Text style={styles.openMapBtnText}>Open Map to Select Audience</Text>
          </Pressable>

          {targetLocations.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {targetLocations.map((loc: any) => (
                <View key={loc.id} style={styles.chip}>
                  <MapPin size={12} color={colors.accentText} style={{ marginRight: 4 }} />
                  <Text style={styles.chipText}>{loc.name.split(',')[0]}</Text>
                  <Text style={styles.chipRadius}> · {Math.round(loc.radiusKm)}km</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove" onPress={() => removeLocation(loc.id)} style={{ marginLeft: 6 }}><X size={12} color={colors.textSecondary} /></Pressable>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Budget */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <DollarSign size={16} color={colors.accentText} style={{ marginRight: 8 }} />
            <Text style={styles.cardTitle}>Budget & Reach</Text>
          </View>
          
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text style={styles.label}>Total NRT Budget</Text>
            <Text style={{ fontSize: 10, fontWeight: 'bold', color: colors.accentText }}>Available: {balanceNRT.toLocaleString()} NRT</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[10, 20, 50, 75, 100].map(pct => (
              <Pressable
                key={pct}
                onPress={() => updateCampaignDraft({ budgetNrt: balanceNRT * (pct / 100) })}
                style={styles.pctBtn}
              >
                <Text style={styles.pctBtnText}>{pct === 100 ? 'MAX' : `${pct}%`}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.budgetInputWrapper}>
            <Text style={styles.budgetCurrency}>NRT</Text>
            <TextInput
              style={styles.budgetInput}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor={colors.textSecondary}
              value={budgetNrt ? budgetNrt.toString() : ''}
              onChangeText={(v) => {
                if (v === '') updateCampaignDraft({ budgetNrt: '' });
                else {
                  const num = parseFloat(v);
                  if (!isNaN(num)) updateCampaignDraft({ budgetNrt: num });
                }
              }}
            />
          </View>

          {budgetNrt !== '' && budgetNrt + fee > balanceNRT && (
            <Text style={{ color: colors.error, fontSize: 10, marginTop: 4, fontWeight: 'bold' }}>Insufficient NRT balance</Text>
          )}

          <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: 8 }}>
            Rate: ~1 NRT per {settings.gbPerNrt}GB Data
          </Text>

          {budgetNrt ? (
            <View style={styles.reachBox}>
              <View>
                <Text style={{ fontSize: 10, fontWeight: 'bold', color: colors.accentText, textTransform: 'uppercase' }}>Est. Users Reached</Text>
                <Text style={{ fontSize: 24, fontWeight: 'bold', color: colors.textPrimary }}>{estimatedReach.toLocaleString()}</Text>
              </View>
              <View style={styles.reachIcon}><Target size={24} color={colors.accentText} /></View>
            </View>
          ) : null}

          <View style={{ borderTopWidth: 1, borderTopColor: colors.glassBorder, marginTop: 16, paddingTop: 16, gap: 16 }}>
            <View>
              <Text style={styles.label}>Custom Target User Incentive (USD), optional</Text>
              <TextInput accessibilityLabel="Custom Target User Incentive (USD)" style={styles.input} keyboardType="decimal-pad" placeholder={`Default: ${settings.targetReachCostUsd}`} placeholderTextColor={colors.textSecondary}
                value={incentiveText} onChangeText={(v) => { setIncentiveText(v); const n = parseFloat(v); updateCampaignDraft({ customTargetIncentiveUsd: n > 0 ? n : '' }); }} />
              <Text style={{ fontSize: 10, lineHeight: 15, color: colors.textSecondary, marginTop: 4 }}>A higher value attracts users faster. By default it costs about ${settings.targetReachCostUsd} to reach one user.</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.textPrimary }}>Feature this Campaign</Text>
                <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 2 }}>Pinned to the top of the Available tab for {settings.featuredDurationDays} days.</Text>
                {isFeatured && <Text style={{ fontSize: 11, fontWeight: 'bold', color: colors.amber, marginTop: 4 }}>Extra fee: {settings.featuredCampaignFeeNrt} NRT</Text>}
              </View>
              <Switch accessibilityLabel="Featured campaign" value={isFeatured} onValueChange={(v) => updateCampaignDraft({ isFeatured: v })} trackColor={{ false: colors.glassBorder, true: colors.accentPrimary }} thumbColor="#fff" />
            </View>
          </View>
        </View>

        {/* Schedule */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <CalendarIcon size={16} color={colors.accentText} style={{ marginRight: 8 }} />
              <Text style={styles.cardTitle}>Schedule</Text>
            </View>
            <Pressable onPress={() => updateCampaignDraft({ isRecurring: !isRecurring })} style={[styles.recurringBtn, isRecurring && styles.recurringBtnActive]}>
              <RefreshCw size={12} color={isRecurring ? colors.accentText : colors.textSecondary} style={{ marginRight: 4 }} />
              <Text style={{ fontSize: 10, fontWeight: 'bold', color: isRecurring ? colors.accentText : colors.textSecondary }}>Recurring</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Start Date (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} placeholder="2023-12-01" placeholderTextColor={colors.textSecondary} value={startDate} onChangeText={(v) => updateCampaignDraft({ startDate: v })} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>End Date (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} placeholder="2023-12-31" placeholderTextColor={colors.textSecondary} value={endDate} onChangeText={(v) => updateCampaignDraft({ endDate: v })} />
            </View>
          </View>
        </View>

        <Pressable 
          onPress={handleCreate} 
          disabled={!canCreate || isSubmitting}
          style={[styles.continueBtn, (!canCreate || isSubmitting) && { opacity: 0.5 }]}
        >
          {isSubmitting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.continueText}>Launch Campaign</Text>}
          {!isSubmitting && <ArrowRight size={18} color="#fff" />}
        </Pressable>
      </ScrollView>

      {/* Map Modal */}
      <MapSelectionModal
        isVisible={showMapModal}
        onClose={() => setShowMapModal(false)}
        onSave={handleMapSave}
        initialLocations={targetLocations}
      />

      {/* Service Dropdown Modal */}
      <Modal visible={showServiceDropdown} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.textPrimary }}>Select Service</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowServiceDropdown(false)}><X size={24} color={colors.textPrimary} /></Pressable>
            </View>
            <ScrollView style={{ maxHeight: 300 }}>
              {services.map(s => (
                <Pressable
                  key={s.id}
                  style={[styles.serviceOption, serviceId === s.id && { backgroundColor: 'rgba(167, 139, 250, 0.1)' }]}
                  onPress={() => { updateCampaignDraft({ serviceId: s.id }); setShowServiceDropdown(false); }}
                >
                  <Text style={{ color: colors.textPrimary, fontWeight: serviceId === s.id ? 'bold' : 'normal' }}>
                    {s.name} <Text style={{ color: colors.textSecondary, fontSize: 12 }}>({s.category})</Text>
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
        <ToastHost />
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: colors.textPrimary },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  
  section: { marginBottom: 20 },
  card: { backgroundColor: colors.glass, ...shadows.glass, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder, marginBottom: 16 },
  cardTitle: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  
  label: { fontSize: 10, fontWeight: 'bold', color: colors.textSecondary, textTransform: 'uppercase', marginBottom: 8 },
  input: { backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, color: colors.textPrimary, fontSize: 14, marginBottom: 12 },
  
  emptyBox: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, ...shadows.glass },
  dropdownBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14 },
  
  openMapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', borderWidth: 1, borderColor: colors.accentPrimary, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  openMapBtnText: { color: colors.accentText, fontWeight: '600', fontSize: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16 },
  chipText: { fontSize: 12, color: colors.textPrimary, fontWeight: 'bold' },
  chipRadius: { fontSize: 11, color: colors.textSecondary },

  pctBtn: { flex: 1, paddingVertical: 6, alignItems: 'center', backgroundColor: colors.bgSecondary, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder },
  pctBtnText: { fontSize: 10, fontWeight: 'bold', color: colors.textPrimary },

  budgetInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgSecondary, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 20, paddingHorizontal: 16 },
  budgetCurrency: { fontSize: 16, fontWeight: 'bold', color: colors.textSecondary, marginRight: 8 },
  budgetInput: { flex: 1, color: colors.textPrimary, fontSize: 24, fontWeight: 'bold', paddingVertical: 12 },

  reachBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(167, 139, 250, 0.1)', borderWidth: 1, borderColor: 'rgba(167, 139, 250, 0.2)', padding: 16, borderRadius: 20, marginTop: 12 },
  reachIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(167, 139, 250, 0.2)', alignItems: 'center', justifyContent: 'center' },

  recurringBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.bgSecondary },
  recurringBtnActive: { backgroundColor: 'rgba(167, 139, 250, 0.2)' },

  continueBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill, paddingVertical: 16, borderRadius: 16, marginTop: 12 },
  continueText: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginRight: 8 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.bgPrimary, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  serviceOption: { paddingVertical: 16, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
});
