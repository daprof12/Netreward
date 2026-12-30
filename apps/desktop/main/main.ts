import { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, Notification, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { autoUpdater } from 'electron-updater';
import * as si from 'systeminformation';

// ── State ───────────────────────────────────────────────────────────────────
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let pendingLink: string | null = null;
const developing = !app.isPackaged && (process.env.NODE_ENV === 'development' || process.argv.includes('--dev'));
// Started with the computer: only the tray icon, no window.
const startWithComputer = (on: boolean) => app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });

// Tracking stats (updated by renderer via IPC)
let trackingStats = { gbTracked: 0, nrtEarned: 0, isActive: true, activeService: '' };

// ── Prevent Multiple Instances & Protocol ─────────────────────────────────────
// Errors of this program, outside the page. They are kept on disk, because the page that sends them may be gone.
const errorFile = () => path.join(app.getPath('userData'), 'app-errors.json');
let lastErrors: { message: string; stack?: string }[] = [];
function noteError(message: string, stack?: string) {
  try {
    lastErrors = [...lastErrors, { message, stack }].slice(-5);
    fs.writeFileSync(errorFile(), JSON.stringify(lastErrors));
    setTimeout(sendErrors, 1000);
  } catch { /* a full disk must not cause the next error */ }
}
function sendErrors() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isLoading() || mainWindow.webContents.isCrashed() || !lastErrors.length) return;
  for (const e of lastErrors) mainWindow.webContents.send('app-error', e);
  lastErrors = [];
  fs.rmSync(errorFile(), { force: true });
}
// Only listens: Electron still shows its own message.
process.on('uncaughtExceptionMonitor', (e) => noteError(e?.message ?? String(e), e?.stack));
process.on('unhandledRejection', (e: any) => { console.error(e); noteError(e?.message ?? String(e), e?.stack); });
app.on('render-process-gone', (_event, _contents, d) => { if (d.reason !== 'clean-exit' && d.reason !== 'killed') noteError(`The page stopped: ${d.reason}`); });
app.on('child-process-gone', (_event, d) => { if (d.reason !== 'clean-exit' && d.reason !== 'killed') noteError(`Part of the program stopped: ${d.type}, ${d.reason}`); });

// Register custom protocol for netreward:// URIs
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('netreward', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('netreward');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine, _workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    
    // Windows/Linux URL handling
    const url = commandLine.find(arg => arg.startsWith('netreward://'));
    if (url) {
      handleProtocolUrl(url);
    }
  });
}

function handleProtocolUrl(url: string) {
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.host === 'auth' && mainWindow) {
      mainWindow.webContents.send('social-signin', url);
      mainWindow.show();
      mainWindow.focus();
      return;
    }
    if (parsedUrl.host === 'pay' && parsedUrl.searchParams.has('session')) {
      const sessionId = parsedUrl.searchParams.get('session');
      if (sessionId && mainWindow) {
        mainWindow.webContents.send('open-scan2pay', sessionId);
        mainWindow.show();
        mainWindow.focus();
      }
    }
  } catch (e) {
    console.error('Failed to parse protocol URL', e);
  }
}

/** Other websites, such as payment pages, open in the person's own browser and never inside the app. */
function openOutside(url: string) {
  if (/^https:\/\//i.test(url) || /^mailto:/i.test(url)) void shell.openExternal(url);
}

// ── Create Main Window ──────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'NetReward',
    backgroundColor: '#0a0a0f',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    icon: path.join(__dirname, '../assets/icons/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    show: false,
  });

  const isOwnPage = (url: string) => url.startsWith(developing ? 'http://localhost:5173' : 'file://');
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isOwnPage(url)) return;
    event.preventDefault();
    openOutside(url);
  });
  // A netreward:// link that started the app: open it once the page can listen.
  mainWindow.webContents.once('did-finish-load', () => {
    const link = pendingLink ?? process.argv.find(arg => arg.startsWith('netreward://'));
    pendingLink = null;
    if (link) handleProtocolUrl(link);
  });

  // What went wrong now or the last time, once the page can listen
  mainWindow.webContents.on('did-finish-load', () => {
    try { if (!lastErrors.length) lastErrors = JSON.parse(fs.readFileSync(errorFile(), 'utf8')); } catch { /* there were none */ }
    sendErrors();
  });

  // Load the Vite dev server or built files
  if (developing) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    // In production, load the built web app
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) mainWindow?.show();
  });

  // CRITICAL: Minimize to tray instead of closing
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();

      // macOS: hide dock icon when minimized to menu bar
      if (process.platform === 'darwin') {
        app.dock?.hide();
      }
    }
  });
}

// ── System Tray ─────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, '../assets/icons/icon.png');
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });

  tray = new Tray(icon);
  tray.setToolTip('NetReward — Tracking Active');

  updateTrayMenu();

  // Left-click: toggle window visibility
  tray.on('click', () => {
    if (mainWindow?.isVisible()) {
      mainWindow.hide();
      if (process.platform === 'darwin') app.dock?.hide();
    } else {
      mainWindow?.show();
      mainWindow?.focus();
      if (process.platform === 'darwin') app.dock?.show();
    }
  });
}

