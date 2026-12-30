import { useQuery } from '@tanstack/react-query';
import ToastHost from '@/components/ui/ToastHost';
import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Modal, Dimensions } from 'react-native';
import { Pressable } from '@/components/ui/Tap';
import { useThemeColors, shadows } from '@/theme';
import { Link2, Gamepad2, Tv, Smartphone, Laptop, Plus, Wifi, WifiOff, ChevronRight, X, Monitor, Tablet, Check, Activity, MapPin, Trash2, AlertTriangle } from 'lucide-react-native';
import WebViewChart from '@/components/WebViewChart';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/stores/useAuthStore';
import { isConnection, useDevices } from '@/hooks/useDevices';
import { getDeviceRules, virtualBadge } from '@/lib/deviceRules';
import { useDeviceManager } from '@/hooks/useDeviceManager';
import { useUserDeviceStats, useDeviceSummaries, TimeFilter } from '@/hooks/useDeviceAnalytics';
import { formatNrtText } from '@/lib/formatNrt';
import MeasureCard from '@/components/MeasureCard';
import NrtAmount from '@/components/ui/NrtAmount';
import { Button } from '@/components/ui/Kit';

const { width: screenWidth } = Dimensions.get('window');

const getDeviceIcon = (type: string) => {
  switch (type) {
    case 'laptop': return Laptop;
    case 'desktop': return Monitor;
    case 'tablet': return Tablet;
    case 'console': return Gamepad2;
    case 'tv': return Tv;
    default: return Smartphone;
  }
};

const getDynamicStatus = (updatedAt?: string, dbStatus?: string, createdAt?: string): 'active' | 'idle' | 'offline' => {
  if (dbStatus === 'offline' || dbStatus === 'disconnected') {
    return 'offline';
  }
  const timeStr = updatedAt || createdAt;
  if (!timeStr) return 'offline';
  const diffMs = Date.now() - new Date(timeStr).getTime();
  const diffMin = diffMs / 60000;
  if (diffMin < 5) return 'active';
  if (diffMin < 15) return 'idle';
  return 'offline';
};

