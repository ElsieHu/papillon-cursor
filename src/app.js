import { SPECIES, getSpeciesById, loadSpeciesFromManifest } from './species.js';
import { renderButterfly, DEFAULT_PHYSICS } from './wingPhysics.js';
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
const physics = { ...DEFAULT_PHYSICS };
const controller = new ButterflyController();

const liveCanvas = document.getElementById('live-canvas');
const liveCtx = liveCanvas.getContext('2d');
const speciesPicker = document.getElementById('species-picker');
const stylePicker = document.getElementById('style-picker');
const speciesSubtitle = document.getElementById('species-subtitle');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');

const toggleHideCursor = document.getElementById('toggle-hide-cursor');
const togglePollen = document.getElementById('toggle-pollen');
const liveStateText = document.getElementById('live-state-text');
const btnTestClick = document.getElementById('btn-test-click');
const btnTestTwirl = document.getElementById('btn-test-twirl');
const btnTestLoading = document.getElementById('btn-test-loading');
const poetryInput = document.getElementById('poetry-input');
const scrollBox = document.getElementById('scroll-box');
const dragCard = document.getElementById('drag-petal');

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  liveCanvas.width = Math.floor(window.innerWidth * dpr);
  liveCanvas.height = Math.floor(window.innerHeight * dpr);
  liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function applyNativeCursorVisibility() {
  document.documentElement.classList.toggle('hide-native-cursor', toggleHideCursor.checked);
}

function selectSpecies(id) {
  activeSpecies = getSpeciesById(id);
  document.documentElement.style.setProperty('--accent', activeSpecies.accent || '#3464b8');
  speciesSubtitle.textContent = `${activeSpecies.name}（${activeSpecies.latin}）· ${activeSpecies.desc || ''}`;
  speciesPicker.querySelectorAll('.species-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.species === activeSpecies.id);
  });
}

function selectStyle(id) {
  activeStyle = id;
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

// Theme toggle
themeToggle.addEventListener('click', () => {
  isDark = !isDark;
  document.body.dataset.theme = isDark ? 'dark' : 'light';
  themeLabel.textContent = isDark ? '墨夜' : '纸白';
});

toggleHideCursor.addEventListener('change', applyNativeCursorVisibility);

// Global pointer tracking
window.addEventListener('pointermove', (e) => {
  controller.onPointerMove(e.clientX, e.clientY, e.target);
}, { passive: true });

window.addEventListener('pointerdown', (e) => {
  if (e.button === 2) {
    controller.onTwirl(e.clientX, e.clientY, activeSpecies);
    return;
  }
  controller.onPointerDown(e.clientX, e.clientY, activeSpecies, e.target);
});

window.addEventListener('pointerup', () => controller.onPointerUp());

window.addEventListener('dblclick', (e) => {
  controller.onTwirl(e.clientX, e.clientY, activeSpecies);
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  controller.onTwirl(e.clientX, e.clientY, activeSpecies);
});

window.addEventListener('wheel', (e) => {
  controller.onWheel(e.deltaY);
}, { passive: true });

// Precision click dots
const precisionDots = document.querySelectorAll('#precision-row .micro-dot');
const precisionStatus = document.getElementById('precision-status');
precisionDots.forEach((dot) => {
  dot.addEventListener('click', () => {
    dot.classList.toggle('lit');
    const count = document.querySelectorAll('#precision-row .micro-dot.lit').length;
    precisionStatus.textContent = `${count} / ${precisionDots.length}`;
  });
});

btnTestClick.addEventListener('click', (e) => {
  controller.onPointerDown(e.clientX, e.clientY, activeSpecies, btnTestClick);
  setTimeout(() => controller.onPointerUp(), 90);
});

btnTestTwirl.addEventListener('click', (e) => {
  controller.onTwirl(e.clientX, e.clientY, activeSpecies);
});

btnTestLoading.addEventListener('click', () => {
  controller.triggerLoading(2.8);
});

poetryInput.addEventListener('input', () => {
  controller.onKeyTap();
});

scrollBox.addEventListener('wheel', (e) => {
  controller.onWheel(e.deltaY);
}, { passive: true });

// Draggable card
let isDraggingCard = false;
let dragStartX = 0;
let dragStartY = 0;
let cardOffsetX = 0;
let cardOffsetY = 0;

dragCard.addEventListener('pointerdown', (e) => {
  isDraggingCard = true;
  dragStartX = e.clientX - cardOffsetX;
  dragStartY = e.clientY - cardOffsetY;
  dragCard.classList.add('dragging');
  dragCard.setPointerCapture(e.pointerId);
});

dragCard.addEventListener('pointermove', (e) => {
  if (!isDraggingCard) return;
  cardOffsetX = Math.max(-72, Math.min(72, e.clientX - dragStartX));
  cardOffsetY = Math.max(-44, Math.min(44, e.clientY - dragStartY));
  dragCard.style.transform = `translate(${cardOffsetX}px, ${cardOffsetY}px)`;
});

function releaseDragCard() {
  if (!isDraggingCard) return;
  isDraggingCard = false;
  dragCard.classList.remove('dragging');
  cardOffsetX = 0;
  cardOffsetY = 0;
  dragCard.style.transform = '';
}
dragCard.addEventListener('pointerup', releaseDragCard);
dragCard.addEventListener('pointercancel', releaseDragCard);

// Animation loop
let lastTs = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  const state = controller.update(dt, activeSpecies, togglePollen.checked);
  liveStateText.textContent = state.label;

  liveCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  // Subtle pollen trail
  if (togglePollen.checked && state.pollen.length > 0) {
    for (const p of state.pollen) {
      const alpha = Math.max(0, 1 - p.age / p.life) * 0.72;
      liveCtx.save();
      liveCtx.globalAlpha = alpha;
      liveCtx.fillStyle = p.color;
      liveCtx.beginPath();
      liveCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      liveCtx.fill();
      liveCtx.restore();
    }
  }

  // Soft-dot cursor anchor when hovering interactive targets
  if (state.dotAlpha > 0.02) {
    liveCtx.save();
    liveCtx.globalAlpha = state.dotAlpha;
    const r = 4.6;
    const g = liveCtx.createRadialGradient(state.pointerX, state.pointerY, 0, state.pointerX, state.pointerY, r * 2.1);
    g.addColorStop(0, activeSpecies.swatch || activeSpecies.accent || '#3464b8');
    g.addColorStop(0.55, `${activeSpecies.swatch || activeSpecies.accent || '#3464b8'}99`);
    g.addColorStop(1, `${activeSpecies.swatch || activeSpecies.accent || '#3464b8'}00`);
    liveCtx.fillStyle = g;
    liveCtx.beginPath();
    liveCtx.arc(state.pointerX, state.pointerY, r * 2.1, 0, Math.PI * 2);
    liveCtx.fill();
    liveCtx.restore();
  }

  renderButterfly(liveCtx, {
    x: state.x,
    y: state.y,
    scale: 1.05,
    yaw: state.yaw,
    pose: state.pose,
    species: activeSpecies,
    physics,
    tiltDeg: state.tiltDeg,
    showRig: false,
    showHotspot: false,
    isDark,
    artStyle: activeStyle,
  });

  requestAnimationFrame(tick);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
applyNativeCursorVisibility();
buildStylePicker();

loadSpeciesFromManifest('./species/manifest.json').then(() => {
  activeSpecies = SPECIES[0];
  buildSpeciesPicker();
  selectSpecies(activeSpecies.id);
}).catch(() => {
  buildSpeciesPicker();
  selectSpecies(activeSpecies.id);
});

requestAnimationFrame(tick);
