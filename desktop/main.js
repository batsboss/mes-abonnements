const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

if (!app.requestSingleInstanceLock()) app.quit();

let win, ready = null;
function create() {
  win = new BrowserWindow({
    width: 760, height: 900, title: 'Mes abonnements — version ' + app.getVersion(),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js') }
  });
  win.on('page-title-updated', e => e.preventDefault()); // keep the version in the title bar
  // The page is local only: no navigation, no new window, no network request.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.session.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (d, cb) => cb({ cancel: true }));
  win.loadFile(path.join(__dirname, 'index.html'));
}

const config = () => path.join(app.getPath('userData'), 'config.json');
const folder = () => { try { return JSON.parse(fs.readFileSync(config(), 'utf8')).dir; } catch { return null; } };

ipcMain.handle('app:version', () => app.getVersion());

ipcMain.handle('csv:choose', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Dossier CSV', properties: ['openDirectory'] });
  if (!r.canceled) fs.writeFileSync(config(), JSON.stringify({ dir: r.filePaths[0] }));
});

// Read-only: the app never changes or deletes the statements.
ipcMain.handle('csv:read', async () => {
  const dir = folder();
  if (!dir) return { dir, files: [] };
  try {
    const files = [];
    for (const name of await fs.promises.readdir(dir)) {
      if (!/\.csv$/i.test(name)) continue;
      const full = path.join(dir, name);
      const s = await fs.promises.stat(full);
      if (!s.isFile() || s.size > 5e6) continue;
      files.push({ name, mtime: s.mtimeMs, data: await fs.promises.readFile(full) });
    }
    return { dir, files };
  } catch {
    return { dir, files: [], error: 'Dossier inaccessible. Google Drive est-il lancé ?' };
  }
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  const item = (role, label) => ({ role, label });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Édition', submenu: [
      item('undo', 'Annuler'), item('redo', 'Rétablir'), { type: 'separator' },
      item('cut', 'Couper'), item('copy', 'Copier'), item('paste', 'Coller'),
      item('selectAll', 'Tout sélectionner') ] },
    { label: 'Affichage', submenu: [
      item('reload', 'Actualiser'), { type: 'separator' },
      item('zoomIn', 'Zoom avant'), item('zoomOut', 'Zoom arrière'), item('resetZoom', 'Taille réelle'),
      { type: 'separator' }, item('togglefullscreen', 'Plein écran') ] }
  ]));
  create();
  if (!app.isPackaged) return;
  autoUpdater.on('update-downloaded', i => { ready = i.version; win.webContents.send('update:ready', ready); });
  autoUpdater.on('error', () => {}); // offline or no release yet
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 3600000);
});

ipcMain.handle('update:state', () => ready);
ipcMain.handle('update:install', () => autoUpdater.quitAndInstall());

app.on('window-all-closed', () => app.quit());
