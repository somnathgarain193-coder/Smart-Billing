const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const APP_ENTRY = path.resolve(__dirname, '..', 'www', 'index.html');

function isTrustedAppFrame(event) {
  try {
    const frame = event.senderFrame;
    if (!frame || frame !== event.sender.mainFrame) return false;
    const url = new URL(frame.url);
    return url.protocol === 'file:' && path.resolve(fileURLToPath(url)) === APP_ENTRY;
  } catch {
    return false;
  }
}

function requireTrustedAppFrame(event) {
  if (!isTrustedAppFrame(event)) {
    throw new Error('This operation is only available to the CounterStock application window.');
  }
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) {
    throw new Error('CounterStock application window is not available.');
  }
  return win;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 850,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const url = new URL(targetUrl);
      if (url.protocol !== 'file:' || path.resolve(fileURLToPath(url)) !== APP_ENTRY) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });
  win.webContents.on('will-redirect', (event) => event.preventDefault());
  win.loadFile(APP_ENTRY);
}

ipcMain.handle('counterstock:list-printers', async (event) => {
  const win = requireTrustedAppFrame(event);
  const printers = await win.webContents.getPrintersAsync();
  return printers.map(printer => ({
    name: String(printer.name || '').slice(0, 256),
    displayName: String(printer.displayName || printer.name || '').slice(0, 256),
    isDefault: Boolean(printer.isDefault),
    status: printer.status
  }));
});

ipcMain.handle('counterstock:print-invoice', async (event, options = {}) => {
  const win = requireTrustedAppFrame(event);
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Invalid print options.');
  }
  const width = Number(options.width) === 58 ? 58000 : 80000;
  const deviceName = typeof options.deviceName === 'string'
    ? options.deviceName.trim().slice(0, 256)
    : '';
  return await new Promise((resolve, reject) => {
    win.webContents.print({
      silent: Boolean(deviceName),
      printBackground: true,
      deviceName: deviceName || undefined,
      pageSize: { width, height: 250000 }
    }, (success, failureReason) => {
      if (success) resolve({ success: true });
      else reject(new Error(String(failureReason || 'Printing failed.').slice(0, 300)));
    });
  });
});

ipcMain.handle('counterstock:show-notification', async (event, options = {}) => {
  requireTrustedAppFrame(event);
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Invalid notification options.');
  }
  if (!Notification.isSupported()) {
    return { success: false, reason: 'Notifications are not supported on this system.' };
  }
  const title = typeof options.title === 'string' ? options.title.slice(0, 120) : 'CounterStock';
  const body = typeof options.body === 'string' ? options.body.slice(0, 1000) : '';
  new Notification({ title, body }).show();
  return { success: true };
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
