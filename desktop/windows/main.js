const { app, BrowserWindow, Tray, Menu, screen, shell, nativeImage, protocol, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

let overlayWin = null;
let settingsWin = null;
let tray = null;
let mouseTimer = null;

let speciesList = [];
let currentSpeciesId = 'helena';
let currentArtStyle = 'natural';
let currentScale = 1.05;
let currentFollowSpeed = 1.0;
let currentDotScale = 1.0;
let currentIBeamScale = 1.0;
let pollenEnabled = true;
let isPaused = false;

function getWebRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'web');
  }
  return path.resolve(__dirname, '../..');
}

function getUserSpeciesDir() {
  const dir = path.join(app.getPath('userData'), 'species');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getPrefsPath() {
  return path.join(app.getPath('userData'), 'prefs.json');
}

function loadPrefs() {
  try {
    const raw = JSON.parse(fs.readFileSync(getPrefsPath(), 'utf8'));
    if (raw.species) currentSpeciesId = raw.species;
    if (raw.artStyle) currentArtStyle = raw.artStyle;
    if (typeof raw.scale === 'number') currentScale = raw.scale;
    if (typeof raw.followSpeed === 'number') currentFollowSpeed = raw.followSpeed;
    if (typeof raw.dotScale === 'number') currentDotScale = raw.dotScale;
    if (typeof raw.ibeamScale === 'number') currentIBeamScale = raw.ibeamScale;
    if (typeof raw.pollen === 'boolean') pollenEnabled = raw.pollen;
  } catch {
    // Use defaults
  }
}

function savePrefs() {
  try {
    fs.writeFileSync(
      getPrefsPath(),
      JSON.stringify({
        species: currentSpeciesId,
        artStyle: currentArtStyle,
        scale: currentScale,
        followSpeed: currentFollowSpeed,
        dotScale: currentDotScale,
        ibeamScale: currentIBeamScale,
        pollen: pollenEnabled,
      }, null, 2)
    );
  } catch {
    // Ignore write failures
  }
}

function loadAllSpecies() {
  const byId = new Map();
  const scan = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir).sort()) {
      if (!file.endsWith('.json') || file === 'manifest.json') continue;
      try {
        const obj = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
        if (obj && obj.id && obj.name) byId.set(obj.id, obj);
      } catch {
        // Ignore malformed custom JSON
      }
    }
  };

  scan(path.join(getWebRoot(), 'species'));
  scan(getUserSpeciesDir());

  const preferred = [
    'helena', 'glasswing', 'pireta', 'kallima', 'kallima_leaf', 'peacock',
    'luna', 'hecuba', 'alexandrae', 'euploea', 'monarch',
  ];
  const all = [];
  for (const id of preferred) {
    if (byId.has(id)) all.push(byId.get(id));
  }
  for (const [id, obj] of byId.entries()) {
    if (!preferred.includes(id)) all.push(obj);
  }
  speciesList = all;
  if (!speciesList.some((s) => s.id === currentSpeciesId) && speciesList[0]) {
    currentSpeciesId = speciesList[0].id;
  }
}

function evalJS(code) {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.executeJavaScript(code).catch(() => {});
  }
}

function pushSpeciesToWeb() {
  if (!speciesList.length) return;
  evalJS(`window.PapillonBridge?.loadCustomSpecies(${JSON.stringify(speciesList)});`);
  evalJS(`window.PapillonBridge?.setSpecies(${JSON.stringify(currentSpeciesId)});`);
}

function pushStateToSettingsWindow() {
  if (!settingsWin || settingsWin.isDestroyed()) return;
  const active = speciesList.find((s) => s.id === currentSpeciesId);
  const payload = {
    platform: 'windows',
    accent: active ? active.accent : '#3464b8',
    speciesFull: speciesList,
    currentSpeciesId,
    artStyle: currentArtStyle,
    scale: currentScale,
    followSpeed: currentFollowSpeed,
    dotScale: currentDotScale,
    ibeamScale: currentIBeamScale,
    softCapeEnabled: false,
    pollenEnabled,
    isPaused,
  };
  settingsWin.webContents
    .executeJavaScript(`window.SettingsBridge?.setState(${JSON.stringify(payload)});`)
    .catch(() => {});
}

