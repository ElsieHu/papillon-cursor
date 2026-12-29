import { SPECIES, getSpeciesById, loadSpeciesFromManifest } from './species.js';
import { DEFAULT_PHYSICS } from './wingPhysics.js';
import { ButterflyController } from './butterflyController.js';

const ART_STYLES = [
  { id: 'natural',    label: '博物' },
  { id: 'watercolor', label: '水彩' },
  { id: 'sumie',      label: '水墨' },
  { id: 'oil',        label: '油画' },
  { id: 'shangmei',   label: '工笔' },
  { id: 'sticker',    label: '贴纸' },
  { id: 'hologram',   label: '科技' },
];

let activeSpecies = SPECIES[0];
let activeStyle = 'natural';
let isDark = false;
let isDraggingToken = false;

const controller = new ButterflyController();
controller.physics = { ...DEFAULT_PHYSICS };
controller.scale = 1.05;
controller.followSpeed = 1.0;
controller.dotScale = 1.0;
controller.ibeamScale = 1.0;
controller.showHotspot = true;
controller.alwaysShowAnchor = true;
controller.artStyle = activeStyle;

const liveCanvas = document.getElementById('live-canvas');
const liveCtx = liveCanvas.getContext('2d');
const petalCanvas = document.getElementById('petal-canvas');
const petalCtx = petalCanvas.getContext('2d');

const speciesPicker = document.getElementById('species-picker');
const stylePicker = document.getElementById('style-picker');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');

const toggleHideCursor = document.getElementById('toggle-hide-cursor');
const togglePollen = document.getElementById('toggle-pollen');
const poetryInput = document.getElementById('poetry-input');
const scrollBox = document.getElementById('scroll-box');

// Real physics-driven drifting watercolor petals (for right-click scatter!)
const driftingPetals = [];

function spawnScatteredPetals(x, y, accentColor, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    const speed = 55 + Math.random() * 115;
    driftingPetals.push({
      x,
      y,
      vx: Math.cos(angle) * speed + 28, // gentle breeze to the right
      vy: Math.sin(angle) * speed - 35,
      rx: 4.5 + Math.random() * 3.8,
      ry: 2.6 + Math.random() * 2.2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 6.5,
      flutterPhase: Math.random() * Math.PI * 2,
      flutterSpeed: 5 + Math.random() * 4,
      age: 0,
      life: 1.45 + Math.random() * 0.85,
      color: i % 4 === 0 ? '#f7d56b' : accentColor,
    });
  }
}

