const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');

let localServer = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#FAFAF7',
    title: 'FreeQuiz',
    icon: path.join(__dirname, '..', 'public', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    },
    show: false,
    autoHideMenuBar: true
  });

  win.once('ready-to-show', () => win.show());

  // Open external links in default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(localURL())) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const target = new URL(url);
    if (target.origin === localURL()) return; // điều hướng trong app
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  });

  // App chạy qua local server để dùng chung API Turso với web/Worker
  win.loadURL(localURL() + '/index.html');
}

function localURL() {
  return `http://127.0.0.1:${localServer ? localServer.port : 0}`;
}

app.whenReady().then(async () => {
  const template = [
    {
      label: 'FreeQuiz',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    }
  ];
  try { Menu.setApplicationMenu(Menu.buildFromTemplate(template)); } catch {}

  const { startServer } = await import('../scripts/dev-server.mjs');
  localServer = await startServer({ port: 0, host: '127.0.0.1' });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  if (localServer) {
    await localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