function updateTrayMenu() {
  const contextMenu = Menu.buildFromTemplate([
    {
      label: `📊 ${trackingStats.gbTracked.toFixed(6)} GB tracked — ${trackingStats.nrtEarned.toFixed(10)} NRT`,
      enabled: false,
    },
    {
      label: trackingStats.activeService ? `🚀 Active Campaign: ${trackingStats.activeService}` : '📡 No campaign is active',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: trackingStats.isActive ? '🟢 Tracking Active' : '🔴 Tracking Paused',
      type: 'checkbox',
      checked: trackingStats.isActive,
      click: () => {
        trackingStats.isActive = !trackingStats.isActive;
        mainWindow?.webContents.send('tracking-toggled', trackingStats.isActive);
        updateTrayMenu();
      },
    },
    {
      label: 'Open Dashboard',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
        if (process.platform === 'darwin') app.dock?.show();
      },
    },
    { type: 'separator' },
    {
      label: 'Start on Boot',
      type: 'checkbox',
      checked: app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin,
      click: (menuItem) => startWithComputer(menuItem.checked),
    },
    { type: 'separator' },
    {
      label: 'Quit NetReward',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray?.setContextMenu(contextMenu);

  // Update tooltip
  tray?.setToolTip(
    trackingStats.isActive
      ? `NetReward — ${trackingStats.gbTracked.toFixed(6)} GB | ${trackingStats.nrtEarned.toFixed(10)} NRT`
      : 'NetReward — Tracking Paused'
  );
}

// ── IPC Handlers ────────────────────────────────────────────────────────────
function setupIPC() {
  // Update tray stats from renderer
  ipcMain.on('update-tray-stats', (_event, stats: { gbTracked: number; nrtEarned: number; isActive: boolean; activeService?: string }) => {
    trackingStats = { ...trackingStats, ...stats };
    updateTrayMenu();
  });

  // Show native notification
  ipcMain.on('show-notification', (_event, data: { title: string; body: string }) => {
    new Notification(data).show();
  });

  // Get platform info
  ipcMain.handle('get-platform', () => ({
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion(),
  }));

  // Auto-updater install
  ipcMain.on('install-update', () => {
    autoUpdater.quitAndInstall();
  });
}

// ── Auto-Updater ────────────────────────────────────────────────────────────
function setupAutoUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    mainWindow?.webContents.send('updater-event', { type: 'checking' });
  });
  autoUpdater.on('update-available', (info) => {
    mainWindow?.webContents.send('updater-event', { type: 'available', info });
  });
  autoUpdater.on('update-not-available', (info) => {
    mainWindow?.webContents.send('updater-event', { type: 'not-available', info });
  });
  autoUpdater.on('error', (err) => {
    mainWindow?.webContents.send('updater-event', { type: 'error', info: err.message });
  });
  autoUpdater.on('download-progress', (progressObj) => {
    mainWindow?.webContents.send('updater-event', { type: 'progress', info: progressObj });
  });
  autoUpdater.on('update-downloaded', (info) => {
    mainWindow?.webContents.send('updater-event', { type: 'downloaded', info });
  });

  // Check on startup
  if (app.isPackaged) autoUpdater.checkForUpdatesAndNotify().catch(() => { /* already reported by the error event */ });
}

// ── Bandwidth Tracking ──────────────────────────────────────────────────────
let lastRx = 0;
let lastTx = 0;

async function startBandwidthTracking() {
  // Initialize baseline
  try {
    const stats = await si.networkStats();
    if (stats && stats.length > 0) {
      // Sum all interfaces or take default
      let sumRx = 0, sumTx = 0;
      for (const iface of stats) {
        sumRx += iface.rx_bytes;
        sumTx += iface.tx_bytes;
      }
      lastRx = sumRx;
      lastTx = sumTx;
    }
  } catch (e) {
    console.error('Failed to init network stats', e);
  }

  // Poll every 5 seconds
  setInterval(async () => {
    try {
      const stats = await si.networkStats();
      if (stats && stats.length > 0) {
        let sumRx = 0, sumTx = 0;
        for (const iface of stats) {
          sumRx += iface.rx_bytes;
          sumTx += iface.tx_bytes;
        }

        const diffRx = sumRx - lastRx;
        const diffTx = sumTx - lastTx;
        
        lastRx = sumRx;
        lastTx = sumTx;

        // Ensure valid diff (handles counter wraps/reboots)
        // While paused the counter is still read, so that this data is not added when tracking starts again.
        if (trackingStats.isActive && (diffRx > 0 || diffTx > 0)) {
          mainWindow?.webContents.send('network-stats-update', {
            rxBytes: Math.max(0, diffRx),
            txBytes: Math.max(0, diffTx)
          });
        }
      }
    } catch (e) {
      // Silent error on poll
    }
  }, 5000);
}

// ── App Lifecycle ───────────────────────────────────────────────────────────
app.whenReady().then(() => {
  if (!gotLock) return; // another NetReward is already running
  createWindow();
  createTray();
  setupIPC();
  setupAutoUpdater();
  startBandwidthTracking();

  // Start with the computer unless the person switches it off. Only the first start decides this, so their choice stays.
  const chosen = path.join(app.getPath('userData'), 'start-with-computer-set');
  if (app.isPackaged && !fs.existsSync(chosen)) {
    startWithComputer(true);
    fs.writeFileSync(chosen, '');
    updateTrayMenu();
  }
});

// macOS: re-create window on dock click
app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
});

// Global quit handler
app.on('before-quit', () => {
  isQuitting = true;
});

// Keep app running when all windows closed (tray stays)
app.on('window-all-closed', () => {
  // Don't quit — tray keeps the app alive
  if (process.platform !== 'darwin') {
    // On Windows/Linux, keep the tray alive
  }
});

// macOS: Handle protocol URLs when app is already running
app.on('open-url', (event, url) => {
  event.preventDefault();
  if (mainWindow && !mainWindow.webContents.isLoading()) handleProtocolUrl(url);
  else pendingLink = url;
});