function updateAndDrawPetals(dt) {
  if (driftingPetals.length === 0) return;
  petalCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (let i = driftingPetals.length - 1; i >= 0; i--) {
    const p = driftingPetals[i];
    p.age += dt;
    if (p.age >= p.life) {
      driftingPetals.splice(i, 1);
      continue;
    }
    // Gentle breeze + soft flutter drag
    p.vx = p.vx * Math.exp(-1.5 * dt) + 18 * dt;
    p.vy = p.vy * Math.exp(-1.7 * dt) + 46 * dt;
    p.x += p.vx * dt + Math.sin(p.age * p.flutterSpeed + p.flutterPhase) * 16 * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;

    const t = p.age / p.life;
    const alpha = Math.sin((1 - t) * Math.PI * 0.5) * 0.85;
    const flipScale = 0.45 + 0.55 * Math.abs(Math.cos(p.age * p.flutterSpeed + p.flutterPhase));

    petalCtx.save();
    petalCtx.translate(p.x, p.y);
    petalCtx.rotate(p.rot);
    petalCtx.scale(1, flipScale);
    petalCtx.globalAlpha = alpha;
    const g = petalCtx.createRadialGradient(-p.rx * 0.2, -p.ry * 0.2, 0, 0, 0, p.rx);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.42, p.color);
    g.addColorStop(1, p.color);
    petalCtx.fillStyle = g;
    petalCtx.beginPath();
    petalCtx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    petalCtx.fill();
    petalCtx.restore();
  }
  if (driftingPetals.length === 0) {
    petalCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (const [cv, cx] of [[liveCanvas, liveCtx], [petalCanvas, petalCtx]]) {
    cv.width = Math.floor(window.innerWidth * dpr);
    cv.height = Math.floor(window.innerHeight * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function applyNativeCursorVisibility() {
  document.documentElement.classList.toggle('hide-native-cursor', toggleHideCursor.checked);
}

function detectHoverContext(target) {
  if (!target || typeof target.closest !== 'function') return 'default';
  const el = target.closest('[data-cursor]');
  if (el) return el.dataset.cursor || 'default';
  if (target.closest('textarea, input[type="text"]')) return 'text';
  if (target.closest('button, a, label')) return 'pointer';
  return 'default';
}

function selectSpecies(id) {
  activeSpecies = getSpeciesById(id);
  document.documentElement.style.setProperty('--accent', activeSpecies.accent || '#3464b8');
  speciesPicker.querySelectorAll('.species-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.species === activeSpecies.id);
  });
}

function selectStyle(id) {
  activeStyle = id;
  controller.artStyle = activeStyle;
  stylePicker.querySelectorAll('.species-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.style === activeStyle);
  });
}

function buildSpeciesPicker() {
  speciesPicker.innerHTML = '';
  for (const sp of SPECIES) {
    const btn = document.createElement('button');
    btn.className = `species-chip ${sp.id === activeSpecies.id ? 'active' : ''}`;
    btn.dataset.species = sp.id;
    btn.dataset.cursor = 'pointer';
    btn.innerHTML = `<span class="species-swatch" style="background:${sp.swatch || sp.accent}"></span><span>${sp.name}</span>`;
    btn.addEventListener('click', () => selectSpecies(sp.id));
    speciesPicker.appendChild(btn);
  }
}

function buildStylePicker() {
  stylePicker.innerHTML = '';
  for (const st of ART_STYLES) {
    const btn = document.createElement('button');
    btn.className = `species-chip ${st.id === activeStyle ? 'active' : ''}`;
    btn.dataset.style = st.id;
    btn.dataset.cursor = 'pointer';
    btn.textContent = st.label;
    btn.addEventListener('click', () => selectStyle(st.id));
    stylePicker.appendChild(btn);
  }
}

// Zero-flicker full-height endless scroll (6 copies + silent idle recenter)
const SCROLL_COPIES = 6;
let singleBlockHeight = 0;
let scrollIdleTimer = null;

function buildFieldGuideList() {
  scrollBox.innerHTML = '';
  for (let copy = 0; copy < SCROLL_COPIES; copy++) {
    for (const sp of SPECIES) {
      const row = document.createElement('div');
      row.className = 'field-row';
      row.dataset.cursor = 'pointer';
      row.innerHTML = `
        <span class="field-dot" style="background:${sp.swatch || sp.accent}"></span>
        <div class="field-info">
          <strong>${sp.name}</strong>
          <span>${sp.desc || sp.latin}</span>
        </div>
      `;
      row.addEventListener('click', () => selectSpecies(sp.id));
      scrollBox.appendChild(row);
    }
  }
  requestAnimationFrame(() => {
    singleBlockHeight = scrollBox.scrollHeight / SCROLL_COPIES;
    if (singleBlockHeight > 0) {
      scrollBox.scrollTop = singleBlockHeight * 2.5;
    }
  });
}

function recenterScrollIfNeeded() {
  if (singleBlockHeight <= 0) return;
  const top = scrollBox.scrollTop;
  if (top < singleBlockHeight * 1.2) {
    scrollBox.scrollTop = top + singleBlockHeight * 2;
  } else if (top > singleBlockHeight * 4.2) {
    scrollBox.scrollTop = top - singleBlockHeight * 2;
  }
}

scrollBox.addEventListener('scroll', () => {
  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(recenterScrollIfNeeded, 180);
}, { passive: true });

themeToggle.addEventListener('click', () => {
  isDark = !isDark;
  document.body.dataset.theme = isDark ? 'dark' : 'light';
  themeLabel.textContent = isDark ? '墨夜' : '纸白';
});

toggleHideCursor.addEventListener('change', applyNativeCursorVisibility);
togglePollen.addEventListener('change', () => {
  controller.pollenEnabled = togglePollen.checked;
});

// 4 Tuning Sliders
function bindTuneControl(rangeId, numId, resetId, defaultInt, decimals, onChange) {
  const rangeEl = document.getElementById(rangeId);
  const numEl = document.getElementById(numId);
  const resetBtn = document.getElementById(resetId);
  const minV = Number(rangeEl.min) / 100;
  const maxV = Number(rangeEl.max) / 100;

  function apply(v) {
    const clamped = Math.max(minV, Math.min(maxV, v));
    const intVal = Math.round(clamped * 100);
    rangeEl.value = intVal;
    numEl.value = clamped.toFixed(decimals);
    const pct = ((intVal - Number(rangeEl.min)) / (Number(rangeEl.max) - Number(rangeEl.min))) * 100;
    rangeEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    resetBtn.classList.toggle('dirty', Math.abs(intVal - defaultInt) >= 1);
    onChange(clamped);
  }

  rangeEl.addEventListener('input', () => apply(Number(rangeEl.value) / 100));
  numEl.addEventListener('change', () => {
    const parsed = parseFloat(numEl.value);
    apply(Number.isFinite(parsed) ? parsed : defaultInt / 100);
  });
  numEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') numEl.blur(); });
  resetBtn.addEventListener('click', () => apply(defaultInt / 100));
  apply(defaultInt / 100);
}

bindTuneControl('in-scale',  'num-scale',  'reset-scale',  105, 2, (v) => { controller.scale = v; });
bindTuneControl('in-follow', 'num-follow', 'reset-follow', 100, 1, (v) => { controller.followSpeed = v; });
bindTuneControl('in-dot',    'num-dot',    'reset-dot',    100, 1, (v) => { controller.dotScale = v; });
bindTuneControl('in-ibeam',  'num-ibeam',  'reset-ibeam',  100, 1, (v) => { controller.ibeamScale = v; });

// Global pointer tracking
window.addEventListener('pointermove', (e) => {
  controller.setHoverContext(detectHoverContext(e.target));
  controller.setTarget(e.clientX, e.clientY, isDraggingToken || (e.buttons & 1) === 1);
}, { passive: true });

window.addEventListener('pointerdown', (e) => {
  controller.setTarget(e.clientX, e.clientY, false);
  if (e.button === 2) {
    controller.triggerTwirl(activeSpecies);
    return;
  }
  controller.triggerClick(activeSpecies);
});

window.addEventListener('pointerup', (e) => {
  controller.setTarget(e.clientX, e.clientY, false);
});

window.addEventListener('dblclick', () => {
  controller.triggerTwirl(activeSpecies);
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  controller.triggerTwirl(activeSpecies);
});

window.addEventListener('wheel', (e) => {
  controller.notifyScroll(e.deltaY);
}, { passive: true });

// 1. Hollow Breathing Circles -> Watercolor Blossom -> Right-Click REAL Scattered Petals!
function makeWatercolorBloomSVG(idx) {
  return `
    <span class="bud-ring"></span>
    <svg class="bud-flower-svg" viewBox="0 0 46 46" width="42" height="42" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="bfg-${idx}" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92"/>
          <stop offset="48%" stop-color="var(--accent)" stop-opacity="0.58"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.88"/>
        </radialGradient>
      </defs>
      <g class="petals">
        <ellipse cx="23" cy="11" rx="6.2" ry="9.8" fill="url(#bfg-${idx})" opacity="0.86"/>
        <ellipse cx="34.2" cy="19.2" rx="6.2" ry="9.8" transform="rotate(72 34.2 19.2)" fill="url(#bfg-${idx})" opacity="0.86"/>
        <ellipse cx="30" cy="32.4" rx="6.2" ry="9.8" transform="rotate(144 30 32.4)" fill="url(#bfg-${idx})" opacity="0.86"/>
        <ellipse cx="16" cy="32.4" rx="6.2" ry="9.8" transform="rotate(-144 16 32.4)" fill="url(#bfg-${idx})" opacity="0.86"/>
        <ellipse cx="11.8" cy="19.2" rx="6.2" ry="9.8" transform="rotate(-72 11.8 19.2)" fill="url(#bfg-${idx})" opacity="0.86"/>
      </g>
      <circle class="bud-core" cx="23" cy="23" r="4.4" fill="#f7d56b"/>
      <circle class="bud-core" cx="21.8" cy="21.8" r="1.4" fill="#ffffff" opacity="0.85"/>
    </svg>
  `;
}

const bloomBuds = document.querySelectorAll('#precision-row .bloom-bud');
const btnResetBlooms = document.getElementById('btn-reset-blooms');
const petalToast = document.getElementById('petal-toast');

function syncBlooms() {
  const n = document.querySelectorAll('#precision-row .bloom-bud.bloomed').length;
  btnResetBlooms.hidden = n === 0;
  petalToast.classList.toggle('show', n > 0);
}

bloomBuds.forEach((bud, idx) => {
  bud.innerHTML = makeWatercolorBloomSVG(idx);
  bud.addEventListener('click', (e) => {
    if (!bud.classList.contains('bloomed')) {
      bud.classList.add('bloomed');
      controller.spawnPollen(e.clientX, e.clientY, activeSpecies, 8, 1.15);
      syncBlooms();
    }
  });
  bud.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (bud.classList.contains('bloomed')) {
      const rect = bud.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      bud.classList.remove('bloomed');
      spawnScatteredPetals(cx, cy, activeSpecies.swatch || activeSpecies.accent || '#3464b8', 14);
      controller.triggerTwirl(activeSpecies);
      controller.spawnPollen(cx, cy, activeSpecies, 10, 1.25);
      syncBlooms();
    }
  });
});