export default function UserDevicesView() {
  const router = useRouter();
  const colors = useThemeColors();
  const styles = createStyles(colors);

  const [timeFilter, setTimeFilter] = useState<TimeFilter>('24H');
  const { data: stats } = useUserDeviceStats(timeFilter);
  const currentData = stats?.chartData || [];
  const summary = stats?.summary || { totalData: 0, totalNrt: 0 };

  const [showAddDevice, setShowAddDevice] = useState(false);
  const { currentDevice } = useDeviceManager();
  const [deviceToRemove, setDeviceToRemove] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState(false);

  const { devices, addDevice, removeDevice, isAdding, isRemoving, isLoading } = useDevices();
  const { data: rules } = useQuery({ queryKey: ['device_rules'], queryFn: getDeviceRules, staleTime: 5 * 60_000, retry: false });
  const { data: summaries = {} } = useDeviceSummaries(timeFilter);

  const sortedDevices = useMemo(() => {
    if (!devices) return [];
    const current = devices.filter(d => d.fingerprint === currentDevice?.fingerprint);
    const others = devices.filter(d => d.fingerprint !== currentDevice?.fingerprint);
    
    const sortFn = (a: any, b: any) => {
      if (isConnection(a) !== isConnection(b)) return isConnection(a) ? 1 : -1; // connections after the devices
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      const validA = Number.isNaN(timeA) ? 0 : timeA;
      const validB = Number.isNaN(timeB) ? 0 : timeB;
      return validB - validA;
    };

    return [...current.sort(sortFn), ...others.sort(sortFn)];
  }, [devices, currentDevice?.fingerprint]);

  const handleLinkDevice = async () => {
    if (!currentDevice || isAdding) return;
    try {
      await addDevice({
        device_name: currentDevice.name,
        device_type: currentDevice.type,
        os: currentDevice.os,
        isp_name: currentDevice.isp,
        country: currentDevice.country,
        fingerprint: currentDevice.fingerprint,
      });

      setAddSuccess(true);
      setTimeout(() => {
        setAddSuccess(false);
        setShowAddDevice(false);
      }, 1800);
    } catch (err: any) {
      console.error('Failed to link device', err);
    }
  };

  const handleRemoveDevice = async () => {
    if (!deviceToRemove || isRemoving) return;
    try {
      await removeDevice(deviceToRemove);
      setDeviceToRemove(null);
    } catch (err) {
      console.error('Failed to remove device', err);
    }
  };

  const hasChartData = currentData.length > 0 && !currentData.every(d => d.data === 0 && d.nrt === 0);
  
  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Devices</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={() => setShowAddDevice(true)} style={styles.addBtn}>
          <Plus size={20} color="#fff" />
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        
        <MeasureCard style={{ marginBottom: 16 }} />

        {/* Stats & Chart Card */}
        <View style={styles.chartCard}>
          <View style={styles.statsRow}>
            <View>
              <Text style={styles.statLabel}>Data Consumed</Text>
              <Text style={styles.statValueGB}>{Number(summary.totalData).toFixed(6)} GB</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.statLabel}>NRT Earned</Text>
              <NrtAmount value={summary.totalNrt} style={styles.statValueNRT} />
            </View>
          </View>

          {/* Time Filter */}
          <View style={styles.timeFilterContainer}>
            {(['24H', '7D', '1M', 'ALL'] as TimeFilter[]).map((f) => (
              <Pressable
                key={f}
                onPress={() => setTimeFilter(f)}
                style={[styles.timeFilterBtn, timeFilter === f && styles.timeFilterBtnActive]}
              >
                <Text style={[styles.timeFilterText, timeFilter === f && styles.timeFilterTextActive]}>{f}</Text>
              </Pressable>
            ))}
          </View>

          {/* Chart */}
          <View style={styles.chartWrapper}>
            {hasChartData ? (
              <WebViewChart
                data={currentData}
                xKey="time"
                series={[
                  { key: 'data', color: '#10b981', name: 'Data (GB)' },
                  { key: 'nrt', color: '#a78bfa', name: 'NRT Earned' }
                ]}
                height={180}
                type="area"
              />
            ) : (
              <View style={styles.emptyChart}>
                <Activity size={24} color={colors.textTertiary} style={{ marginBottom: 8 }} />
                <Text style={styles.emptyChartTitle}>No Device Data</Text>
                <Text style={styles.emptyChartText}>Connect devices to start tracking data usage and NRT earnings.</Text>
              </View>
            )}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#10b981' }]} />
              <Text style={styles.legendText}>Data (GB)</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#a78bfa' }]} />
              <Text style={styles.legendText}>NRT Earned</Text>
            </View>
          </View>
        </View>

        {/* Connected Devices */}
        <Text style={styles.sectionTitle}>Connected</Text>
        <View style={styles.devicesList}>
          {isLoading ? (
            <ActivityIndicator size="large" color={colors.accentText} style={{ marginTop: 20 }} />
          ) : sortedDevices.length === 0 ? (
            <View style={styles.emptyDevices}>
              <Smartphone size={32} color={colors.textTertiary} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyChartTitle}>No Devices Found</Text>
              <Text style={styles.emptyChartText}>Add a device to start tracking data usage and earning NRT rewards.</Text>
            </View>
          ) : sortedDevices.map(device => {
            const isCurrent = device.fingerprint === currentDevice?.fingerprint;
            const dynamicStatus = isCurrent ? 'active' : getDynamicStatus(device.updated_at, device.status, device.created_at);
            const connection = isConnection(device);
            const DeviceIcon = connection ? Link2 : getDeviceIcon(device.device_type);
            const devSummary = summaries[device.id];

            return (
              <Pressable key={device.id} onPress={() => router.push(`/devices/${device.id}` as any)} style={[
                styles.deviceCard, 
                dynamicStatus === 'active' && styles.deviceCardActive,
                dynamicStatus === 'idle' && { borderColor: 'rgba(245, 158, 11, 0.5)' }
              ]}>
                {dynamicStatus === 'active' && <View style={[styles.activeIndicator, { backgroundColor: colors.accentFill }]} />}
                {dynamicStatus === 'idle' && <View style={[styles.activeIndicator, { backgroundColor: '#f59e0b' }]} />}
                
                <Pressable accessibilityRole="button" accessibilityLabel="Delete" onPress={() => setDeviceToRemove(device.id)} style={styles.removeBtnAbs}>
                  <Trash2 size={16} color={colors.textSecondary} />
                </Pressable>

                <View style={styles.deviceCardInner}>
                  <View style={[
                    styles.deviceIconWrapper, 
                    dynamicStatus === 'active' ? styles.iconActive : dynamicStatus === 'idle' ? { backgroundColor: 'rgba(245, 158, 11, 0.1)' } : styles.iconInactive
                  ]}>
                    <DeviceIcon size={24} color={dynamicStatus === 'active' ? colors.accentPrimary : dynamicStatus === 'idle' ? '#f59e0b' : colors.textSecondary} />
                  </View>
                  <View style={styles.deviceInfo}>
                    <View style={styles.deviceNameRow}>
                      <Text style={styles.deviceName} numberOfLines={1} ellipsizeMode="tail">{connection ? device.device_name.replace(/^Linked: /, '') : device.device_name}</Text>
                      {device.fingerprint === currentDevice?.fingerprint && (
                        <View style={styles.thisDeviceBadge}>
                          <Text style={styles.thisDeviceText}>THIS DEVICE</Text>
                        </View>
                      )}
                    </View>
                    {connection ? <Text style={styles.metaText}>Partner connection, for all your devices there</Text> :
                    <View style={styles.deviceMetaRow}>
                      <View style={[
                        styles.metaBadge, 
                        dynamicStatus === 'active' ? styles.metaBadgeActive : dynamicStatus === 'idle' ? { backgroundColor: 'rgba(245, 158, 11, 0.1)' } : styles.metaBadgeInactive
                      ]}>
                        {dynamicStatus === 'offline' ? <WifiOff size={10} color={colors.textSecondary} /> : <Wifi size={10} color={dynamicStatus === 'active' ? colors.accentPrimary : '#f59e0b'} />}
                        <Text style={[
                          styles.metaBadgeText, 
                          dynamicStatus === 'active' ? { color: colors.accentText } : dynamicStatus === 'idle' ? { color: colors.amber } : { color: colors.textSecondary }
                        ]}>
                          <Text style={{ textTransform: 'capitalize' }}>{dynamicStatus}</Text>
                        </Text>
                      </View>
                      <View style={[styles.metaRowItem, { maxWidth: 100 }]}>
                        <MapPin size={10} color={colors.accentText} style={{ marginRight: 4 }} />
                        <Text style={styles.metaText} numberOfLines={1}>{device.country || 'Unknown'}</Text>
                      </View>
                      <Text style={styles.metaDot}>•</Text>
                      <Text style={styles.metaText}>
                        {device.partner_name ? `Used with ${device.partner_name}` : device.isp_name || 'Unknown ISP'}
                      </Text>
                      <Text style={styles.metaDot}>•</Text>
                      <Text style={styles.metaText}>
                        {devSummary ? devSummary.total_data_gb.toFixed(6) : '0.00'} GB
                      </Text>
                    </View>
                    }
                    {device.trust === 'virtual' || device.trust === 'blocked' ? <Text style={[styles.metaText, { color: '#ef4444' }]}>{device.trust === 'virtual' ? virtualBadge(rules) : 'Blocked, does not earn'}{device.trust_note ? `: ${device.trust_note}` : ''}</Text>
                      : device.trust === 'check' ? <Text style={[styles.metaText, { color: colors.amber }]}>Being checked</Text>
                        : device.trust === 'ok' && !device.partner_name ? <Text style={[styles.metaText, { color: colors.accentText }]}>Real device</Text> : null}
                    </View>
                  <View style={styles.deviceRight}>
                    <NrtAmount value={devSummary ? devSummary.total_nrt_earned : 0} showSign style={styles.deviceNrt} />
                    <ChevronRight size={16} color={colors.textSecondary} />
                  </View>
                  </View>
                </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Add Device Modal */}
      <Modal visible={showAddDevice} transparent animationType="slide" onRequestClose={() => setShowAddDevice(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Manage Devices</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowAddDevice(false)} style={styles.closeBtn}>
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
              <Text style={styles.modalSectionLabel}>Current Detected Device</Text>
              {currentDevice ? (
                <View style={styles.detectedCard}>
                  <View style={styles.detectedRow}>
                    <View style={styles.detectedIcon}>
                      {(() => { const CurIcon = getDeviceIcon(currentDevice.type); return <CurIcon size={20} color={colors.accentText} />; })()}
                    </View>
                    <View>
                      <Text style={styles.detectedName}>{currentDevice.name}</Text>
                      <Text style={styles.detectedMeta}>{currentDevice.os} • {currentDevice.isp}</Text>
                    </View>
                  </View>

                  {currentDevice.isLinkedToCurrentUser ? (
                    <View style={styles.linkedBadge}>
                      <Check size={14} color="#10b981" style={{ marginRight: 6 }} />
                      <Text style={styles.linkedBadgeText}>This device is linked and active</Text>
                    </View>
                  ) : currentDevice.isLinkedToOtherUser ? (
                    <View style={styles.conflictBadge}>
                      <AlertTriangle size={14} color="#f59e0b" style={{ marginRight: 6 }} />
                      <Text style={styles.conflictBadgeText}>This device is registered to another user account.</Text>
                    </View>
                  ) : (
                    <Pressable 
                      style={[styles.linkBtn, (isAdding || addSuccess) && { opacity: 0.7 }]}
                      onPress={handleLinkDevice}
                      disabled={isAdding || addSuccess}
                    >
                      {isAdding ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : addSuccess ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Check size={16} color="#fff" style={{ marginRight: 6 }} />
                          <Text style={styles.linkBtnText}>Device Linked!</Text>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Plus size={16} color="#fff" style={{ marginRight: 6 }} />
                          <Text style={styles.linkBtnText}>Link This Device</Text>
                        </View>
                      )}
                    </Pressable>
                  )}
                </View>
              ) : (
                <View style={[styles.detectedCard, { alignItems: 'center', justifyContent: 'center' }]}>
                  <ActivityIndicator size="small" color={colors.textSecondary} />
                  <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 8 }}>Detecting device...</Text>
                </View>
              )}

              <Text style={[styles.modalSectionLabel, { marginTop: 24 }]}>Your Linked Devices</Text>
              {devices?.length === 0 ? (
                <View style={styles.emptyLinked}>
                  <Text style={styles.emptyLinkedText}>No devices linked yet.</Text>
                </View>
              ) : (
                devices?.map(dev => {
                  const DevIcon = getDeviceIcon(dev.device_type);
                  const isCurrent = dev.fingerprint === currentDevice?.fingerprint;
                  return (
                    <View key={dev.id} style={styles.linkedItem}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <View style={styles.linkedItemIcon}>
                          <DevIcon size={16} color={colors.textSecondary} />
                        </View>
                        <View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.linkedItemName}>{dev.device_name}</Text>
                            {isCurrent && <View style={styles.thisDeviceBadge}><Text style={styles.thisDeviceText}>CURRENT</Text></View>}
                          </View>
                          <Text style={[styles.linkedItemStatus, { textTransform: 'capitalize' }]}>{getDynamicStatus(dev.updated_at, dev.status, dev.created_at)}</Text>
                        </View>
                      </View>
                      <Pressable accessibilityRole="button" accessibilityLabel="Delete" onPress={() => setDeviceToRemove(dev.id)} style={{ padding: 8 }}>
                        <Trash2 size={16} color={colors.textSecondary} />
                      </Pressable>
                    </View>
                  )
                })
              )}
            </ScrollView>
          </View>
        </View>
        <ToastHost />
      </Modal>

      {/* Remove Modal */}
      <Modal visible={!!deviceToRemove} transparent animationType="fade">
        <View style={styles.removeOverlay}>
          <View style={styles.removeModal}>
            <View style={styles.removeIconWrapper}>
              <AlertTriangle size={24} color="#ef4444" />
            </View>
            <Text style={styles.removeTitle}>Remove Device?</Text>
            <Text style={styles.removeText}>{devices?.find(d => d.id === deviceToRemove)?.partner_name
                  ? 'Use on this device stops earning. Your other devices go on. Connect the partner again if you want this one back.'
                  : devices?.find(d => d.id === deviceToRemove)?.fingerprint?.startsWith('member:')
                  ? 'This is your connection to a partner. Removing it stops their reports, so you earn nothing there until you connect again. What you already earned stays.'
                  : 'It stops earning NRT for your account. What you already earned stays, and you can add it again later.'}</Text>
            <View style={styles.removeActions}>
              <Button kind="secondary" onPress={() => !isRemoving && setDeviceToRemove(null)} style={{ flex: 1 }}>Cancel</Button>
              <Button kind="danger" busy={isRemoving} onPress={handleRemoveDevice} style={{ flex: 1 }}>Remove</Button>
            </View>
          </View>
        </View>
        <ToastHost />
      </Modal>

    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  headerTitle: { fontSize: 24, letterSpacing: -0.6, fontWeight: 'bold', color: colors.textPrimary },
  addBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
  
  chartCard: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.glassBorder, marginBottom: 24 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  statLabel: { fontSize: 13, color: colors.textSecondary, fontWeight: 'bold', marginBottom: 4 },
  statValueGB: { fontSize: 22, fontWeight: '900', color: colors.textPrimary },
  statValueNRT: { fontSize: 22, fontWeight: '900', color: colors.accentText },
  
  timeFilterContainer: { flexDirection: 'row', backgroundColor: colors.bgSecondary, borderRadius: 16, padding: 4, marginBottom: 16 },
  timeFilterBtn: { flex: 1, paddingVertical: 6, alignItems: 'center', borderRadius: 14 },
  timeFilterBtnActive: { backgroundColor: colors.accentFill },
  timeFilterText: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary },
  timeFilterTextActive: { color: '#fff' },

  chartWrapper: { height: 180, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  emptyChart: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  emptyChartTitle: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 4 },
  emptyChartText: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', paddingHorizontal: 20 },

  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: colors.textSecondary },

  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 16 },
  devicesList: { flex: 1 },
  emptyDevices: { alignItems: 'center', paddingVertical: 40, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 20, borderWidth: 1, borderColor: colors.glassBorder, borderStyle: 'dashed' },
  
  deviceCard: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' },
  deviceCardActive: { borderColor: 'rgba(16, 185, 129, 0.5)' },
  activeIndicator: { position: 'absolute', top: 0, right: 0, width: 4, height: '100%', backgroundColor: colors.accentFill },
  removeBtnAbs: { position: 'absolute', top: 6, right: 8, padding: 10, zIndex: 10 },
  deviceCardInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  deviceIconWrapper: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  iconActive: { backgroundColor: 'rgba(16, 185, 129, 0.1)' },
  iconInactive: { backgroundColor: colors.bgSecondary },
  
  deviceInfo: { flex: 1, marginRight: 10, overflow: 'hidden' },
  deviceNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  deviceName: { fontSize: 15, fontWeight: 'bold', color: colors.textPrimary, flexShrink: 1 },
  thisDeviceBadge: { backgroundColor: 'rgba(16, 185, 129, 0.2)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, flexShrink: 0 },
  thisDeviceText: { fontSize: 12, fontWeight: 'bold', color: colors.accentText },
  deviceMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  metaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 14, flexShrink: 0 },
  metaBadgeActive: { backgroundColor: 'rgba(16, 185, 129, 0.1)' },
  metaBadgeInactive: { backgroundColor: colors.bgSecondary },
  metaBadgeText: { fontSize: 12, fontWeight: 'bold' },
  metaRowItem: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, maxWidth: 70 },
  metaText: { fontSize: 12, color: colors.textSecondary },
  metaDot: { fontSize: 12, color: colors.textSecondary },
  
  deviceRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0, marginTop: 24 },
  deviceNrt: { fontSize: 13, fontWeight: 'bold', color: colors.accentText },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.bgPrimary, borderTopLeftRadius: 24, borderTopRightRadius: 24, height: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.glassBorder },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  
  modalSectionLabel: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 12 },
  detectedCard: { backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.glassBorder },
  detectedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  detectedIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(16, 185, 129, 0.1)', alignItems: 'center', justifyContent: 'center' },
  detectedName: { fontSize: 15, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 2 },
  detectedMeta: { fontSize: 12, color: colors.textSecondary },
  linkedBadge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingVertical: 10, borderRadius: 16 },
  linkedBadgeText: { fontSize: 12, fontWeight: 'bold', color: colors.success },
  conflictBadge: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: 'rgba(245, 158, 11, 0.1)', padding: 12, borderRadius: 16 },
  conflictBadgeText: { fontSize: 12, color: colors.amber, flex: 1 },
  linkBtn: { backgroundColor: colors.accentFill, paddingVertical: 12, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  linkBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },

  emptyLinked: { padding: 20, backgroundColor: colors.glass, ...shadows.glass, borderRadius: 16, alignItems: 'center' },
  emptyLinkedText: { fontSize: 13, color: colors.textSecondary },
  linkedItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.glass, ...shadows.glass, padding: 12, borderRadius: 20, marginBottom: 12, borderWidth: 1, borderColor: colors.glassBorder },
  linkedItemIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bgSecondary, alignItems: 'center', justifyContent: 'center' },
  linkedItemName: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  linkedItemStatus: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },

  removeOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  removeModal: { width: '100%', maxWidth: 320, backgroundColor: colors.bgPrimary, borderRadius: 24, padding: 24, alignItems: 'center' },
  removeIconWrapper: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(239, 68, 68, 0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  removeTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 8 },
  removeText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 20 },
  removeActions: { flexDirection: 'row', gap: 12, width: '100%' },
  removeCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 20, backgroundColor: colors.bgSecondary, alignItems: 'center' },
  removeCancelText: { fontSize: 14, fontWeight: 'bold', color: colors.textPrimary },
  removeConfirmBtn: { flex: 1, paddingVertical: 12, borderRadius: 20, backgroundColor: '#ef4444', alignItems: 'center' },
  removeConfirmText: { fontSize: 14, fontWeight: 'bold', color: '#fff' },
});
