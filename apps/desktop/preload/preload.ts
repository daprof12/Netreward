import { contextBridge, ipcRenderer } from 'electron';

/** Listens to one message and returns a function that stops listening. */
function listen<T>(channel: string, callback: (data: T) => void) {
  const handler = (_event: Electron.IpcRendererEvent, data: T) => callback(data);
  ipcRenderer.on(channel, handler);
  return () => { ipcRenderer.removeListener(channel, handler); };
}

// Expose safe APIs to the renderer (web app)
contextBridge.exposeInMainWorld('electronAPI', {
  // Tray stats
  updateTrayStats: (stats: { gbTracked: number; nrtEarned: number; isActive: boolean }) => {
    ipcRenderer.send('update-tray-stats', stats);
  },

  // Notifications
  showNotification: (title: string, body: string) => {
    ipcRenderer.send('show-notification', { title, body });
  },

  // Platform info
  getPlatform: () => ipcRenderer.invoke('get-platform'),

  // Listen for tracking toggle from tray
  onTrackingToggled: (callback: (enabled: boolean) => void) => listen('tracking-toggled', callback),

  // Bandwidth tracking
  onNetworkStats: (callback: (stats: { rxBytes: number; txBytes: number }) => void) => listen('network-stats-update', callback),

  // Auto-Updater
  onUpdaterEvent: (callback: (event: { type: string; info?: any }) => void) => listen('updater-event', callback),
  installUpdate: () => ipcRenderer.send('install-update'),

  // Answer of Google or Apple, sent back from the browser
  onSocialSignIn: (callback: (link: string) => void) => listen('social-signin', callback),

  // Scan2Pay Deep Link
  onScan2Pay: (callback: (sessionId: string) => void) => listen('open-scan2pay', callback),

  // Errors of the program itself, also from the last time it ran
  onAppError: (callback: (e: { message: string; stack?: string }) => void) => listen('app-error', callback),

  // Check if running in Electron
  isElectron: true,
});