btnResetBlooms.addEventListener('click', () => {
  bloomBuds.forEach((b) => b.classList.remove('bloomed'));
  syncBlooms();
});

// 2. Text
poetryInput.addEventListener('input', () => {
  controller.notifyKeystroke(activeSpecies);
});

// 3. Scroll
scrollBox.addEventListener('wheel', (e) => {
  controller.notifyScroll(e.deltaY);
}, { passive: true });

// 4. Drag Watercolor Seed -> Sprouting Dish
const dragArena = document.getElementById('drag-arena');
const dragToken = document.getElementById('drag-token');
const dragArrow = document.getElementById('drag-arrow');
const dropSlot = document.getElementById('drop-slot');
const btnResetPlant = document.getElementById('btn-reset-plant');

let dragStartX = 0;
let dragStartY = 0;
let tokenDX = 0;
let tokenDY = 0;
let baseDX = 0;
let baseDY = 0;

function isOverDropSlot() {
  const tRect = dragToken.getBoundingClientRect();
  const sRect = dropSlot.getBoundingClientRect();
  const cx = tRect.left + tRect.width * 0.5;
  const cy = tRect.top + tRect.height * 0.5;
  return cx >= sRect.left - 16 && cx <= sRect.right + 16 && cy >= sRect.top - 16 && cy <= sRect.bottom + 16;
}

