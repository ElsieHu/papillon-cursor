const { app, BrowserWindow, Tray, Menu, screen, shell, nativeImage, protocol, ipcMain, dialog } = require('electron');
const { execFile, execFileSync, spawn } = require('child_process');
const https = require('https');
const os = require('os');
const path = require('path');
const fs = require('fs');

let overlayWin = null;
let settingsWin = null;
let isQuitting = false;
let tray = null;
let mouseTimer = null;
let cursorSyncTimer = null;

let speciesList = [];
let currentSpeciesId = 'helena';
let currentArtStyle = 'natural';
let currentScale = 1.05;
let currentFollowSpeed = 1.0;
let currentDotScale = 1.0;
let currentIBeamScale = 1.0;
let softCapeEnabled = true;
let pollenEnabled = true;
let isPaused = false;
let cursorsApplied = false;

// ============================================================================
// Windows Native System Cursor Manager (32-bit RGBA .cur + Win32 SetSystemCursor)
// ============================================================================
function parseHexRGB(hex) {
  const cleaned = String(hex || '').replace(/[^0-9a-f]/gi, '');
  if (cleaned.length !== 6) return [76, 126, 204];
  const n = parseInt(cleaned, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildCurBuffer(size, hotX, hotY, pixelFn) {
  const xorSize = size * size * 4;
  const andRowBytes = Math.ceil(size / 32) * 4;
  const andSize = andRowBytes * size;
  const dibSize = 40 + xorSize + andSize;
  const buf = Buffer.alloc(22 + dibSize);

  // ICONDIR (6 bytes): type=2 (CUR), count=1
  buf.writeUInt16LE(0, 0);
  buf.writeUInt16LE(2, 2);
  buf.writeUInt16LE(1, 4);

  // ICONDIRENTRY (16 bytes)
  buf.writeUInt8(size >= 256 ? 0 : size, 6);
  buf.writeUInt8(size >= 256 ? 0 : size, 7);
  buf.writeUInt8(0, 8);
  buf.writeUInt8(0, 9);
  buf.writeUInt16LE(Math.round(hotX), 10);
  buf.writeUInt16LE(Math.round(hotY), 12);
  buf.writeUInt32LE(dibSize, 14);
  buf.writeUInt32LE(22, 18);

  // BITMAPINFOHEADER (40 bytes)
  const hdr = 22;
  buf.writeUInt32LE(40, hdr);
  buf.writeInt32LE(size, hdr + 4);
  buf.writeInt32LE(size * 2, hdr + 8); // XOR + AND
  buf.writeUInt16LE(1, hdr + 12);
  buf.writeUInt16LE(32, hdr + 14);
  buf.writeUInt32LE(0, hdr + 16);
  buf.writeUInt32LE(xorSize + andSize, hdr + 20);

  // Bottom-up 32-bit BGRA XOR mask
  let off = hdr + 40;
  for (let row = size - 1; row >= 0; row--) {
    for (let col = 0; col < size; col++) {
      const [r, g, b, a] = pixelFn(col + 0.5, row + 0.5, size);
      const ca = Math.max(0, Math.min(1, a));
      buf[off++] = Math.max(0, Math.min(255, Math.round(b)));
      buf[off++] = Math.max(0, Math.min(255, Math.round(g)));
      buf[off++] = Math.max(0, Math.min(255, Math.round(r)));
      buf[off++] = Math.max(0, Math.min(255, Math.round(ca * 255)));
    }
  }
  return buf;
}

function getCursorDir() {
  const dir = path.join(os.tmpdir(), 'papillon-win-cursors');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getActiveAccentHex() {
  const sp = speciesList.find((s) => s.id === currentSpeciesId);
  return (sp && (sp.accent || sp.swatch)) || '#3464b8';
}

function applyWindowsSoftCursors() {
  if (process.platform !== 'win32') return;
  const ds = Math.max(0.7, Math.min(5.0, currentDotScale || 1.0));
  const ibs = Math.max(0.7, Math.min(2.5, currentIBeamScale || 1.0));
  const dotSize = Math.min(128, Math.max(32, Math.ceil(32 * ds)));
  const ibSize = Math.min(64, Math.max(32, Math.ceil(32 * ibs)));
  const [cr, cg, cb] = parseHexRGB(getActiveAccentHex());
  const dir = getCursorDir();

  const arrowPath = path.join(dir, 'arrow.cur');
  const handPath = path.join(dir, 'hand.cur');
  const ibeamPath = path.join(dir, 'ibeam.cur');

  // 1. Soft monochrome luminous mist dot (Arrow)
  const arrowBuf = buildCurBuffer(dotSize, dotSize / 2, dotSize / 2, (x, y, s) => {
    const cx = s * 0.5;
    const d = Math.hypot(x - cx, y - cx);
    const rMax = Math.min(s * 0.48, 12.5 * ds);
    if (d >= rMax) return [0, 0, 0, 0];
    const t = d / rMax;
    let a = Math.pow(1 - t, 2.2) * 0.88;
    const coreR = Math.min(rMax * 0.42, 4.2 * ds);
    if (d < coreR) {
      const u = d / coreR;
      a = Math.min(0.96, a + (1 - u * u) * 0.32);
    }
    return [cr, cg, cb, a];
  });

  // 2. Pointing halo ring + luminous core (Hand)
  const handBuf = buildCurBuffer(dotSize, dotSize / 2, dotSize / 2, (x, y, s) => {
    const cx = s * 0.5;
    const d = Math.hypot(x - cx, y - cx);
    const ringR = Math.min(s * 0.36, 9.5 * ds);
    const ringA = Math.pow(Math.max(0, 1 - Math.abs(d - ringR) / (1.8 * Math.sqrt(ds))), 1.6) * 0.9;
    const auraA = Math.pow(Math.max(0, 1 - d / Math.min(s * 0.49, 14.5 * ds)), 2.5) * 0.25;
    const dotA = Math.pow(Math.max(0, 1 - d / Math.min(s * 0.2, 3.6 * ds)), 1.8) * 0.88;
    const a = Math.min(0.96, ringA + auraA + dotA);
    return a > 0.004 ? [cr, cg, cb, a] : [0, 0, 0, 0];
  });

  // 3. Gossamer vertical light-thread (I-Beam)
  const ibeamBuf = buildCurBuffer(ibSize, ibSize / 2, ibSize / 2, (x, y, s) => {
    const cx = s * 0.5;
    const dx = Math.abs(x - cx);
    const dy = Math.abs(y - cx);
    const halfH = Math.min(s * 0.46, 12.0 * ibs);
    const halfW = 1.6 * Math.sqrt(ibs);
    if (dy > halfH || dx > halfW * 2.0) return [0, 0, 0, 0];
    const hx = Math.pow(Math.max(0, 1 - dx / halfW), 1.5);
    const vy = dy < (halfH - 3.2 * ibs) ? 1.0 : Math.max(0, (halfH - dy) / (3.2 * ibs));
    return [cr, cg, cb, hx * vy * 0.95];
  });

  try {
    fs.writeFileSync(arrowPath, arrowBuf);
    fs.writeFileSync(handPath, handBuf);
    fs.writeFileSync(ibeamPath, ibeamBuf);
  } catch {
    return;
  }

  const esc = (p) => p.replace(/'/g, "''");
  const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class PapillonWinCursor {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr LoadCursorFromFileW(string lpFileName);
  [DllImport("user32.dll")]
  public static extern bool SetSystemCursor(IntPtr hcur, uint id);
}
"@
$a = [PapillonWinCursor]::LoadCursorFromFileW('${esc(arrowPath)}')
if ($a -ne [IntPtr]::Zero) { [PapillonWinCursor]::SetSystemCursor($a, 32512) | Out-Null }
$h = [PapillonWinCursor]::LoadCursorFromFileW('${esc(handPath)}')
if ($h -ne [IntPtr]::Zero) { [PapillonWinCursor]::SetSystemCursor($h, 32649) | Out-Null }
$i = [PapillonWinCursor]::LoadCursorFromFileW('${esc(ibeamPath)}')
if ($i -ne [IntPtr]::Zero) { [PapillonWinCursor]::SetSystemCursor($i, 32513) | Out-Null }
`;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript], () => {});
  cursorsApplied = true;
}

function restoreWindowsCursors(sync = false) {
  if (process.platform !== 'win32' || !cursorsApplied) return;
  cursorsApplied = false;
  const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class PapillonWinRestore {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SystemParametersInfoW(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);
}
"@
[PapillonWinRestore]::SystemParametersInfoW(0x0057, 0, [IntPtr]::Zero, 0) | Out-Null
`;
  const args = ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript];
  try {
    if (sync) {
      execFileSync('powershell.exe', args, { timeout: 3000 });
    } else {
      execFile('powershell.exe', args, () => {});
    }
  } catch {
    // Ignore restore errors on exit
  }
}

function syncSoftCapeState(debounced = false) {
  if (cursorSyncTimer) {
    clearTimeout(cursorSyncTimer);
    cursorSyncTimer = null;
  }
  const run = () => {
    if (softCapeEnabled && !isPaused) {
      evalJS('window.PapillonBridge?.setHotspot(false);');
      applyWindowsSoftCursors();
    } else {
      restoreWindowsCursors(false);
      evalJS('window.PapillonBridge?.setHotspot(false);');
    }
  };
  if (debounced) {
    cursorSyncTimer = setTimeout(run, 90);
  } else {
    run();
  }
}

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
    if (typeof raw.softCape === 'boolean') softCapeEnabled = raw.softCape;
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
        softCape: softCapeEnabled,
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
    softCapeEnabled,
    pollenEnabled,
    isPaused,
    launchAtLogin: app.getLoginItemSettings().openAtLogin,
    appVersion: app.getVersion() || '1.2.1',
  };
  settingsWin.webContents
    .executeJavaScript(`window.SettingsBridge?.setState(${JSON.stringify(payload)});`)
    .catch(() => {});
}

function createSettingsWindow(showImmediately = false) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (showImmediately) {
      settingsWin.show();
      settingsWin.focus();
      pushStateToSettingsWindow();
    }
    return;
  }

  settingsWin = new BrowserWindow({
    width: 446,
    height: 780,
    show: false,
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
    if (showImmediately && settingsWin && !settingsWin.isDestroyed()) {
      settingsWin.show();
      settingsWin.focus();
    }
  });
  // Keep settings window warm in background so reopening is instantaneous!
  settingsWin.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      settingsWin.hide();
    }
  });
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    pushStateToSettingsWindow();
    settingsWin.show();
    settingsWin.focus();
    return;
  }
  createSettingsWindow(true);
}

