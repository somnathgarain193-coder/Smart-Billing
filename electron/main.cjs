const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 850,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, '..', 'www', 'index.html'));
}

ipcMain.handle('counterstock:list-printers', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return [];
  const printers = await win.webContents.getPrintersAsync();
  return printers.map(printer => ({
    name: printer.name,
    displayName: printer.displayName || printer.name,
    isDefault: Boolean(printer.isDefault),
    status: printer.status
  }));
});

ipcMain.handle('counterstock:print-invoice', async (event, options = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) throw new Error('Print window is not available.');
  const width = Number(options.width) === 58 ? 58000 : 80000;
  return await new Promise((resolve, reject) => {
    win.webContents.print({
      silent: Boolean(options.deviceName),
      printBackground: true,
      deviceName: options.deviceName || undefined,
      pageSize: { width, height: 250000 }
    }, (success, failureReason) => {
      if (success) resolve({ success: true });
      else reject(new Error(failureReason || 'Printing failed.'));
    });
  });
});

ipcMain.handle('counterstock:show-notification', async (_event, options = {}) => {
  if (!Notification.isSupported()) return { success: false, reason: 'Notifications are not supported on this system.' };
  new Notification({ title: String(options.title || 'CounterStock'), body: String(options.body || '') }).show();
  return { success: true };
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