function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    pushStateToSettingsWindow();
    return;
  }

  settingsWin = new BrowserWindow({
    width: 446,
    height: 780,
    resizable: true,
    minimizable: false,
    maximizable: false,
    title: 'Papillon 偏好设置',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  settingsWin.loadURL('papillon://app/settings.html');
  settingsWin.webContents.on('did-finish-load', () => {
    pushStateToSettingsWindow();
  });
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

function createOverlayWindow() {
  const primary = screen.getPrimaryDisplay();
  const { x, y, width, height } = primary.bounds;

  overlayWin = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setIgnoreMouseEvents(true, { forward: false });
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  overlayWin.loadURL('papillon://app/overlay.html');
  overlayWin.webContents.on('did-finish-load', () => {
    pushSpeciesToWeb();
    evalJS(`window.PapillonBridge?.setArtStyle(${JSON.stringify(currentArtStyle)});`);
    evalJS(`window.PapillonBridge?.setScale(${currentScale});`);
    evalJS(`window.PapillonBridge?.setFollowSpeed(${currentFollowSpeed});`);
    evalJS(`window.PapillonBridge?.setDotScale(${currentDotScale});`);
    evalJS(`window.PapillonBridge?.setIBeamScale(${currentIBeamScale});`);
    evalJS(`window.PapillonBridge?.setPollen(${pollenEnabled});`);
  });

  mouseTimer = setInterval(() => {
    if (isPaused || !overlayWin || overlayWin.isDestroyed()) return;
    const pt = screen.getCursorScreenPoint();
    const disp = screen.getDisplayNearestPoint(pt);
    const bounds = disp.bounds;
    const winBounds = overlayWin.getBounds();
    if (winBounds.x !== bounds.x || winBounds.y !== bounds.y || winBounds.width !== bounds.width || winBounds.height !== bounds.height) {
      overlayWin.setBounds(bounds);
    }
    const lx = pt.x - bounds.x;
    const ly = pt.y - bounds.y;
    evalJS(`window.PapillonBridge?.setMouse(${lx.toFixed(1)},${ly.toFixed(1)},false);`);
  }, 16);
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: '偏好设置…', click: () => openSettingsWindow() },
    {
      label: isPaused ? '恢复' : '暂停',
      click: () => {
        isPaused = !isPaused;
        evalJS(`window.PapillonBridge?.setPaused(${isPaused});`);
        rebuildTrayMenu();
        pushStateToSettingsWindow();
      },
    },
    { type: 'separator' },
    { label: '退出 Papillon', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

ipcMain.on('papillon-settings', (_event, payload) => {
  if (!payload || !payload.action) return;
  const { action, value } = payload;

  switch (action) {
    case 'setSpecies':
      currentSpeciesId = String(value);
      evalJS(`window.PapillonBridge?.setSpecies(${JSON.stringify(currentSpeciesId)});`);
      savePrefs();
      rebuildTrayMenu();
      pushStateToSettingsWindow();
      break;
    case 'setArtStyle':
      currentArtStyle = String(value || 'natural');
      evalJS(`window.PapillonBridge?.setArtStyle(${JSON.stringify(currentArtStyle)});`);
      savePrefs();
      break;
    case 'setScale':
      currentScale = Number(value) || 1.05;
      evalJS(`window.PapillonBridge?.setScale(${currentScale});`);
      savePrefs();
      break;
    case 'setFollowSpeed':
      currentFollowSpeed = Number(value) || 1.0;
      evalJS(`window.PapillonBridge?.setFollowSpeed(${currentFollowSpeed});`);
      savePrefs();
      break;
    case 'setDotScale':
      currentDotScale = Number(value) || 1.0;
      evalJS(`window.PapillonBridge?.setDotScale(${currentDotScale});`);
      savePrefs();
      break;
    case 'setIBeamScale':
      currentIBeamScale = Number(value) || 1.0;
      evalJS(`window.PapillonBridge?.setIBeamScale(${currentIBeamScale});`);
      savePrefs();
      break;
    case 'setPollen':
      pollenEnabled = Boolean(value);
      evalJS(`window.PapillonBridge?.setPollen(${pollenEnabled});`);
      savePrefs();
      break;
    case 'setPaused':
      isPaused = Boolean(value);
      evalJS(`window.PapillonBridge?.setPaused(${isPaused});`);
      rebuildTrayMenu();
      break;
    case 'setLaunchAtLogin':
      app.setLoginItemSettings({ openAtLogin: Boolean(value) });
      break;
    case 'checkUpdates':
      shell.openExternal('https://github.com/ElsieHu/papillon-cursor/releases');
      break;
    case 'openFolder':
      shell.openPath(getUserSpeciesDir());
      break;
    case 'reloadSpecies':
      loadAllSpecies();
      pushSpeciesToWeb();
      rebuildTrayMenu();
      pushStateToSettingsWindow();
      break;
    case 'resetDefaults':
      currentArtStyle = 'natural';
      currentScale = 1.05;
      currentFollowSpeed = 1.0;
      currentDotScale = 1.0;
      currentIBeamScale = 1.0;
      pollenEnabled = true;
      isPaused = false;
      evalJS(`window.PapillonBridge?.setArtStyle(${JSON.stringify(currentArtStyle)});`);
      evalJS(`window.PapillonBridge?.setScale(${currentScale});`);
      evalJS(`window.PapillonBridge?.setFollowSpeed(${currentFollowSpeed});`);
      evalJS(`window.PapillonBridge?.setDotScale(${currentDotScale});`);
      evalJS(`window.PapillonBridge?.setIBeamScale(${currentIBeamScale});`);
      evalJS(`window.PapillonBridge?.setPollen(true);`);
      evalJS(`window.PapillonBridge?.setPaused(false);`);
      savePrefs();
      rebuildTrayMenu();
      pushStateToSettingsWindow();
      break;
  }
});

app.whenReady().then(() => {
  protocol.handle('papillon', (request) => {
    const url = new URL(request.url);
    const rel = url.pathname.replace(/^\/+/, '') || 'overlay.html';
    const filePath = path.join(getWebRoot(), rel);
    const data = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.html' ? 'text/html; charset=utf-8' :
      ext === '.js' ? 'application/javascript; charset=utf-8' :
      ext === '.json' ? 'application/json; charset=utf-8' :
      ext === '.css' ? 'text/css; charset=utf-8' : 'application/octet-stream';
    return new Response(data, { headers: { 'content-type': mime } });
  });

  loadPrefs();
  loadAllSpecies();
  createOverlayWindow();

  const iconPath = app.isPackaged
    ? path.join(getWebRoot(), 'tray-icon.png')
    : path.resolve(__dirname, '../../papillon-icon/papillon-icon.png');
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('Papillon 优雅蝴蝶指针');
  tray.on('double-click', () => openSettingsWindow());
  rebuildTrayMenu();
});

app.on('before-quit', () => {
  if (mouseTimer) clearInterval(mouseTimer);
});
