import { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray } from 'electron';
import { join } from 'node:path';
import { startSystem } from './system.js';

const WIDTH = 400;
const HEIGHT = 200;
const root = join(import.meta.dirname, '..');

let win: BrowserWindow;
let tray: Tray; // ссылка на уровне модуля, иначе сборщик мусора уберёт значок

function placeWindow() {
  const { x, y, width } = screen.getPrimaryDisplay().workArea;
  win.setBounds({ x: Math.round(x + (width - WIDTH) / 2), y, width: WIDTH, height: HEIGHT });
}

function createWindow() {
  win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      backgroundThrottling: false,
    },
  });
  // Прозрачная область пропускает клики; forward оставляет странице движения мыши.
  win.setIgnoreMouseEvents(true, { forward: true });
  placeWindow();
  win.once('ready-to-show', () => win.showInactive());
  win.webContents.once('did-finish-load', () => {
    const system = startSystem((state) => {
      if (!win.isDestroyed()) win.webContents.send('system-state', state);
    });
    ipcMain.on('media-command', (_event, command: string) => system.send(command));
    app.on('will-quit', system.stop);
  });
  void win.loadFile(join(root, 'static', 'index.html'));
}

function createTray() {
  const icon = nativeImage.createFromPath(join(root, 'static', 'icon.png'));
  tray = new Tray(icon.resize({ width: 32, height: 32 }));
  tray.setToolTip('Realesaes');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      ...[1, 5, 25].map((minutes) => ({
        label: `Таймер на ${minutes} мин`,
        click: () => win.webContents.send('start-timer', minutes),
      })),
      { type: 'separator' as const },
      { label: 'Выход', click: () => app.quit() },
    ]),
  );
}

if (app.requestSingleInstanceLock()) {
  ipcMain.on('interactive', (_event, on: boolean) => {
    win.setIgnoreMouseEvents(!on, { forward: true });
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    createWindow();
    createTray();
    for (const event of ['display-metrics-changed', 'display-added', 'display-removed'] as const) {
      screen.on(event as 'display-added', placeWindow);
    }
  });
} else {
  app.quit();
}
