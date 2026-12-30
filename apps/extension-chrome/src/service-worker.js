import './lib/errors.ts'; // first, so it also sees errors while it starts
import { socialSignIn } from './lib/socialSignIn.js';
import { checkDevice } from './lib/deviceCheck.js';

// NetReward Background Service Worker
// Handles: telemetry metering, badge updates, alarm-based flushing

// Filled in when the extension is built, from the .env file of the project (see vite.config.ts).
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const TRACKING_ENDPOINT = `${SUPABASE_URL}/functions/v1/tracking`;
// Public key: it only identifies the project. The person's own sign-in decides what can be read.
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

// ── State ──────────────────────────────────────────────────────────────────
let isTracking = true;
let bytesUp = 0;
let bytesDown = 0;
let sessionId = crypto.randomUUID();
let sessionStart = Date.now();
let deviceFingerprint = '';
// Joined campaigns: { id, host, game } for a website, { id, network: true } for an internet provider.
let campaigns = [];
let campaignsAt = 0;
let usage = {}; // campaign id -> { session: [up, down], download: [up, down], upload: [up, down] }

// ── Initialization ─────────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  console.log('[NetReward] Extension installed');
  
  // Create flush alarm (every 15 seconds = 0.25 minutes)
  chrome.alarms.create('flush-telemetry', { periodInMinutes: 0.25 });
  
  // Create badge update alarm (every 5 seconds)
  chrome.alarms.create('update-badge', { periodInMinutes: 0.083 });
  
  // Initialize device fingerprint
  chrome.storage.local.get('nrt_device_fingerprint', (result) => {
    if (result.nrt_device_fingerprint) {
      deviceFingerprint = result.nrt_device_fingerprint;
    } else {
      deviceFingerprint = crypto.randomUUID();
      chrome.storage.local.set({ nrt_device_fingerprint: deviceFingerprint });
    }
  });

  // Load tracking state
  chrome.storage.local.get('nrt_tracking_enabled', (result) => {
    isTracking = result.nrt_tracking_enabled !== false;
  });
});

// ── Startup (when browser opens) ────────────────────────────────────────────
chrome.runtime.onStartup.addListener(() => {
  sessionId = crypto.randomUUID();
  sessionStart = Date.now();
  bytesUp = 0;
  bytesDown = 0;

  chrome.storage.local.get('nrt_device_fingerprint', (result) => {
    deviceFingerprint = result.nrt_device_fingerprint || '';
  });
  chrome.storage.local.get('nrt_tracking_enabled', (result) => {
    isTracking = result.nrt_tracking_enabled !== false;
  });
});

// ── Bandwidth Metering ──────────────────────────────────────────────────────
const FILE_TYPES = /octet-stream|zip|x-msdownload|x-msi|x-apple-diskimage|android\.package|x-iso9660|x-7z|x-rar|x-tar|gzip/i;
const BIG_UPLOAD = 5 * 1024 * 1024;

const headerOf = (headers, name) => headers?.find(h => h.name.toLowerCase() === name)?.value;
function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** Count traffic for the campaign whose website the person is on. Other sites count only for an internet provider's campaign. */
function count(details, activity, up, down) {
  bytesUp += up;
  bytesDown += down;
  const page = hostOf(details.type === 'main_frame' ? details.url : details.initiator || details.url);
  const campaign = campaigns.find(c => c.host && (page === c.host || page.endsWith('.' + c.host))) || campaigns.find(c => c.network);
  if (!campaign) return;
  const u = usage[campaign.id] ??= { session: [0, 0], download: [0, 0], upload: [0, 0] };
  u[activity][0] += up;
  u[activity][1] += down;
}
// Track outgoing request sizes (upload estimation)
chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (!isTracking) return;
    const size = parseInt(headerOf(details.requestHeaders, 'content-length') || '200', 10);
    count(details, size > BIG_UPLOAD ? 'upload' : 'session', size, 0);
  },
  { urls: ['<all_urls>'] },
  ['requestHeaders']
);

// Track incoming response sizes (download estimation)
chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (!isTracking) return;
    const size = parseInt(headerOf(details.responseHeaders, 'content-length') || '500', 10);
    const isFile = /attachment/i.test(headerOf(details.responseHeaders, 'content-disposition') || '') ||
      FILE_TYPES.test(headerOf(details.responseHeaders, 'content-type') || '');
    count(details, isFile ? 'download' : 'session', 0, size);
  },
  { urls: ['<all_urls>'] },
  ['responseHeaders']
);

// ── Alarm Handlers ──────────────────────────────────────────────────────────
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'flush-telemetry') {
    flushTelemetry();
  }
  if (alarm.name === 'update-badge') {
    updateBadge();
  }
});

// ── Flush Telemetry ─────────────────────────────────────────────────────────

// Chrome stops an idle worker and clears its variables, so read the saved id whenever it is missing.
async function getFingerprint() {
  if (!deviceFingerprint) {
    const saved = await chrome.storage.local.get('nrt_device_fingerprint');
    deviceFingerprint = saved.nrt_device_fingerprint || crypto.randomUUID();
    await chrome.storage.local.set({ nrt_device_fingerprint: deviceFingerprint });
  }
  return deviceFingerprint;
}

