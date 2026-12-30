// Is this a real computer? The web, desktop and phone apps ask the same. The server decides what to do with the answer.

/** What this browser says about itself. Runs in the background worker, so there is no page and no navigator.webdriver. */
export function deviceChecks() {
  let hardware = '';
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl'), info = gl?.getExtension('WEBGL_debug_renderer_info');
    hardware = String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* no 3D here */ }
  const machine = /VMware|VirtualBox|VBox|Parallels|QEMU|Virtio|Hyper-V|Android Emulator|BlueStacks|Genymotion/i.exec(hardware)?.[0];
  const robot = /HeadlessChrome|PhantomJS/i.test(navigator.userAgent);
  return {
    virtual: robot || !!machine, why: robot ? 'Automated browser' : machine ? `Virtual machine (${machine})` : undefined,
    // Also seen on real computers whose graphics card is switched off, so this only asks for a look.
    unsure: /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i.test(hardware) ? 'No graphics card' : undefined,
    hardware: hardware.slice(0, 120),
  };
}

const CHECK_EVERY = 6 * 60 * 60 * 1000;

/**
 * Has this computer checked, now and then. Returns the device id to report with, or null when nothing may be sent yet.
 * Without its own entry the server files reports under the person's latest device. That is fine for a real computer,
 * but a virtual one must not earn as somebody's phone, so it gets its own entry first.
 */
export async function checkDevice({ url, key, token, device, checks = deviceChecks() }) {
  const user = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub;
  const saved = (await chrome.storage.local.get('nrt_device_check')).nrt_device_check;
  if (saved && saved.user === user && saved.device === device && saved.virtual === checks.virtual && Date.now() - saved.at < CHECK_EVERY) return device;

  const call = (path, body, prefer) => fetch(`${url}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
  });
  try {
    const found = await call(`devices?select=id&user_id=eq.${user}&fingerprint=eq.${encodeURIComponent(device)}`);
    if (!found.ok) throw new Error(`devices ${found.status}`);
    let id = (await found.json())[0]?.id;
    for (let i = 0; !id && checks.virtual && i < 2; i++) {
      const made = await call('devices?select=id', { user_id: user, device_name: 'Browser add-on', device_type: 'other', os: 'Web', fingerprint: device, status: 'active', signal_strength: 100 }, 'return=representation');
      if (made.ok) id = (await made.json())[0]?.id;
      else if (made.status === 409) { // this id belongs to a removed entry or another account
        device = crypto.randomUUID();
        await chrome.storage.local.set({ nrt_device_fingerprint: device });
      } else throw new Error(`new device ${made.status}`);
    }
    if (checks.virtual && !id) throw new Error('no entry');
    if (id) {
      const told = await call('rpc/check_in_device', { p_device_id: id, p_checks: checks });
      if (!told.ok) throw new Error(`check ${told.status}`);
    }
    await chrome.storage.local.set({ nrt_device_check: { user, device, virtual: checks.virtual, at: Date.now() } });
    return device;
  } catch (e) {
    console.warn('[NetReward] Device check:', e.message);
    return checks.virtual ? null : device; // the reports wait in the queue
  }
}