// ============================================================================
// Windows In-App Auto-Updater (GitHub Releases -> Portable .exe Self-Replace)
// ============================================================================
function isVersionNewer(remote, local) {
  const r = String(remote || '').replace(/^[vV\s]+/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const l = String(local || '').replace(/^[vV\s]+/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] || 0;
    const lv = l[i] || 0;
    if (rv !== lv) return rv > lv;
  }
  return false;
}

function httpsGetBuffer(urlStr, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      { headers: { 'User-Agent': `Papillon-Windows/${app.getVersion() || '1.2.2'}`, Accept: 'application/vnd.github+json' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          resolve(httpsGetBuffer(res.headers.location, redirects - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      }
    );
    req.setTimeout(15000, () => { req.destroy(new Error('Timeout')); });
    req.on('error', reject);
  });
}

function downloadFileWithRedirects(urlStr, destPath, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      { headers: { 'User-Agent': `Papillon-Windows/${app.getVersion() || '1.2.2'}` } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          resolve(downloadFileWithRedirects(res.headers.location, destPath, redirects - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const file = fs.createWriteStream(destPath);
        res.pipe(file);
        file.on('finish', () => file.close(() => resolve(destPath)));
        file.on('error', (err) => { try { fs.unlinkSync(destPath); } catch {} reject(err); });
      }
    );
    req.setTimeout(120000, () => { req.destroy(new Error('Download timeout')); });
    req.on('error', reject);
  });
}

