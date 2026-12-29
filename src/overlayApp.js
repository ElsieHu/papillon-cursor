import { SPECIES, getSpeciesById, registerSpeciesList, loadSpeciesFromManifest } from './species.js';
import { ButterflyController } from './butterflyController.js';

const canvas = document.getElementById('overlay-canvas');
const ctx = canvas.getContext('2d');
const controller = new ButterflyController();

// In desktop companion mode, the native OS cursor provides 100% accurate pointing,
// so the subtle mist dot is optional (off by default, toggleable from the menu bar).
controller.showHotspot = false;
controller.pollenEnabled = true;
controller.onRestStateChange = (resting) => {
  if (window.webkit?.messageHandlers?.papillonRestState) {
    window.webkit.messageHandlers.papillonRestState.postMessage({ resting: Boolean(resting) });
  }
};

let desiredSpeciesId = SPECIES[0].id;
let activeSpecies = SPECIES[0];
let paused = false;
let isDark = false;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resize);
resize();

// Native Host Bridge (called by macOS Swift WKWebView or Windows Electron)
window.PapillonBridge = {
  setMouse(x, y, isDragging = false) {
    controller.setTarget(x, y, Boolean(isDragging));
  },
  setHoverContext(ctxName) {
    controller.setHoverContext(ctxName || 'default');
  },
  leftClick() {
    controller.triggerClick(activeSpecies);
  },
  rightClick() {
    controller.triggerTwirl(activeSpecies);
  },
  scroll(deltaY) {
    controller.notifyScroll(deltaY);
  },
  keystroke() {
    controller.notifyKeystroke(activeSpecies);
  },
  setSpecies(id) {
    desiredSpeciesId = id;
    activeSpecies = getSpeciesById(id);
  },
  setArtStyle(styleId) {
    controller.artStyle = styleId || 'natural';
  },
  loadCustomSpecies(list) {
    registerSpeciesList(list);
    activeSpecies = getSpeciesById(desiredSpeciesId);
  },
  setScale(scale) {
    controller.scale = Math.max(0.5, Math.min(2.2, Number(scale) || 1.0));
  },
  setFollowSpeed(speed) {
    controller.followSpeed = Math.max(0.35, Math.min(3.0, Number(speed) || 1.0));
  },
  setDotScale(dotScale) {
    controller.dotScale = Math.max(0.6, Math.min(5.0, Number(dotScale) || 1.0));
  },
  setIBeamScale(ibeamScale) {
    controller.ibeamScale = Math.max(0.6, Math.min(2.8, Number(ibeamScale) || 1.0));
  },
  setRestDelay(sec) {
    const v = Number(sec);
    controller.restDelayBase = Number.isFinite(v) ? v : 5.0;
  },
  setPollen(enabled) {
    controller.pollenEnabled = Boolean(enabled);
  },
  setMistDot(enabled) {
    controller.showHotspot = Boolean(enabled);
    // Keep smart auto-appear (only shows on pointer/text hover or click, never permanently stuck on!)
    controller.alwaysShowAnchor = false;
  },
  setDarkMode(dark) {
    isDark = Boolean(dark);
  },
  setPaused(p) {
    paused = Boolean(p);
    if (paused) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  },
};

let lastTs = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  if (!paused) {
    try {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const pose = controller.update(dt, activeSpecies);
      controller.render(ctx, pose, activeSpecies, isDark);
    } catch (err) {
      console.error('[Papillon render error]', err);
    }
  }
}

// Auto-load bundled species manifest immediately, then notify native host that Bridge is ready
loadSpeciesFromManifest('./species/').then(() => {
  activeSpecies = getSpeciesById(desiredSpeciesId);
  if (window.webkit?.messageHandlers?.papillonOverlayReady) {
    window.webkit.messageHandlers.papillonOverlayReady.postMessage({ ready: true });
  }
});

requestAnimationFrame(tick);
