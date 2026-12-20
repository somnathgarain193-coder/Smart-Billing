const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('counterStockDesktop', {
  listPrinters: () => ipcRenderer.invoke('counterstock:list-printers'),
  printInvoice: (options) => ipcRenderer.invoke('counterstock:print-invoice', options || {}),
  showNotification: (options) => ipcRenderer.invoke('counterstock:show-notification', options || {})
});