dragToken.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  isDraggingToken = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  baseDX = tokenDX;
  baseDY = tokenDY;
  dragToken.classList.add('dragging');
  dragToken.setPointerCapture(e.pointerId);
  controller.setTarget(e.clientX, e.clientY, true);
});

dragToken.addEventListener('pointermove', (e) => {
  if (!isDraggingToken) return;
  const arenaRect = dragArena.getBoundingClientRect();
  const maxX = Math.max(100, arenaRect.width * 0.56);
  const maxY = Math.max(50, arenaRect.height * 0.36);
  tokenDX = Math.max(-44, Math.min(maxX, baseDX + (e.clientX - dragStartX)));
  tokenDY = Math.max(-maxY, Math.min(maxY, baseDY + (e.clientY - dragStartY)));
  dragToken.style.transform = `translate(${tokenDX}px, ${tokenDY}px) rotate(${Math.max(-18, Math.min(18, tokenDX * 0.12))}deg)`;
  dropSlot.classList.toggle('over', isOverDropSlot());
  controller.setTarget(e.clientX, e.clientY, true);
});

function endTokenDrag(e) {
  if (!isDraggingToken) return;
  isDraggingToken = false;
  dragToken.classList.remove('dragging');
  const planted = isOverDropSlot();
  dropSlot.classList.remove('over');
  if (planted) {
    dropSlot.classList.add('planted');
    dragToken.classList.add('hidden-token');
    dragArrow.classList.add('hidden-token');
    btnResetPlant.hidden = false;
    controller.spawnPollen(e.clientX, e.clientY, activeSpecies, 10, 1.25);
  } else {
    tokenDX = 0;
    tokenDY = 0;
    dragToken.style.transform = '';
  }
  controller.setTarget(e.clientX, e.clientY, false);
}
dragToken.addEventListener('pointerup', endTokenDrag);
dragToken.addEventListener('pointercancel', endTokenDrag);

