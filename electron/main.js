const { app, BrowserWindow, powerSaveBlocker, session } = require('electron');
const path = require('path');

let mainWindow = null;
let blockerId = null;

function createKioskWindow() {
  mainWindow = new BrowserWindow({
    fullscreen: true,
    kiosk: true,
    frame: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    backgroundColor: '#050D1A',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Enforce top-most screen-saver level for unattended Windows kiosk displays
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // Allow geolocation requests automatically for live GPS/location updates
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === 'geolocation');
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'index.html'));

  // Hide cursor on kiosk dashboard while still letting Settings drawer work when opened
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.insertCSS('body.cursor-hidden, body.cursor-hidden * { cursor: none !important; }');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Prevent Windows display sleep / screensaver
    blockerId = powerSaveBlocker.start('prevent-display-sleep');

    // Auto-launch on Windows startup when packaged
    if (process.platform === 'win32' && app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: true,
        args: ['--kiosk']
      });
    }

    createKioskWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (blockerId !== null && powerSaveBlocker.isStarted(blockerId)) {
    powerSaveBlocker.stop(blockerId);
  }
});
