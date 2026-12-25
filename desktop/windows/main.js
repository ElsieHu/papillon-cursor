const { app, BrowserWindow, Tray, Menu, screen, shell, nativeImage, protocol } = require('electron');
const path = require('path');
const fs = require('fs');

let overlayWin = null;
let tray = null;
let mouseTimer = null;

let speciesList = [];
let currentSpeciesId = 'morpho';
let currentScale = 1.05;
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

  const preferred = ['morpho', 'swallowtail', 'luna', 'sakura'];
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
    evalJS(`window.PapillonBridge?.setScale(${currentScale});`);
    evalJS(`window.PapillonBridge?.setPollen(${pollenEnabled});`);
  });

  // 60Hz global mouse tracking across displays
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
    { label: 'Papillon · 优雅蝴蝶伴飞', enabled: false },
    { type: 'separator' },
    ...speciesList.map((sp) => ({
      label: sp.name,
      type: 'radio',
      checked: sp.id === currentSpeciesId,
      click: () => {
        currentSpeciesId = sp.id;
        evalJS(`window.PapillonBridge?.setSpecies(${JSON.stringify(sp.id)});`);
        rebuildTrayMenu();
      },
    })),
    { type: 'separator' },
    {
      label: '蝴蝶大小',
      submenu: [
        { label: '小巧 (0.8×)', value: 0.8 },
        { label: '标准 (1.05×)', value: 1.05 },
        { label: '舒展 (1.3×)', value: 1.3 },
        { label: '大蝶 (1.6×)', value: 1.6 },
      ].map((opt) => ({
        label: opt.label,
        type: 'radio',
        checked: Math.abs(currentScale - opt.value) < 0.05,
        click: () => {
          currentScale = opt.value;
          evalJS(`window.PapillonBridge?.setScale(${opt.value});`);
          rebuildTrayMenu();
        },
      })),
    },
    {
      label: '微光鳞粉',
      type: 'checkbox',
      checked: pollenEnabled,
      click: () => {
        pollenEnabled = !pollenEnabled;
        evalJS(`window.PapillonBridge?.setPollen(${pollenEnabled});`);
        rebuildTrayMenu();
      },
    },
    {
      label: isPaused ? '恢复显示蝴蝶' : '暂停显示蝴蝶',
      click: () => {
        isPaused = !isPaused;
        evalJS(`window.PapillonBridge?.setPaused(${isPaused});`);
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: '打开自定义蝴蝶文件夹…',
      click: () => shell.openPath(getUserSpeciesDir()),
    },
    {
      label: '重新扫描蝴蝶品种',
      click: () => {
        loadAllSpecies();
        pushSpeciesToWeb();
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    { label: '退出 Papillon', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

app.whenReady().then(() => {
  // Custom protocol so ES Modules load seamlessly without local ports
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

  loadAllSpecies();
  createOverlayWindow();

  // Crisp butterfly tray icon for Windows taskbar
  const iconPath = app.isPackaged
    ? path.join(getWebRoot(), 'tray-icon.png')
    : path.resolve(__dirname, '../../papillon-icon/papillon-icon.png');
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('Papillon 优雅蝴蝶指针');
  rebuildTrayMenu();
});

app.on('before-quit', () => {
  if (mouseTimer) clearInterval(mouseTimer);
});