async function checkForUpdatesWindows(interactive = false) {
  const localVer = app.getVersion() || '1.2.2';
  let release = null;
  try {
    const raw = await httpsGetBuffer('https://api.github.com/repos/ElsieHu/papillon-cursor/releases/latest');
    release = JSON.parse(raw.toString('utf8'));
  } catch {
    if (interactive) {
      const res = await dialog.showMessageBox({
        type: 'info',
        title: '检查更新',
        message: '暂时无法连接更新服务器',
        detail: '请检查网络连接，或直接前往 GitHub Releases 页面查看最新版本。',
        buttons: ['好', '打开 Releases 页面'],
      });
      if (res.response === 1) shell.openExternal('https://github.com/ElsieHu/papillon-cursor/releases');
    }
    return;
  }

  const tag = release.tag_name || '';
  if (!isVersionNewer(tag, localVer)) {
    if (interactive) {
      await dialog.showMessageBox({
        type: 'info',
        title: '检查更新',
        message: '已是最新版本',
        detail: `当前版本 v${localVer} 已是最新。`,
        buttons: ['好'],
      });
    }
    return;
  }

  const htmlUrl = release.html_url || 'https://github.com/ElsieHu/papillon-cursor/releases';
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const winAsset = assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.exe'));

  const buttons = winAsset ? ['自动更新并重启', '前往发布页', '稍后'] : ['前往发布页', '稍后'];
  const res = await dialog.showMessageBox({
    type: 'info',
    title: `发现新版本 ${tag}`,
    message: `发现新版本 ${tag}`,
    detail: `当前版本：v${localVer}\n最新版本：${tag}\n\n是否立即自动下载更新并重启 Papillon？`,
    buttons,
    defaultId: 0,
  });

  if (winAsset && res.response === 0) {
    const targetExe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    const tmpExe = path.join(os.tmpdir(), `Papillon-update-${Date.now()}.exe`);
    const batPath = path.join(os.tmpdir(), `papillon-updater-${Date.now()}.bat`);
    try {
      await downloadFileWithRedirects(winAsset.browser_download_url, tmpExe);
      const bat = [
        '@echo off',
        'timeout /t 2 /nobreak >nul',
        `:retry`,
        `move /y "${tmpExe}" "${targetExe}" >nul 2>&1`,
        'if errorlevel 1 (timeout /t 1 /nobreak >nul & goto retry)',
        `start "" "${targetExe}"`,
        `del "%~f0"`,
      ].join('\r\n');
      fs.writeFileSync(batPath, bat, 'utf8');
      restoreWindowsCursors(true);
      isQuitting = true;
      const child = spawn('cmd.exe', ['/c', batPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      app.quit();
    } catch {
      await dialog.showMessageBox({
        type: 'error',
        title: '自动更新失败',
        message: '下载或替换更新包失败',
        detail: '将为你打开发布页以便手动下载。',
        buttons: ['好'],
      });
      shell.openExternal(htmlUrl);
    }
  } else if ((winAsset && res.response === 1) || (!winAsset && res.response === 0)) {
    shell.openExternal(htmlUrl);
  }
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
    syncSoftCapeState(false);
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
        syncSoftCapeState(false);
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
      syncSoftCapeState(false);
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
      syncSoftCapeState(true);
      break;
    case 'setIBeamScale':
      currentIBeamScale = Number(value) || 1.0;
      evalJS(`window.PapillonBridge?.setIBeamScale(${currentIBeamScale});`);
      savePrefs();
      syncSoftCapeState(true);
      break;
    case 'setSoftCape':
      softCapeEnabled = Boolean(value);
      syncSoftCapeState(false);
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
      syncSoftCapeState(false);
      rebuildTrayMenu();
      break;
    case 'setLaunchAtLogin':
      app.setLoginItemSettings({ openAtLogin: Boolean(value) });
      break;
    case 'checkUpdates':
      checkForUpdatesWindows(true);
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
      softCapeEnabled = true;
      pollenEnabled = true;
      isPaused = false;
      evalJS(`window.PapillonBridge?.setArtStyle(${JSON.stringify(currentArtStyle)});`);
      evalJS(`window.PapillonBridge?.setScale(${currentScale});`);
      evalJS(`window.PapillonBridge?.setFollowSpeed(${currentFollowSpeed});`);
      evalJS(`window.PapillonBridge?.setDotScale(${currentDotScale});`);
      evalJS(`window.PapillonBridge?.setIBeamScale(${currentIBeamScale});`);
      evalJS(`window.PapillonBridge?.setPollen(true);`);
      evalJS(`window.PapillonBridge?.setPaused(false);`);
      syncSoftCapeState(false);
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

  // Pre-warm hidden settings window shortly after startup so opening preferences is instant!
  setTimeout(() => createSettingsWindow(false), 600);
  // Silently check for updates 5s after startup
  setTimeout(() => checkForUpdatesWindows(false), 5000);
});

app.on('before-quit', () => {
  isQuitting = true;
  if (mouseTimer) clearInterval(mouseTimer);
  restoreWindowsCursors(true);
});

app.on('will-quit', () => {
  restoreWindowsCursors(true);
});

process.on('exit', () => {
  restoreWindowsCursors(true);
});
