// What only a browser can do. The phone app has its own version of this file with the same names, so everything else can be shared.
export type DeviceKind = 'phone' | 'laptop' | 'tablet' | 'desktop' | 'other';

/** Is this the phone app? The browser and the desktop app are not. */
export const inPhoneApp = false;
export const newId = () => crypto.randomUUID();

const DEVICE = 'nrt_device_fingerprint';
/** The number this device got the first time, or nothing. */
export const savedDeviceId = async (): Promise<string | null> => localStorage.getItem(DEVICE);
export const saveDeviceId = async (id: string) => localStorage.setItem(DEVICE, id);

/** Runs when someone comes back to the app or the internet returns. Gives a function that stops it. */
export function onReturn(run: (seconds?: number) => void) {
  const back = () => { if (!document.hidden) run(); };
  window.addEventListener('online', back); document.addEventListener('visibilitychange', back);
  return () => { window.removeEventListener('online', back); document.removeEventListener('visibilitychange', back); };
}

/** Tells whether the app is on screen. Gives a function that stops it. */
export function onScreen(change: (visible: boolean) => void) {
  const seen = () => change(document.visibilityState !== 'hidden'), closing = () => change(false);
  document.addEventListener('visibilitychange', seen); window.addEventListener('beforeunload', closing);
  return () => { document.removeEventListener('visibilitychange', seen); window.removeEventListener('beforeunload', closing); };
}

/** The place as our own server sees it. The browser asks the public services instead. */
export const serverPlace = async (): Promise<{ ip: string; country: string; isp: string } | null> => null;

export function detectDeviceType(): DeviceKind {
  const ua = navigator.userAgent;

  // Modern browsers: navigator.userAgentData (Chrome 90+, Edge 90+)
  const uaData = (navigator as any).userAgentData;
  if (uaData?.mobile === true) return 'phone';
  if (uaData?.mobile === false && !uaData?.platform?.toLowerCase().includes('mobile')) {
    // Could still be tablet — fall through to UA check
  }

  // iPad iOS 13+ reports as desktop — use pointer coarseness + screen ratio
  const isTouchDevice = navigator.maxTouchPoints > 1;
  const isLargeScreen = Math.min(window.screen.width, window.screen.height) >= 768;

  if (/ipad/i.test(ua)) return 'tablet';
  if (isTouchDevice && isLargeScreen && /macintosh/i.test(ua)) return 'tablet'; // iPad 13+
  if (/tablet|playbook|silk/i.test(ua)) return 'tablet';
  if (isTouchDevice && !isLargeScreen) return 'phone';
  if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry|opera mini/i.test(ua)) return 'phone';
  if (/android/i.test(ua) && !/tablet/i.test(ua)) {
    // Android without "tablet" in UA — check screen size
    return isLargeScreen ? 'tablet' : 'phone';
  }

  return 'laptop';
}

export function detectOS(): string {
  const ua = navigator.userAgent;
  const platform = (navigator as any).userAgentData?.platform || navigator.platform || '';

  if (/iPhone|iPad|iPod/.test(ua) || /^iP/.test(platform)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Win/.test(platform) || /Win/.test(ua)) return 'Windows';
  if (/Mac/.test(platform) || /Macintosh/.test(ua)) return 'macOS';
  if (/Linux/.test(platform) || /Linux/.test(ua)) return 'Linux';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  return 'Unknown OS';
}

export function buildDeviceName(os: string, type: DeviceKind): string {
  const typeName = { phone: 'Phone', tablet: 'Tablet', laptop: 'Laptop', desktop: 'Desktop', other: 'Device' }[type];
  // Try to get brand from UA
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  const samsungMatch = ua.match(/SM-[A-Z0-9]+/);
  if (samsungMatch) return `Samsung ${samsungMatch[0]}`;
  const pixelMatch = ua.match(/Pixel [0-9a-zA-Z ]+/);
  if (pixelMatch) return pixelMatch[0].trim();
  return `${os} ${typeName}`;
}

/** What this browser says about itself. The server decides what to do with it. */
export async function deviceChecks() {
  let hardware = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl'), info = gl?.getExtension('WEBGL_debug_renderer_info');
    hardware = String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* no 3D here */ }
  const machine = /VMware|VirtualBox|VBox|Parallels|QEMU|Virtio|Hyper-V|Android Emulator|BlueStacks|Genymotion/i.exec(hardware)?.[0];
  const robot = navigator.webdriver === true || /HeadlessChrome|PhantomJS/i.test(navigator.userAgent);
  return {
    virtual: robot || !!machine, why: robot ? 'Automated browser' : machine ? `Virtual machine (${machine})` : undefined,
    // Also seen on real computers whose graphics card is switched off, so this only asks for a look.
    unsure: /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i.test(hardware) ? 'No graphics card' : undefined,
    hardware: hardware.slice(0, 120),
  };
}
