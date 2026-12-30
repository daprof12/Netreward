import ToastHost from '@/components/ui/ToastHost';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Modal, TextInput, Image } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Badge, Empty } from '@/components/ui/Kit';
import { useThemeColors, shadows } from '@/theme';
import { Clock, Megaphone, Plus, Settings, Play, Pause, Square, Trash2, X, Edit, Users, Loader2, ChevronRight, Search, Filter } from 'lucide-react-native';
import { useSpStore, type SpCampaign } from '@/stores/useSpStore';
import { useStoreStore } from '@/stores/useStoreStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import NrtAmount from '@/components/ui/NrtAmount';
import CampaignAnalyticsModal from '@/components/CampaignAnalyticsModal';

/** The services and campaigns of a service provider, or of a store. */
export default function SpCampaignsView({ store = false }: { store?: boolean }) {
  const colors = useThemeColors();
  const styles = createStyles(colors);
  const router = useRouter();
  const { showToast } = useToastStore();
  const { user } = useAuthStore();

  const useData = (store ? useStoreStore : useSpStore) as typeof useSpStore;
  const { services, campaigns, updateCampaign, stopCampaign, deleteCampaign, deleteService, initialize } = useData();
  const approved = services.some(s => s.verified && s.status === 'active'), { tab } = useLocalSearchParams<{ tab?: string }>();
  const newService = store ? '/campaigns/create-store-service' : '/campaigns/create-service';

  useEffect(() => {
    if (user?.id) {
      initialize(user.id);
    }
  }, [user?.id, initialize]);

  const [activeTab, setActiveTab] = useState<'services' | 'campaigns'>('services');
  useEffect(() => { if (tab === 'services' || tab === 'campaigns') setActiveTab(tab); }, [tab]);
  const [showCreateSheet, setShowCreateSheet] = useState(false);

  const [managingCampaign, setManagingCampaign] = useState<SpCampaign | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [viewingCampaignDetails, setViewingCampaignDetails] = useState<SpCampaign | null>(null);

  const [campaignSearch, setCampaignSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'completed'>('all');

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    confirmVariant: 'danger' | 'warning';
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  const filteredCampaigns = campaigns.filter(campaign => {
    const service = services.find(s => s.id === campaign.serviceId);
    const q = campaignSearch.toLowerCase();
    const matchesSearch = !q || 
      campaign.name.toLowerCase().includes(q) ||
      (service?.name || '').toLowerCase().includes(q) ||
      (campaign.country || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || campaign.status === statusFilter;
    return matchesSearch && matchesStatus;
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleDeleteService = (id: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Service',
      message: 'Are you sure you want to delete this service? All associated campaigns will be stopped.',
      confirmText: 'Delete Service',
      confirmVariant: 'danger',
      onConfirm: () => {
        deleteService(id);
        showToast('Service deleted.', 'success');
      }
    });
  };

  const handleCampaignAction = async (id: string, action: 'pause' | 'resume' | 'stop') => {
    if (action === 'stop') {
      setConfirmDialog({
        isOpen: true,
        title: 'Stop Campaign',
        message: 'Are you sure you want to stop this campaign? Unspent NRT will be refunded. Users keep what they earned and can still claim it.',
        confirmText: 'Stop Campaign',
        confirmVariant: 'danger',
        onConfirm: async () => {
          setIsProcessingAction(true);
          try {
            const result = await stopCampaign(id);
            const refundMsg = result.refundedAmount > 0 ? ` ${result.refundedAmount.toLocaleString()} NRT refunded.` : '';
            showToast(`Campaign stopped.${refundMsg}`, 'success');
            setManagingCampaign(null);
          } catch (e: any) {
            showToast(e.message || 'Error stopping campaign', 'danger');
          } finally {
            setIsProcessingAction(false);
          }
        }
      });
    } else if (action === 'pause') {
      updateCampaign(id, { status: 'paused' });
      showToast('Campaign paused.', 'success');
    } else if (action === 'resume') {
      updateCampaign(id, { status: 'active' });
      showToast('Campaign resumed.', 'success');
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    const campaign = campaigns.find(c => c.id === id);
    const hasUnspent = campaign && campaign.budgetNrt > campaign.spentNrt && campaign.status !== 'completed';
    const msg = hasUnspent
      ? `Delete this campaign? ${(campaign.budgetNrt - campaign.spentNrt).toLocaleString()} NRT unspent budget will be refunded.`
      : 'Are you sure you want to delete this campaign?';

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Campaign',
      message: msg,
      confirmText: 'Delete Campaign',
      confirmVariant: 'danger',
      onConfirm: async () => {
        setIsProcessingAction(true);
        try {
          await deleteCampaign(id);
          showToast('Campaign deleted.', 'success');
          setManagingCampaign(null);
        } catch (e: any) {
          showToast(e.message || 'Error deleting campaign', 'danger');
        } finally {
          setIsProcessingAction(false);
        }
      }
    });
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Campaign Manager</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={() => setShowCreateSheet(true)} style={styles.addBtn}>
          <Plus size={20} color="#fff" />
        </Pressable>
      </View>

      {/* Tabs */}
      <View style={styles.tabContainer}>
        {(['services', 'campaigns'] as const).map(tab => (
          <Pressable
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={[styles.tabBtn, activeTab === tab && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive, { textTransform: 'capitalize' }]}>{tab}{store && (tab === 'services' ? services : campaigns).length ? `  ${(tab === 'services' ? services : campaigns).length}` : ''}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        {activeTab === 'services' && (
          <View style={{ gap: 12 }}>
            {services.length > 0 && !approved && (
              <View style={{ flexDirection: 'row', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(245,158,11,0.2)', backgroundColor: 'rgba(245,158,11,0.05)' }}>
                <Clock size={16} color={colors.amber} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.textPrimary }}>Awaiting Approval</Text>
                  <Text style={{ fontSize: 12, lineHeight: 18, marginTop: 2, color: colors.textSecondary }}>An admin is checking your service. Once it is approved you get your API key and can create campaigns.</Text>
                </View>
              </View>
            )}
            {services.length === 0 ? (
              <Empty icon={Settings} title={store ? 'No store services yet' : 'No services yet'} message="Create a service to get your API key and start campaigns." action={{ label: store ? 'Create Store Service' : 'Create Service', onPress: () => router.push(newService as any) }} />
            ) : (
              services.map(service => (
                <View key={service.id} style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 }}>
                    <View style={styles.cardIconWrapper}>
                      {service.logoUrl || (service as any).logo_url ? (
                        <Image source={{ uri: service.logoUrl || (service as any).logo_url }} style={{ width: '100%', height: '100%', borderRadius: 12 }} />
                      ) : (
                        <Text style={styles.cardIconText}>{service.name[0]?.toUpperCase()}</Text>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{service.name}</Text>
                      <Text style={styles.cardMeta}>{service.category === 'All' ? 'All Categories' : service.category}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 12 }}>
                    {service.status === 'suspended' ? <Badge tone="red">Suspended</Badge> : service.verified && service.status === 'active' ? <Badge tone="green">Approved</Badge> : <Badge tone="amber">Pending</Badge>}
                    <Pressable accessibilityRole="button" accessibilityLabel="Edit" onPress={() => router.push(`/campaigns/edit-${store ? 'store-' : ''}service/${service.id}` as any)}><Edit size={18} color={colors.textSecondary} /></Pressable>
                    {!store && <Pressable accessibilityRole="button" accessibilityLabel="Delete" onPress={() => handleDeleteService(service.id)}><Trash2 size={18} color="#ef4444" /></Pressable>}
                  </View>
                  </View>
                  {store && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                      {([['🌐 Web', service.webUrl], ['🤖 Android', service.androidUrl], ['🍎 iOS', service.iosUrl], ['🐧 Linux', (service as { linuxUrl?: string }).linuxUrl]] as const).filter(([, url]) => url).map(([label]) => (
                        <Text key={label} style={{ fontSize: 12, fontWeight: '500', color: colors.textSecondary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.bgSecondary, overflow: 'hidden' }}>{label}</Text>
                      ))}
                    </View>
                  )}
                  {store && !!service.description && <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 18, marginTop: 8, color: colors.textSecondary }}>{service.description}</Text>}
                </View>
              ))
            )}
          </View>
        )}

        {activeTab === 'campaigns' && (
          <View style={{ gap: 12 }}>
            {campaigns.length > 0 && (
              <View style={{ marginBottom: 8 }}>
                <View style={styles.searchBar}>
                  <Search size={16} color={colors.textSecondary} style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder="Search campaigns..."
                    placeholderTextColor={colors.textSecondary}
                    value={campaignSearch}
                    onChangeText={setCampaignSearch}
                    style={styles.searchInput}
                  />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row' }}>
                  {(['all', 'active', 'paused', 'completed'] as const).map(s => {
                    const count = s === 'all' ? campaigns.length : campaigns.filter(c => c.status === s).length;
                    const isActive = statusFilter === s;
                    return (
                      <Pressable key={s} onPress={() => setStatusFilter(s)} style={[styles.filterChip, isActive && styles.filterChipActive]}>
                        <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{s} ({count})</Text>
                      </Pressable>
                    )
                  })}
                </ScrollView>
              </View>
            )}

            {filteredCampaigns.length === 0 ? (
              campaigns.length ? <Text style={styles.emptyText}>No campaigns match your filters.</Text>
                : !approved ? <Empty icon={Settings} title="Service Approval Required" message="You need one approved service before you can create campaigns." action={{ label: 'View Services', onPress: () => setActiveTab('services') }} />
                : <Empty icon={Megaphone} title="No campaigns yet" message="Set a budget. Customers earn from it when they use you." action={{ label: 'Create Campaign', onPress: () => router.push((store ? '/campaigns/create-store' : '/campaigns/create-campaign') as any) }} />
            ) : (
              filteredCampaigns.map(campaign => {
                const service = services.find(s => s.id === campaign.serviceId);
                const budgetPct = Math.min((campaign.spentNrt / (campaign.budgetNrt || 1)) * 100, 100);

                return (
                  <View key={campaign.id} style={styles.card}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <View style={styles.cardIconWrapper}>
                          {campaign.logo_url ? (
                            <Image source={{ uri: campaign.logo_url }} style={{ width: '100%', height: '100%', borderRadius: 12 }} />
                          ) : (
                            <Text style={styles.cardIconText}>{service?.name[0] || '?'}</Text>
                          )}
                        </View>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.cardTitle}>{campaign.name}</Text>
                          <Text style={styles.cardMeta} numberOfLines={1}>{campaign.status} • {service?.name}</Text>
                        </View>
                      </View>
                      <Pressable onPress={() => setManagingCampaign(campaign)} style={styles.manageBtn}>
                        <Text style={styles.manageBtnText}>Manage</Text>
                      </Pressable>
                    </View>

                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${budgetPct}%` }]} />
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <NrtAmount value={campaign.spentNrt} style={{ fontSize: 12, color: colors.textSecondary }} />
                        <Text style={{ fontSize: 12, color: colors.textSecondary }}> Spent</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <NrtAmount value={campaign.budgetNrt} style={{ fontSize: 12, color: colors.textSecondary }} />
                        <Text style={{ fontSize: 12, color: colors.textSecondary }}> Budget</Text>
                      </View>
                    </View>

                    <Pressable onPress={() => setViewingCampaignDetails(campaign)} style={styles.analyticsBtn}>
                      <Text style={styles.analyticsBtnText}>View Analytics</Text>
                      <ChevronRight size={14} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                )
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* Create Selection Sheet */}
      <Modal visible={showCreateSheet} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: 40 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create New</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowCreateSheet(false)} style={{ padding: 4 }}>
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
            <View style={{ padding: 20, flexDirection: 'row', gap: 16 }}>
              <Pressable 
                onPress={() => { setShowCreateSheet(false); router.push(newService as any); }} 
                style={styles.createOption}
              >
                <View style={[styles.createIconBg, { backgroundColor: 'rgba(167, 139, 250, 0.1)' }]}>
                  <Settings size={28} color="#a78bfa" />
                </View>
                <Text style={styles.createOptionText}>{store ? 'Store Service' : 'Service API'}</Text>
              </Pressable>
              
              <Pressable 
                onPress={() => { setShowCreateSheet(false); router.push((store ? '/campaigns/create-store' : '/campaigns/create-campaign') as any); }} 
                style={styles.createOption}
              >
                <View style={[styles.createIconBg, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
                  <Users size={28} color="#10b981" />
                </View>
                <Text style={styles.createOptionText}>Campaign</Text>
              </Pressable>
            </View>
          </View>
        </View>
        <ToastHost />
      </Modal>

      {/* Manage Campaign Sheet */}
      <Modal visible={!!managingCampaign} transparent animationType="fade">
        <View style={styles.modalOverlayCenter}>
          <View style={styles.manageModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Manage {managingCampaign?.name}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => !isProcessingAction && setManagingCampaign(null)} style={{ padding: 4 }}>
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
            <View style={{ padding: 16, gap: 12 }}>
              {managingCampaign?.status === 'paused' ? (
                <Pressable onPress={() => handleCampaignAction(managingCampaign.id, 'resume')} disabled={isProcessingAction} style={styles.actionBtn}>
                  <View style={[styles.actionIconBg, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}><Play size={16} color="#10b981" /></View>
                  <Text style={styles.actionText}>Resume Campaign</Text>
                </Pressable>
              ) : managingCampaign?.status === 'active' ? (
                <Pressable onPress={() => handleCampaignAction(managingCampaign.id, 'pause')} disabled={isProcessingAction} style={styles.actionBtn}>
                  <View style={[styles.actionIconBg, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}><Pause size={16} color="#f59e0b" /></View>
                  <Text style={styles.actionText}>Pause Campaign</Text>
                </Pressable>
              ) : null}

              {managingCampaign?.status !== 'completed' && (
                <Pressable onPress={() => handleCampaignAction(managingCampaign!.id, 'stop')} disabled={isProcessingAction} style={styles.actionBtn}>
                  <View style={[styles.actionIconBg, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
                    {isProcessingAction ? <ActivityIndicator size="small" color="#ef4444" /> : <Square size={16} color="#ef4444" />}
                  </View>
                  <View>
                    <Text style={styles.actionText}>Stop Campaign</Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>Refunds unspent NRT. Users keep what they earned.</Text>
                  </View>
                </Pressable>
              )}

              {!store && <Pressable 
                onPress={() => { setManagingCampaign(null); router.push(`/campaigns/edit-campaign/${managingCampaign?.id}` as any); }} 
                disabled={isProcessingAction} 
                style={styles.actionBtn}
              >
                <View style={[styles.actionIconBg, { backgroundColor: 'rgba(167, 139, 250, 0.1)' }]}><Edit size={16} color="#a78bfa" /></View>
                <Text style={styles.actionText}>Edit Campaign Details</Text>
              </Pressable>}

              <Pressable onPress={() => handleDeleteCampaign(managingCampaign!.id)} disabled={isProcessingAction} style={[styles.actionBtn, { marginTop: 8, borderColor: 'rgba(239, 68, 68, 0.2)', borderWidth: 1 }]}>
                <View style={[styles.actionIconBg, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}><Trash2 size={16} color="#ef4444" /></View>
                <Text style={[styles.actionText, { color: colors.error }]}>Delete Campaign</Text>
              </Pressable>
            </View>
          </View>
        </View>
        <ToastHost />
      </Modal>

      {/* Confirmation Dialog */}
      <Modal visible={!!confirmDialog?.isOpen} transparent animationType="fade">
        <View style={styles.modalOverlayCenter}>
          <View style={[styles.manageModal, { alignItems: 'center', padding: 24 }]}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 12 }}>{confirmDialog?.title}</Text>
            <Text style={{ fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 20 }}>{confirmDialog?.message}</Text>
            <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
              <Pressable onPress={() => setConfirmDialog(null)} style={[styles.confirmBtn, { backgroundColor: colors.bgPrimary }]}><Text style={{ color: colors.textPrimary, fontWeight: 'bold' }}>Cancel</Text></Pressable>
              <Pressable 
                onPress={() => { if (confirmDialog?.onConfirm) { confirmDialog.onConfirm(); setConfirmDialog(null); } }}
                style={[styles.confirmBtn, { backgroundColor: confirmDialog?.confirmVariant === 'danger' ? '#ef4444' : '#f59e0b' }]}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>{confirmDialog?.confirmText}</Text>
              </Pressable>
            </View>
          </View>
        </View>
        <ToastHost />
      </Modal>

      {/* Analytics Modal */}
      {viewingCampaignDetails && (
        <CampaignAnalyticsModal
          campaign={viewingCampaignDetails}
          onClose={() => setViewingCampaignDetails(null)}
        />
      )}
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  headerTitle: { fontSize: 24, letterSpacing: -0.6, fontWeight: 'bold', color: colors.textPrimary },
  addBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
  
  tabContainer: { flexDirection: 'row', backgroundColor: colors.bgSecondary, borderRadius: 16, padding: 4, marginBottom: 16 },
  tabBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 14 },
  tabBtnActive: { backgroundColor: colors.bgPrimary },
  tabText: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary },
  tabTextActive: { color: colors.textPrimary },

  emptyText: { textAlign: 'center', color: colors.textSecondary, marginTop: 40, fontSize: 14 },

  card: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.glassBorder },
  cardIconWrapper: { width: 48, height: 48, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.glassBorder, marginRight: 12 },
  cardIconText: { fontSize: 20, fontWeight: 'bold', color: colors.textPrimary, textTransform: 'uppercase' },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 2 },
  cardMeta: { fontSize: 12, color: colors.textSecondary, textTransform: 'capitalize' },
  
  verifiedBadge: { backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  verifiedText: { fontSize: 12, fontWeight: 'bold', color: colors.success },

  manageBtn: { backgroundColor: 'rgba(167, 139, 250, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, height: 28, justifyContent: 'center' },
  manageBtnText: { fontSize: 12, fontWeight: 'bold', color: colors.accentText },

  progressTrack: { height: 6, backgroundColor: colors.bgSecondary, borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
  progressFill: { height: '100%', backgroundColor: colors.accentFill, borderRadius: 3 },
  analyticsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.glassBorder },
  analyticsBtnText: { fontSize: 12, fontWeight: 'bold', color: colors.textPrimary, marginRight: 4 },

  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: colors.glassBorder, marginBottom: 12 },
  searchInput: { flex: 1, color: colors.textPrimary, fontSize: 14 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.bgSecondary, marginRight: 8, borderWidth: 1, borderColor: colors.glassBorder },
  filterChipActive: { backgroundColor: colors.accentFill, borderColor: colors.accentPrimary },
  filterChipText: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, textTransform: 'capitalize' },
  filterChipTextActive: { color: '#fff' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalOverlayCenter: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: colors.bgPrimary, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  manageModal: { backgroundColor: colors.bgPrimary, borderRadius: 24, width: '100%', maxWidth: 360, borderWidth: 1, borderColor: colors.glassBorder },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  
  createOption: { flex: 1, backgroundColor: colors.glass, ...shadows.glass, padding: 20, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: colors.glassBorder },
  createIconBg: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  createOptionText: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },

  actionBtn: { flexDirection: 'row', alignItems: 'center', padding: 12, backgroundColor: colors.bgSecondary, borderRadius: 20 },
  actionIconBg: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  actionText: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  confirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 20, alignItems: 'center' },
});
