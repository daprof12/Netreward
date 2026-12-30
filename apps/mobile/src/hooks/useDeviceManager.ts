import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { buildDeviceName, detectDeviceType, detectOS, deviceChecks, newId, onScreen, savedDeviceId, saveDeviceId, serverPlace, type DeviceKind } from '@/lib/platform';
import { useAuthStore } from '@/stores/useAuthStore';

interface DeviceInfo {
  name: string;
  type: DeviceKind;
  os: string;
  ip: string;
  country: string;
  isp: string;
  fingerprint: string;
  isLinkedToCurrentUser: boolean;
  isLinkedToOtherUser: boolean;
  deviceId?: string;
}

let isDeviceRegistrationRunning = false;
let registeredUserId: string | null = null;
let cachedDeviceInfo: DeviceInfo | null = null; // persist across remounts

/** The internet provider this computer is connected to, as far as we know. */
export const detectedProvider = () => cachedDeviceInfo?.isp ?? '';

// Bridge so Devices.tsx can update the cache immediately after linking
// without needing a full hook remount.
if (typeof window !== 'undefined') {
  (window as any).__nrtPatchDeviceCache = (patch: Partial<DeviceInfo>) => {
    if (cachedDeviceInfo) {
      cachedDeviceInfo = { ...cachedDeviceInfo, ...patch };
    }
  };
}

// ── Geo / ISP detection with fallback chain ─────────────────────────────────

/** fetch that gives up after some time. Not every phone knows AbortSignal.timeout. */
function ask(url: string, ms: number) {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return fetch(url, { signal: stop.signal });
}

async function getGeoData(): Promise<{ ip: string; country: string; isp: string }> {
  // 1. Our own server, where the app uses it
  try {
    const place = await serverPlace();
    if (place) return place;
  } catch { /* ignore */ }

  // 2. ipapi.co — works on most networks
  try {
    const res = await ask('https://ipapi.co/json/', 5000);
    if (res.ok) {
      const d = await res.json();
      if (d.ip && !d.error) {
        return {
          ip: d.ip,
          country: d.country_name || 'Unknown',
          isp: d.org || d.asn || 'Unknown ISP',
        };
      }
    }
  } catch { /* ignore */ }

  // 3. ip-api.com — free, works well on mobile (HTTP, but we use HTTPS proxy)
  try {
    const res = await ask('https://ip-api.com/json/?fields=status,message,country,org,query', 5000);
    if (res.ok) {
      const d = await res.json();
      if (d.status === 'success') {
        return {
          ip: d.query || '0.0.0.0',
          country: d.country || 'Unknown',
          isp: d.org || 'Unknown ISP',
        };
      }
    }
  } catch { /* ignore */ }

  // 4. ipinfo.io — fallback
  try {
    const res = await ask('https://ipinfo.io/json', 5000);
    if (res.ok) {
      const d = await res.json();
      return {
        ip: d.ip || '0.0.0.0',
        country: d.country || 'Unknown',
        isp: d.org || 'Unknown ISP',
      };
    }
  } catch { /* ignore */ }

  // 5. Last resort — just get the IP
  try {
    const res = await ask('https://api.ipify.org?format=json', 4000);
    if (res.ok) {
      const d = await res.json();
      return { ip: d.ip || '0.0.0.0', country: 'Unknown', isp: 'Unknown ISP' };
    }
  } catch { /* ignore */ }

  return { ip: '0.0.0.0', country: 'Unknown', isp: 'Unknown ISP' };
}

/** Tells the server whether this is a real device. The server decides what to do with it. */
export async function checkInDevice(deviceId: string) {
  const { error } = await supabase.rpc('check_in_device', { p_device_id: deviceId, p_checks: await deviceChecks() });
  if (error) console.warn('Device check:', error.message);
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useDeviceManager() {
  const { user } = useAuthStore();
  const [currentDevice, setCurrentDevice] = useState<DeviceInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!user) return;

    // Restore from cache immediately (avoids blank state on remount)
    if (registeredUserId === user.id && cachedDeviceInfo) {
      setCurrentDevice(cachedDeviceInfo);
      return;
    }

    // Prevent duplicate concurrent executions
    if (isDeviceRegistrationRunning) return;

    const detectAndRegisterDevice = async () => {
      isDeviceRegistrationRunning = true;
      setIsLoading(true);

      try {
        // 1. Detect device type & OS (synchronous — always works)
        const deviceType = detectDeviceType();
        const os = detectOS();
        const name = buildDeviceName(os, deviceType);

        // 2. Get geo / ISP data (async with fallback chain)
        const geoData = await getGeoData();

        const deviceInfo = { name, type: deviceType, os, ...geoData };

        // Show basic info immediately while we check linkage
        setCurrentDevice({
          ...deviceInfo,
          fingerprint: '',
          isLinkedToCurrentUser: false,
          isLinkedToOtherUser: false,
        });

        // 3. Update user country if not set
        try {
          const { data: userData } = await supabase
            .from('users')
            .select('country')
            .eq('id', user.id)
            .maybeSingle();
          if (userData && (!userData.country || userData.country === 'Unknown') && geoData.country !== 'Unknown') {
            await supabase.from('users').update({ country: geoData.country }).eq('id', user.id);
          }
        } catch { /* ignore RLS errors */ }

        // 4. Persistent hardware fingerprint
        let fingerprint = await savedDeviceId();
        if (!fingerprint) {
          fingerprint = newId();
          await saveDeviceId(fingerprint);
        }

        // 5. Check device linkage in DB
        const { data: existingDevice } = await supabase
          .from('devices')
          .select('id, user_id')
          .eq('fingerprint', fingerprint)
          .maybeSingle();

        const isLinkedToCurrentUser = existingDevice?.user_id === user.id;
        const isLinkedToOtherUser = !!(existingDevice && existingDevice.user_id !== user.id);

        const finalDeviceInfo: DeviceInfo = {
          ...deviceInfo,
          fingerprint,
          isLinkedToCurrentUser: !!isLinkedToCurrentUser,
          isLinkedToOtherUser,
          deviceId: existingDevice?.id,
        };

        setCurrentDevice(finalDeviceInfo);
        cachedDeviceInfo = finalDeviceInfo; // cache for future remounts

        // 6. Keep existing linked device fresh
        if (isLinkedToCurrentUser && existingDevice) {
          await supabase.from('devices').update({
            status: 'active',
            ip_address: geoData.ip,
            country: geoData.country,
            isp_name: geoData.isp,
            updated_at: new Date().toISOString(),
          }).eq('id', existingDevice.id);
          await checkInDevice(existingDevice.id);
        }

        registeredUserId = user.id;
      } catch (error) {
        console.error('Device manager error:', error);
      } finally {
        isDeviceRegistrationRunning = false;
        setIsLoading(false);
      }
    };

    detectAndRegisterDevice();
  }, [user?.id]);

  useEffect(() => {
    if (!currentDevice?.deviceId || !currentDevice?.isLinkedToCurrentUser) return;

    return onScreen((visible) => {
      supabase.from('devices').update(visible ? { status: 'active', updated_at: new Date().toISOString() } : { status: 'offline' }).eq('id', currentDevice.deviceId).then();
    });
  }, [currentDevice?.deviceId, currentDevice?.isLinkedToCurrentUser]);

  return { currentDevice, isLoading };
}