btnResetPlant.addEventListener('click', () => {
  dropSlot.classList.remove('planted');
  dragToken.classList.remove('hidden-token');
  dragArrow.classList.remove('hidden-token');
  tokenDX = 0;
  tokenDY = 0;
  dragToken.style.transform = '';
  btnResetPlant.hidden = true;
});

// 5. Branch Perch Progress Ring
const perchCard = document.getElementById('botanical-perch');
perchCard.addEventListener('pointerenter', () => perchCard.classList.add('resting'));
perchCard.addEventListener('pointerleave', () => perchCard.classList.remove('resting'));

// 6. Loading (Porcelain Flower Tea — cleanly stops once brewed!)
const btnTestLoading = document.getElementById('btn-test-loading');
const btnResetTea = document.getElementById('btn-reset-tea');
const loadBtnLabel = document.getElementById('load-btn-label');
let teaTimer = null;

btnTestLoading.addEventListener('click', (e) => {
  if (btnTestLoading.classList.contains('steeping') || btnTestLoading.classList.contains('brewed')) return;
  btnTestLoading.classList.add('steeping');
  loadBtnLabel.textContent = '正在冲泡…';
  controller.triggerLoading(3.0);
  clearTimeout(teaTimer);
  teaTimer = setTimeout(() => {
    btnTestLoading.classList.remove('steeping');
    btnTestLoading.classList.add('brewed');
    loadBtnLabel.textContent = '茶已泡好';
    btnResetTea.hidden = false;
    controller.spawnPollen(e.clientX, e.clientY, activeSpecies, 8, 1.1);
  }, 3000);
});

btnResetTea.addEventListener('click', () => {
  clearTimeout(teaTimer);
  btnTestLoading.classList.remove('steeping', 'brewed');
  loadBtnLabel.textContent = '冲一杯花茶';
  btnResetTea.hidden = true;
});

// 7. Interactive Resizable Specimen Frame (4-Axis Soft Resize Arrows!)
const specimenFrame = document.getElementById('specimen-frame');
const frameDim = document.getElementById('frame-dim');
const btnResetFrame = document.getElementById('btn-reset-frame');
let frameW = 132;
let frameH = 92;
let resizingDir = null;
let resizeStartX = 0;
let resizeStartY = 0;
let resizeInitW = 132;
let resizeInitH = 92;

