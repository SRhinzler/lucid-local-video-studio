// Lucid desktop shell (Electron). It loads the built local app from ./dist.
// No network calls, no remote content: everything runs from the package.
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('node:path');

const isDev = !app.isPackaged && process.env.LUCID_DEV_SERVER;

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#07070a',
    title: 'Lucid — Local video studio',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  if (isDev) {
    win.loadURL(process.env.LUCID_DEV_SERVER);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  // Keep the app self-contained: open any outside link in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://localhost')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // Save exports straight into the user's Downloads folder without a second dialog.
  try {
    const downloads = app.getPath('downloads');
    session.defaultSession.on('will-download', (_event, item) => {
      const name = item.getFilename();
      if (name && /^lucid-.*\.(mp4|webm)$/i.test(name)) {
        item.setSavePath(path.join(downloads, name));
      }
    });
  } catch {
    /* keep Electron's default save dialog if the path is not available */
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