async function getAccessToken() {
  const saved = await chrome.storage.local.get(null);
  const authKey = Object.keys(saved).find(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
  const session = authKey && (typeof saved[authKey] === 'string' ? JSON.parse(saved[authKey]) : saved[authKey]);
  return session?.access_token || null;
}

/** Which campaigns this person joined. Refreshed every 5 minutes and kept for when Chrome restarts the worker. */
async function refreshCampaigns(token) {
  if (!campaignsAt) {
    const saved = await chrome.storage.local.get('nrt_campaigns');
    if (saved.nrt_campaigns) campaigns = saved.nrt_campaigns;
  }
  if (!token || Date.now() - campaignsAt < 5 * 60000) return;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/user_campaigns?select=campaign:campaigns!inner(id,network_id,service:services!service_id(web_url,category))&campaign.status=eq.active&order=enrolled_at.desc`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return;
  campaigns = (await res.json()).map(({ campaign: c }) => c.network_id ? { id: c.id, network: true }
    : { id: c.id, host: hostOf(c.service?.web_url), game: /^games?$|^gaming$/i.test(c.service?.category || '') }).filter(c => c.network || c.host);
  campaignsAt = Date.now();
  await chrome.storage.local.set({ nrt_campaigns: campaigns });
}

let isFlushing = false;

async function flushTelemetry() {
  if (isFlushing) return;
  isFlushing = true;
  try {
    const stored = await chrome.storage.local.get(['nrt_offline_queue', 'nrt_tracking_enabled']);
    isTracking = stored.nrt_tracking_enabled !== false;
    let queue = stored.nrt_offline_queue || [];

    if (isTracking && (bytesUp > 0 || bytesDown > 0)) {
      const device = await getFingerprint();
      const events = Object.entries(usage).flatMap(([id, parts]) => Object.entries(parts).filter(([, [up, down]]) => up + down > 0).map(([activity, [up, down]]) => ({
        device_id: device,
        campaign_id: id,
        session_id: `${sessionId}-${id.slice(0, 8)}-${activity}`,
        activity,
        bytes_up: up,
        bytes_down: down,
        duration_seconds: Math.max(1, Math.round((Date.now() - sessionStart) / 1000)),
        session_start: new Date(sessionStart).toISOString(),
        session_end: new Date().toISOString(),
        ...(campaigns.find(c => c.id === id)?.game ? { gaming_platform: 'web' } : {}),
      })));
      usage = {};
      // The server pays each session id once, so every report needs its own id and its own byte counts.
      bytesUp = 0;
      bytesDown = 0;
      sessionId = crypto.randomUUID();
      sessionStart = Date.now();
      queue = [...queue, ...events].slice(-100); // the server accepts at most 100 events per request
      await chrome.storage.local.set({ nrt_offline_queue: queue });
    }

    const token = await getAccessToken();
    await refreshCampaigns(token);
    if (queue.length === 0) return;

    if (!token) {
      console.log('[NetReward] User not logged in, keeping telemetry for later');
      return;
    }

    const before = await getFingerprint();
    const device = await checkDevice({ url: SUPABASE_URL, key: SUPABASE_KEY, token, device: before });
    if (!device) return;
    if (device !== before) {
      deviceFingerprint = device;
      queue = queue.map(e => ({ ...e, device_id: device }));
    }

    const response = await fetch(TRACKING_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ events: queue }),
    });

    if (response.ok) {
      console.log(`[NetReward] Sent ${queue.length} events`);
      await chrome.storage.local.set({ nrt_offline_queue: [] });
    } else {
      console.warn('[NetReward] Flush failed:', response.status);
    }
  } catch (e) {
    console.warn('[NetReward] Flush error (offline?):', e);
  } finally {
    isFlushing = false;
  }
}

// ── Badge Update ────────────────────────────────────────────────────────────
function updateBadge() {
  if (!isTracking) {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
    return;
  }

  const totalMB = (bytesUp + bytesDown) / (1024 * 1024);
  let text = '';
  if (totalMB >= 1000) {
    text = `${(totalMB / 1024).toFixed(1)}G`;
  } else if (totalMB >= 1) {
    text = `${Math.round(totalMB)}M`;
  } else if (totalMB > 0) {
    text = `${Math.round(totalMB * 1024)}K`;
  }

  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#6366f1' });
}

// ── Message Handlers (from popup) ───────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'SOCIAL_SIGN_IN') {
    socialSignIn(message.provider).then(
      () => chrome.notifications.create({ type: 'basic', iconUrl: 'icons/icon-128.png', title: 'NetReward', message: 'You are signed in.' }, () => sendResponse({ success: true })),
      (e) => sendResponse({ success: false, error: e.message }),
    );
    return true; // answers later
  }

  if (message.type === 'TOGGLE_TRACKING') {
    isTracking = message.enabled;
    chrome.storage.local.set({ nrt_tracking_enabled: isTracking });
    updateBadge();
    sendResponse({ success: true });
  }

  if (message.type === 'GET_STATS') {
    sendResponse({
      bytesUp,
      bytesDown,
      isTracking,
      sessionId,
    });
  }

  if (message.type === 'SET_API_KEY') {
    chrome.storage.local.set({ nrt_sp_api_key: message.apiKey });
    sendResponse({ success: true });
  }

  if (message.type === 'OPEN_SCAN2PAY') {
    // Store pending transaction payload in storage so popup can retrieve it
    chrome.storage.local.set({ pendingScan2Pay: message.payload }, () => {
      // Open the extension popup in a new window/popup
      chrome.windows.create({
        url: 'index.html?scan2pay=true',
        type: 'popup',
        width: 380,
        height: 520,
        focused: true
      });
      sendResponse({ success: true });
    });
    return true; // async
  }

  return true; // Keep message channel open for async response
});