function applyFrameSize() {
  if (!specimenFrame) return;
  specimenFrame.style.width = `${Math.round(frameW)}px`;
  specimenFrame.style.height = `${Math.round(frameH)}px`;
  if (frameDim) frameDim.textContent = `${Math.round(frameW)} × ${Math.round(frameH)}`;
  if (btnResetFrame) btnResetFrame.hidden = (Math.abs(frameW - 132) < 2 && Math.abs(frameH - 92) < 2);
}

if (specimenFrame) {
  specimenFrame.querySelectorAll('.rh').forEach((handle) => {
    handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      resizingDir = handle.dataset.dir;
      resizeStartX = e.clientX;
      resizeStartY = e.clientY;
      resizeInitW = frameW;
      resizeInitH = frameH;
      handle.setPointerCapture(e.pointerId);
      controller.setHoverContext(handle.dataset.cursor);
      controller.setTarget(e.clientX, e.clientY, true);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!resizingDir) return;
      const dx = e.clientX - resizeStartX;
      const dy = e.clientY - resizeStartY;
      if (resizingDir.includes('e')) frameW = Math.max(76, Math.min(200, resizeInitW + dx * 1.4));
      if (resizingDir.includes('w')) frameW = Math.max(76, Math.min(200, resizeInitW - dx * 1.4));
      if (resizingDir.includes('s')) frameH = Math.max(58, Math.min(148, resizeInitH + dy * 1.4));
      if (resizingDir.includes('n')) frameH = Math.max(58, Math.min(148, resizeInitH - dy * 1.4));
      applyFrameSize();
      controller.setHoverContext(handle.dataset.cursor);
      controller.setTarget(e.clientX, e.clientY, true);
    });
    const stopResize = (e) => {
      if (!resizingDir) return;
      resizingDir = null;
      controller.setTarget(e.clientX, e.clientY, false);
    };
    handle.addEventListener('pointerup', stopResize);
    handle.addEventListener('pointercancel', stopResize);
  });
}

if (btnResetFrame) {
  btnResetFrame.addEventListener('click', () => {
    frameW = 132;
    frameH = 92;
    applyFrameSize();
  });
}

// 8. Interactive Wing-Vein Zoom Specimen (Zoom-In / Zoom-Out Soft Cursors!)
const zoomSpecimen = document.getElementById('zoom-specimen');
const zoomHint = document.getElementById('zoom-hint');
let isZoomed = false;
if (zoomSpecimen) {
  zoomSpecimen.addEventListener('click', () => {
    isZoomed = !isZoomed;
    zoomSpecimen.classList.toggle('zoomed', isZoomed);
    zoomSpecimen.dataset.cursor = isZoomed ? 'zoom-out' : 'zoom-in';
    controller.setHoverContext(zoomSpecimen.dataset.cursor);
    if (zoomHint) zoomHint.textContent = isZoomed ? '再次点击还原' : '点击放大细看翅脉';
  });
}

// Animation Loop
let lastTs = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  updateAndDrawPetals(dt);

  controller.pollenEnabled = togglePollen.checked;
  const pose = controller.update(dt, activeSpecies);

  liveCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  controller.render(liveCtx, pose, activeSpecies, isDark);

  requestAnimationFrame(tick);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
applyNativeCursorVisibility();
buildStylePicker();

loadSpeciesFromManifest('./species/').then(() => {
  activeSpecies = SPECIES[0];
  buildSpeciesPicker();
  buildFieldGuideList();
  selectSpecies(activeSpecies.id);
}).catch(() => {
  buildSpeciesPicker();
  buildFieldGuideList();
  selectSpecies(activeSpecies.id);
});

requestAnimationFrame(tick);
