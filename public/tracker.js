(function() {
  const currentScript = document.currentScript;
  if (!currentScript) return;

  // Reports are sent with a pass: a short-lived permission for one linked member, which YOUR SERVER
  // asks NetReward for. Point data-pass-url at the address on your site that returns { "pass": "..." },
  // or call NetRewardTracker.setPass(pass). No key or secret belongs in a web page.
  const passUrl = currentScript.getAttribute('data-pass-url');
  const endpoint = currentScript.getAttribute('data-endpoint') || 'https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1/tracking';
  // Optional: gaming platform identifier (e.g. 'steam', 'playstation', 'xbox')
  // Set this on the script tag if embedding on a gaming platform:
  //   <script data-gaming-platform="steam" ...></script>
  const category = currentScript.getAttribute('data-category') || 'other';
  let gamingPlatform = currentScript.getAttribute('data-gaming-platform') || null;

  const pageFetch = window.fetch.bind(window); // our own requests are not counted as usage
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const MAX_WAITING = 100;

  // Tells this browser apart from the visitor's other devices, so each one is listed in their NetReward app.
  let deviceId = null;
  try {
    deviceId = localStorage.getItem('nrt_device');
    if (!deviceId) localStorage.setItem('nrt_device', deviceId = newId());
  } catch { /* storage is blocked: the report counts without a device */ }
  const device = deviceId ? { id: deviceId, ...(navigator.webdriver ? { virtual: true } : {}) } : undefined;

  class Tracker {
    constructor() {
      this.waiting = []; // reports not accepted yet; resent with the same session_id, so never paid twice
      this.sending = false;
      this.stopped = false;
      this.pass = null;
      this.currentSessionId = newId();
      this.sessionStart = Date.now();
      this.bytesUp = 0;
      this.bytesDown = 0;
      this.moved = { download: [0, 0], upload: [0, 0] }; // files, kept apart from real use: they don't earn

      setInterval(() => this.flush(), 60000);
      // Phones often close a page without 'pagehide', so a hidden page reports too.
      window.addEventListener('pagehide', () => this.leave());
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.leave(); });
    }

    report(up, down) {
      this.bytesUp += up;
      this.bytesDown += down;
    }

    /** A file the visitor downloads or uploads (an installer, an update, a backup). Call it yourself for transfers this script can't see. */
    reportTransfer(activity, up, down) {
      const m = this.moved[activity === 'upload' ? 'upload' : 'download'];
      m[0] += up;
      m[1] += down;
    }

    /** Use this instead of data-pass-url when your page already has a pass. */
    setPass(pass) {
      this.pass = pass || null;
      this.stopped = false;
    }

    /** For a game that runs on more than one platform: steam, playstation, xbox, ... */
    setGamingPlatform(platform) {
      if (platform === gamingPlatform) return;
      this.closeSession();
      gamingPlatform = platform || null;
    }

    async getPass() {
      if (this.pass || !passUrl) return this.pass;
      const res = await pageFetch(passUrl, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (res.ok) this.pass = (await res.json()).pass || null;
      return this.pass;
    }

    closeSession() {
      const parts = [['session', this.bytesUp, this.bytesDown], ...Object.entries(this.moved).map(([k, [u, d]]) => [k, u, d])];
      for (const [activity, u, d] of parts) {
        const up = Math.floor(u), down = Math.floor(d);
        if (up + down <= 0) continue;
        this.waiting.push({
          session_id: activity === 'session' ? this.currentSessionId : this.currentSessionId + '-' + activity,
          activity,
          bytes_up: up,
          bytes_down: down,
          duration_seconds: Math.max(1, Math.floor((Date.now() - this.sessionStart) / 1000)),
          session_start: new Date(this.sessionStart).toISOString(),
          session_end: new Date().toISOString(),
          ...(gamingPlatform ? { gaming_platform: gamingPlatform } : {}),
        });
        if (this.waiting.length > MAX_WAITING) this.waiting.shift();
      }
      this.bytesUp = 0;
      this.bytesDown = 0;
      this.moved = { download: [0, 0], upload: [0, 0] };
      this.currentSessionId = newId();
      this.sessionStart = Date.now();
    }

    /**
     * The page is closing. A normal request needs a permission check first (CORS), which a closing page doesn't finish, so this one goes
     * without headers. There is no answer: if the page stays open after all, the next flush sends the same reports and they count once.
     */
    leave() {
      this.closeSession();
      if (this.stopped || !this.pass || !this.waiting.length) return;
      const last = this.waiting[this.waiting.length - 1];
      if (last === this.leftWith) return; // both events fire when a page closes
      this.leftWith = last;
      navigator.sendBeacon(endpoint, JSON.stringify({ pass: this.pass, device, events: this.waiting }));
    }

    async flush() {
      this.closeSession();
      if (this.stopped || !this.waiting.length || this.sending) return;
      this.sending = true;
      const events = this.waiting.slice();
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          const pass = await this.getPass();
          if (!pass) return; // not signed in, or not linked: nothing is sent
          const res = await pageFetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-nrt-pass': pass },
            body: JSON.stringify({ device, events }),
          });
          if (res.status === 401) { this.pass = null; continue; } // expired: ask for a new one
          if (res.status === 403) { this.stopped = true; console.warn('[NetReward] Reporting is turned off for this service.'); return; }
          if (!res.ok) return; // busy or down: try again next time
          this.waiting = this.waiting.filter(w => !events.includes(w));
          const refused = ((await res.json()).results || []).filter(r => r.status === 'error');
          if (refused.length) console.warn('[NetReward] Not counted:', refused.map(r => r.message).join('; '));
          return;
        }
      } catch {
        // offline: the reports stay in line
      } finally {
        this.sending = false;
      }
    }
  }

  const isFile = (type, disposition) => /attachment/i.test(disposition || '') ||
    /octet-stream|zip|x-msdownload|x-msi|x-apple-diskimage|android\.package|x-iso9660|x-7z|x-rar|x-tar|gzip/i.test(type || '');
  const BIG_UPLOAD = 5 * 1024 * 1024;
  function count(up, down, type, disposition) {
    if (up > BIG_UPLOAD) { tracker.reportTransfer('upload', up, 0); up = 0; }
    if (isFile(type, disposition)) { tracker.reportTransfer('download', 0, down); down = 0; }
    tracker.report(up, down);
  }

  const tracker = new Tracker();
  window.NetRewardTracker = tracker;

  function startMeasuring() {
    // Always apply fetch and XHR monkey-patching as a baseline for all categories
    // This ensures we catch Web Audio API buffer fetches and API calls even in streaming apps.
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
      const reqSize = args[1] && args[1].body ? new Blob([args[1].body]).size : 0;
      try {
        const res = await originalFetch.apply(this, args);
        const clone = res.clone();
        clone.blob().then(blob => {
          count(reqSize, blob.size, res.headers.get('content-type'), res.headers.get('content-disposition'));
        }).catch(() => {});
        return res;
      } catch (e) {
        count(reqSize, 0);
        throw e;
      }
    };

    const originalXHR = window.XMLHttpRequest.prototype.send;
    window.XMLHttpRequest.prototype.send = function(body) {
      const reqSize = body ? new Blob([body]).size : 0;
      this.addEventListener('load', function() {
        const resSize = this.responseText ? new Blob([this.responseText]).size : 0;
        count(reqSize, resSize, this.getResponseHeader('content-type'), this.getResponseHeader('content-disposition'));
      });
      return originalXHR.apply(this, arguments);
    };

    if (category === 'streaming') {
      // Monitor audio/video elements
      let activeMedia = new Map();

      const trackMedia = (media) => {
        if (activeMedia.has(media)) return;
        activeMedia.set(media, true);

        let lastTime = media.currentTime;
        media.addEventListener('timeupdate', () => {
          const diff = media.currentTime - lastTime;
          if (diff > 0 && !media.paused) {
            // Assume 320kbps for audio, 4Mbps for video if not specified
            let bitrate = parseInt(media.getAttribute('data-bitrate'));
            if (isNaN(bitrate)) {
              bitrate = media.tagName === 'VIDEO' ? 4000000 : 320000;
            }
            const bytes = (diff * bitrate) / 8;
            tracker.report(bytes * 0.05, bytes); // 5% up, 100% down
          }
          lastTime = media.currentTime;
        });
      };

      // Find existing media elements
      document.querySelectorAll('audio, video').forEach(trackMedia);

      // Watch for dynamically added media
      const observer = new MutationObserver((mutations) => {
        mutations.forEach(m => {
          m.addedNodes.forEach(node => {
            if (node.tagName === 'AUDIO' || node.tagName === 'VIDEO') trackMedia(node);
            else if (node.querySelectorAll) node.querySelectorAll('audio, video').forEach(trackMedia);
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });

    } else if (category === 'gaming') {
      // Monkey-patch WebSocket for game traffic measurement
      const OrigWebSocket = window.WebSocket;
      window.WebSocket = function(...args) {
        const ws = new OrigWebSocket(...args);
        const origSend = ws.send;
        ws.send = function(data) {
          const size = typeof data === 'string' ? data.length * 2 : (data.byteLength || data.size || 0);
          tracker.report(size, 0);
          return origSend.apply(this, arguments);
        };
        ws.addEventListener('message', (e) => {
          const size = typeof e.data === 'string' ? e.data.length * 2 : (e.data.byteLength || e.data.size || 0);
          tracker.report(0, size);
        });
        return ws;
      };

      // Passive activity tracking for games without WebSockets (or in addition to WebSockets)
      let lastActivityTime = Date.now();
      const recordActivity = () => {
        lastActivityTime = Date.now();
      };
      
      window.addEventListener('click', recordActivity, { passive: true });
      window.addEventListener('keydown', recordActivity, { passive: true });
      window.addEventListener('touchstart', recordActivity, { passive: true });
      
      // Throttle mousemove to avoid performance overhead
      let mouseMoveTimeout;
      window.addEventListener('mousemove', () => {
        if (!mouseMoveTimeout) {
          recordActivity();
          mouseMoveTimeout = setTimeout(() => { mouseMoveTimeout = null; }, 2000);
        }
      }, { passive: true });

      // Periodically report baseline gaming bandwidth if user is active and window has focus.
      // Enforce logical cap (250 KB/s). Let's use a safe 20 KB/s down, 2 KB/s up.
      const BASELINE_DOWN_BYTES_PER_SEC = 20 * 1024; // 20 KB/s
      const BASELINE_UP_BYTES_PER_SEC = 2 * 1024;   // 2 KB/s
      const REPORT_INTERVAL_MS = 5000;
      
      setInterval(() => {
        const isActive = (Date.now() - lastActivityTime) < 30000; // Active within last 30s
        const hasFocus = document.hasFocus();
        if (isActive && hasFocus) {
          const seconds = REPORT_INTERVAL_MS / 1000;
          tracker.report(
            BASELINE_UP_BYTES_PER_SEC * seconds,
            BASELINE_DOWN_BYTES_PER_SEC * seconds
          );
        }
      }, REPORT_INTERVAL_MS);

    } else if (category === 'browsing' || category === 'ecommerce' || category === 'social') {
      // Use Performance Resource Timing API for browsing/ecommerce/social traffic
      let lastEntryIndex = 0;
      setInterval(() => {
        const entries = performance.getEntriesByType('resource');
        let down = 0;
        for (let i = lastEntryIndex; i < entries.length; i++) {
          down += entries[i].transferSize || entries[i].decodedBodySize || 0;
        }
        lastEntryIndex = entries.length;
        tracker.report(down * 0.1, down); // Estimate 10% up
      }, 5000);
    }

  }

  startMeasuring();
})();
