/**
 * Pre-build static safety check for Papillon Windows build.
 * Catches syntax errors, missing Electron imports (e.g. nativeTheme),
 * and unsafe cmd.exe / infinite-loop updater patterns BEFORE packaging!
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const dir = __dirname;
const mainPath = path.join(dir, 'main.js');
const preloadPath = path.join(dir, 'preload.js');

// 1. Node syntax check on both entry files
for (const fp of [mainPath, preloadPath]) {
  execFileSync(process.execPath, ['--check', fp], { stdio: 'inherit' });
}

const src = fs.readFileSync(mainPath, 'utf8');

// 2. Verify every used Electron API symbol is imported from require('electron')
const importMatch = src.match(/const\s*\{([^}]+)\}\s*=\s*require\(['"]electron['"]\)/);
if (!importMatch) {
  console.error('FAIL: Could not find require("electron") destructuring in main.js');
  process.exit(1);
}
const imported = new Set(
  importMatch[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)
);

const electronAPIs = [
  'app', 'BrowserWindow', 'Tray', 'Menu', 'screen', 'shell',
  'nativeImage', 'nativeTheme', 'protocol', 'ipcMain', 'dialog',
];
for (const api of electronAPIs) {
  const usedRe = new RegExp(`\\b${api}\\.`);
  if (usedRe.test(src) && !imported.has(api)) {
    console.error(`FAIL: Electron API "${api}" is used in main.js but NOT imported!`);
    process.exit(1);
  }
}

// 3. Guard against unsafe cmd.exe popup or unbounded batch retry loops
if (/spawn\(\s*['"]cmd\.exe['"]/.test(src) || /:retry[\s\S]*goto\s+retry/i.test(src)) {
  console.error('FAIL: Unsafe cmd.exe or unbounded batch retry loop detected in main.js!');
  process.exit(1);
}

console.log('OK: Papillon Windows static safety checks passed.');
