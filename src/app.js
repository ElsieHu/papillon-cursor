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
const speciesPicker = document.getElementById('species-picker');
const stylePicker = document.getElementById('style-picker');
const speciesSubtitle = document.getElementById('species-subtitle');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');

const toggleHideCursor = document.getElementById('toggle-hide-cursor');
const togglePollen = document.getElementById('toggle-pollen');
const liveStateText = document.getElementById('live-state-text');

const btnTestTwirl = document.getElementById('btn-test-twirl');
const btnTestLoading = document.getElementById('btn-test-loading');
const loadBtnLabel = document.getElementById('load-btn-label');
const poetryInput = document.getElementById('poetry-input');
const scrollBox = document.getElementById('scroll-box');

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  liveCanvas.width = Math.floor(window.innerWidth * dpr);
  liveCanvas.height = Math.floor(window.innerHeight * dpr);
  liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  speciesSubtitle.textContent = `${activeSpecies.name}（${activeSpecies.latin}）· ${activeSpecies.desc || ''}`;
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

function buildFieldGuideList() {
  scrollBox.innerHTML = '';
  // Render 3 identical copies for seamless infinite bidirectional looping!
  for (let copy = 0; copy < 3; copy++) {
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
    const third = scrollBox.scrollHeight / 3;
    if (third > 0) scrollBox.scrollTop = third;
  });
}

let isWrappingScroll = false;
scrollBox.addEventListener('scroll', () => {
  if (isWrappingScroll) return;
  const third = scrollBox.scrollHeight / 3;
  if (third <= 0) return;
  if (scrollBox.scrollTop < third * 0.35) {
    isWrappingScroll = true;
    scrollBox.scrollTop += third;
    isWrappingScroll = false;
  } else if (scrollBox.scrollTop > third * 1.65) {
    isWrappingScroll = true;
    scrollBox.scrollTop -= third;
    isWrappingScroll = false;
  }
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

// 4 Tuning Sliders (sync slider + numeric input + reset button)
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

// Global pointer tracking (using exact ButterflyController API!)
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

// 1. Starlight Click Buds
const starBuds = document.querySelectorAll('#precision-row .star-bud');
const precisionStatus = document.getElementById('precision-status');
starBuds.forEach((bud) => {
  bud.addEventListener('click', () => {
    bud.classList.toggle('lit');
    const count = document.querySelectorAll('#precision-row .star-bud.lit').length;
    precisionStatus.textContent = `${count} / ${starBuds.length}`;
  });
});

btnTestTwirl.addEventListener('click', () => {
  controller.triggerTwirl(activeSpecies);
});

// 2. Notepad Typing
poetryInput.addEventListener('input', () => {
  controller.notifyKeystroke(activeSpecies);
});

// 3. Scroll Field Guide
scrollBox.addEventListener('wheel', (e) => {
  controller.notifyScroll(e.deltaY);
}, { passive: true });

// 4. Intuitive Drag Token -> Drop Slot
const dragArena = document.getElementById('drag-arena');
const dragToken = document.getElementById('drag-token');
const dropSlot = document.getElementById('drop-slot');
const dropSlotLabel = document.getElementById('drop-slot-label');
const dragBadge = document.getElementById('drag-badge');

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
  return cx >= sRect.left - 12 && cx <= sRect.right + 12 && cy >= sRect.top - 12 && cy <= sRect.bottom + 12;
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
  const maxX = Math.max(80, arenaRect.width * 0.58);
  const maxY = Math.max(44, arenaRect.height * 0.36);
  tokenDX = Math.max(-40, Math.min(maxX, baseDX + (e.clientX - dragStartX)));
  tokenDY = Math.max(-maxY, Math.min(maxY, baseDY + (e.clientY - dragStartY)));
  dragToken.style.transform = `translate(${tokenDX}px, ${tokenDY}px)`;

  const over = isOverDropSlot();
  dropSlot.classList.toggle('over', over);
  controller.setTarget(e.clientX, e.clientY, true);
});

function endTokenDrag(e) {
  if (!isDraggingToken) return;
  isDraggingToken = false;
  dragToken.classList.remove('dragging');
  const landed = isOverDropSlot();
  dropSlot.classList.remove('over');
  dropSlot.classList.toggle('landed', landed);
  if (landed) {
    dropSlotLabel.textContent = '✓ 已落定';
    dragBadge.textContent = '再拖回来试试';
    controller.spawnPollen(e.clientX, e.clientY, activeSpecies, 6, 1.1);
  } else {
    tokenDX = 0;
    tokenDY = 0;
    dragToken.style.transform = '';
    dropSlotLabel.textContent = '落点';
    dragBadge.textContent = '拖动滑块至虚线框';
  }
  controller.setTarget(e.clientX, e.clientY, false);
}
dragToken.addEventListener('pointerup', endTokenDrag);
dragToken.addEventListener('pointercancel', endTokenDrag);

// 6. Orbit Loading Button
let loadTimer = null;
btnTestLoading.addEventListener('click', () => {
  controller.triggerLoading(3.0);
  btnTestLoading.classList.add('loading');
  loadBtnLabel.textContent = '盘旋加载中…';
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => {
    btnTestLoading.classList.remove('loading');
    loadBtnLabel.textContent = '触发加载';
  }, 3000);
});

// Animation Loop
let lastTs = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  controller.pollenEnabled = togglePollen.checked;
  const pose = controller.update(dt, activeSpecies);
  liveStateText.textContent = controller.stateLabel || '悠然漫飞';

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
