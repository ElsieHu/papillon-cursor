import { SPECIES, getSpeciesById, loadSpeciesFromManifest } from './species.js';
import { CLIPS, getClipById, renderButterfly, DEFAULT_PHYSICS } from './wingPhysics.js';
import { ButterflyController } from './butterflyController.js';

let activeView = window.location.hash === '#sheet' ? 'sheet' : 'play';
let activeSpecies = SPECIES[0];
let isDark = false;

// Wing Lab State
let labClip = getClipById('cruise');
let labPlaying = true;
let labSpeed = 1.0;
let labProgress = 0;
let labHeading = -Math.PI * 0.25;
let labTiltDeg = 28;
let labScale = 2.2;
let labShowRig = false;
let physics = { ...DEFAULT_PHYSICS };

const controller = new ButterflyController();

// DOM
const liveCanvas = document.getElementById('live-canvas');
const liveCtx = liveCanvas.getContext('2d');
const labCanvas = document.getElementById('lab-canvas');
const labCtx = labCanvas.getContext('2d');

const tabBtns = document.querySelectorAll('.tab-btn');
const viewPlay = document.getElementById('view-play');
const viewSheet = document.getElementById('view-sheet');
const speciesPicker = document.getElementById('species-picker');
const speciesSubtitle = document.getElementById('species-subtitle');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');

// Play controls
const toggleHideCursor = document.getElementById('toggle-hide-cursor');
const toggleHotspot = document.getElementById('toggle-hotspot');
const togglePollen = document.getElementById('toggle-pollen');
const togglePlayRig = document.getElementById('toggle-play-rig');
const playFollowSpeed = document.getElementById('play-follow-speed');
const outPlayFollow = document.getElementById('out-play-follow');
const playDotScale = document.getElementById('play-dot-scale');
const outPlayDot = document.getElementById('out-play-dot');
const liveTriggerText = document.getElementById('live-trigger-text');
const liveStateText = document.getElementById('live-state-text');
const liveFlapHz = document.getElementById('live-flap-hz');

const btnTestClick = document.getElementById('btn-test-click');
const btnTestTwirl = document.getElementById('btn-test-twirl');
const btnTestLoading = document.getElementById('btn-test-loading');
const poetryInput = document.getElementById('poetry-input');
const scrollBox = document.getElementById('scroll-box');
const dragCard = document.getElementById('drag-petal');

// Lab controls
const labClipTitle = document.getElementById('lab-clip-title');
const labClipTrigger = document.getElementById('lab-clip-trigger');
const labClipDesc = document.getElementById('lab-clip-desc');
const labPhaseReadout = document.getElementById('lab-phase-readout');
const labShowRigInput = document.getElementById('lab-show-rig');
const btnPrevFrame = document.getElementById('btn-prev-frame');
const btnPlayPause = document.getElementById('btn-play-pause');
const btnNextFrame = document.getElementById('btn-next-frame');
const frameScrubber = document.getElementById('frame-scrubber');
const frameCounter = document.getElementById('frame-counter');
const speedGroup = document.getElementById('speed-group');
const clipGrid = document.getElementById('clip-grid');
const dirPad = document.getElementById('dir-pad');
const stripsList = document.getElementById('strips-list');

const sliderTilt = document.getElementById('slider-tilt');
const outTilt = document.getElementById('out-tilt');
const sliderScale = document.getElementById('slider-scale');
const outScale = document.getElementById('out-scale');
const sliderAsym = document.getElementById('slider-asymmetry');
const outAsym = document.getElementById('out-asymmetry');
const sliderHindLag = document.getElementById('slider-hind-lag');
const outHindLag = document.getElementById('out-hind-lag');
const sliderFlex = document.getElementById('slider-flex');
const outFlex = document.getElementById('out-flex');
const sliderBob = document.getElementById('slider-bob');
const outBob = document.getElementById('out-bob');
const btnResetPhysics = document.getElementById('btn-reset-physics');

function resizeCanvases() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  liveCanvas.width = Math.floor(window.innerWidth * dpr);
  liveCanvas.height = Math.floor(window.innerHeight * dpr);
  liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const rect = labCanvas.parentElement.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    labCanvas.width = Math.floor(rect.width * dpr);
    labCanvas.height = Math.floor(rect.height * dpr);
    labCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function applyNativeCursorVisibility() {
  const shouldHide = activeView === 'play' && toggleHideCursor.checked;
  document.documentElement.classList.toggle('hide-native-cursor', shouldHide);
}

function setView(view) {
  activeView = view;
  window.history.replaceState(null, '', view === 'sheet' ? '#sheet' : '#play');
  tabBtns.forEach((btn) => {
    const isAct = btn.dataset.view === view;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });
  viewPlay.classList.toggle('active', view === 'play');
  viewSheet.classList.toggle('active', view === 'sheet');
  liveCanvas.style.display = view === 'play' ? 'block' : 'none';
  applyNativeCursorVisibility();
  requestAnimationFrame(() => {
    resizeCanvases();
    if (view === 'sheet') renderAllStrips();
  });
}

function selectSpecies(id) {
  activeSpecies = getSpeciesById(id);
  document.documentElement.style.setProperty('--accent', activeSpecies.accent);
  speciesSubtitle.textContent = `${activeSpecies.latin} · ${activeSpecies.desc}`;
  document.querySelectorAll('.species-chip').forEach((el) => {
    el.classList.toggle('active', el.dataset.species === activeSpecies.id);
  });
  if (activeView === 'sheet') renderAllStrips();
}

function buildSpeciesPicker() {
  speciesPicker.innerHTML = '';
  for (const sp of SPECIES) {
    const btn = document.createElement('button');
    btn.className = `species-chip ${sp.id === activeSpecies.id ? 'active' : ''}`;
    btn.dataset.species = sp.id;
    btn.title = `${sp.name} (${sp.latin}) — ${sp.desc}`;
    btn.innerHTML = `<span class="species-swatch" style="background:${sp.swatch}"></span><span>${sp.name}</span>`;
    btn.addEventListener('click', () => selectSpecies(sp.id));
    speciesPicker.appendChild(btn);
  }
}

function buildClipGrid() {
  clipGrid.innerHTML = '';
  for (const clip of CLIPS) {
    const btn = document.createElement('button');
    btn.className = `clip-btn ${clip.id === labClip.id ? 'active' : ''}`;
    btn.dataset.clip = clip.id;
    btn.textContent = clip.label;
    btn.addEventListener('click', () => selectLabClip(clip.id));
    clipGrid.appendChild(btn);
  }
}

function selectLabClip(clipId) {
  labClip = getClipById(clipId);
  labProgress = 0;
  labClipTitle.textContent = `${labClip.en} · ${labClip.label}`;
  labClipTrigger.textContent = `触发：${labClip.trigger}`;
  labClipDesc.textContent = labClip.desc;
  document.querySelectorAll('.clip-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.clip === labClip.id);
  });
  document.querySelectorAll('.strip-card').forEach((c) => {
    c.classList.toggle('active', c.dataset.clip === labClip.id);
  });
}

function buildDirPad() {
  const dirs = [
    { label: '↖', yaw: -Math.PI * 0.25 },
    { label: '↑', yaw: 0 },
    { label: '↗', yaw: Math.PI * 0.25 },
    { label: '←', yaw: -Math.PI * 0.5 },
    null,
    { label: '→', yaw: Math.PI * 0.5 },
    { label: '↙', yaw: -Math.PI * 0.75 },
    { label: '↓', yaw: Math.PI },
    { label: '↘', yaw: Math.PI * 0.75 },
  ];
  dirPad.innerHTML = '';
  dirs.forEach((d) => {
    if (!d) {
      const center = document.createElement('div');
      center.className = 'dir-center';
      dirPad.appendChild(center);
      return;
    }
    const btn = document.createElement('button');
    btn.className = 'dir-btn';
    btn.textContent = d.label;
    if (Math.abs(d.yaw - labHeading) < 0.05) btn.classList.add('active');
    btn.addEventListener('click', () => {
      labHeading = d.yaw;
      dirPad.querySelectorAll('.dir-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderAllStrips();
    });
    dirPad.appendChild(btn);
  });
}

function buildStripsDOM() {
  stripsList.innerHTML = '';
  for (const clip of CLIPS) {
    const card = document.createElement('div');
    card.className = `strip-card ${clip.id === labClip.id ? 'active' : ''}`;
    card.dataset.clip = clip.id;
    card.innerHTML = `
      <div class="strip-card-head">
        <div class="strip-head-left">
          <strong>${clip.label} · ${clip.en}</strong>
          <span class="trigger-pill">${clip.trigger}</span>
        </div>
        <span class="strip-meta">${clip.frames} frames · ${clip.duration.toFixed(2)}s</span>
      </div>
      <canvas class="strip-canvas" data-strip="${clip.id}"></canvas>
    `;
    card.addEventListener('click', () => {
      selectLabClip(clip.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    stripsList.appendChild(card);
  }
}

function renderAllStrips() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cols = 10;
  for (const clip of CLIPS) {
    const canvas = stripsList.querySelector(`canvas[data-strip="${clip.id}"]`);
    if (!canvas) continue;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) continue;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const cellW = rect.width / cols;
    const cellH = rect.height;

    for (let i = 0; i < cols; i++) {
      const u = i / cols;
      const pose = clip.sample(u);

      if (i > 0) {
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(i * cellW, 10);
        ctx.lineTo(i * cellW, cellH - 10);
        ctx.stroke();
      }

      renderButterfly(ctx, {
        x: (i + 0.5) * cellW,
        y: cellH * 0.54,
        scale: Math.min(0.95, cellW / 104),
        yaw: labHeading,
        pose,
        species: activeSpecies,
        physics,
        tiltDeg: labTiltDeg,
        showRig: labShowRig,
        isDark,
      });
    }
  }
}

function syncPhysicsToController() {
  controller.physics = { ...physics };
}

// Navigation & Theme
tabBtns.forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));
themeToggle.addEventListener('click', () => {
  isDark = !isDark;
  document.body.dataset.theme = isDark ? 'dark' : 'light';
  themeLabel.textContent = isDark ? '墨夜' : '纸白';
  if (activeView === 'sheet') renderAllStrips();
});

toggleHideCursor.addEventListener('change', applyNativeCursorVisibility);
toggleHotspot.addEventListener('change', () => {
  controller.showHotspot = toggleHotspot.checked;
});
togglePollen.addEventListener('change', () => {
  controller.pollenEnabled = togglePollen.checked;
});
togglePlayRig.addEventListener('change', () => {
  controller.showRig = togglePlayRig.checked;
});

playFollowSpeed.addEventListener('input', () => {
  const v = Number(playFollowSpeed.value) / 100;
  controller.followSpeed = v;
  outPlayFollow.textContent = v >= 2.85 ? '紧跟' : `${v.toFixed(1)}×`;
});

playDotScale.addEventListener('input', () => {
  const v = Number(playDotScale.value) / 100;
  controller.dotScale = v;
  outPlayDot.textContent = `${v.toFixed(1)}×`;
});

// Detect semantic cursor context under pointer (pointer, text, perch, default)
function detectCursorContext(el) {
  if (!el) return 'default';
  if (el.closest('[data-cursor="perch"]')) return 'perch';
  if (el.closest('textarea, input[type="text"], [data-cursor="text"]')) return 'text';
  if (el.closest('button, a, label, [data-cursor="pointer"]')) return 'pointer';
  return 'default';
}

window.addEventListener('pointermove', (e) => {
  if (activeView !== 'play') return;
  controller.setHoverContext(detectCursorContext(e.target));
  controller.setTarget(e.clientX, e.clientY, e.buttons === 1);
});

window.addEventListener('pointerdown', (e) => {
  if (activeView !== 'play') return;
  if (e.button === 0) {
    controller.setTarget(e.clientX, e.clientY, true);
    if (!e.target.closest('.topbar, .play-dock, input, label')) {
      controller.triggerClick(activeSpecies);
    }
  }
});

window.addEventListener('pointerup', () => {
  controller.isDragging = false;
});

window.addEventListener('dblclick', (e) => {
  if (activeView !== 'play') return;
  if (!e.target.closest('.topbar, .play-dock, textarea, input')) {
    controller.triggerTwirl(activeSpecies);
  }
});

window.addEventListener('contextmenu', (e) => {
  if (activeView !== 'play') return;
  e.preventDefault();
  controller.triggerTwirl(activeSpecies);
});

// Global & scroll-box wheel events -> Scroll Up / Scroll Down animations!
window.addEventListener(
  'wheel',
  (e) => {
    if (activeView !== 'play') return;
    controller.notifyScroll(e.deltaY);
  },
  { passive: true }
);

// Typing in the poetry input -> gentle keystroke wing whisper!
poetryInput.addEventListener('input', () => {
  controller.notifyKeystroke(activeSpecies);
});

// Interactive sandbox buttons
btnTestClick.addEventListener('click', (e) => {
  e.stopPropagation();
  controller.triggerClick(activeSpecies);
});

btnTestTwirl.addEventListener('click', (e) => {
  e.stopPropagation();
  controller.triggerTwirl(activeSpecies);
});

btnTestLoading.addEventListener('click', (e) => {
  e.stopPropagation();
  controller.triggerLoading(3.2);
});

// Micro precision-click dots
const microDots = document.querySelectorAll('.micro-dot');
const precisionStatus = document.getElementById('precision-status');
microDots.forEach((dot) => {
  dot.addEventListener('click', (e) => {
    e.stopPropagation();
    dot.classList.toggle('lit');
    const litCount = document.querySelectorAll('.micro-dot.lit').length;
    precisionStatus.textContent = `${litCount} / ${microDots.length}`;
    controller.triggerClick(activeSpecies);
  });
});

// Draggable silk card
let dragOffset = null;
let cardPos = { x: 0, y: 0 };
dragCard.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  dragCard.setPointerCapture(e.pointerId);
  dragCard.classList.add('dragging');
  dragOffset = { x: e.clientX - cardPos.x, y: e.clientY - cardPos.y };
  controller.isDragging = true;
});
dragCard.addEventListener('pointermove', (e) => {
  if (!dragOffset) return;
  cardPos.x = e.clientX - dragOffset.x;
  cardPos.y = e.clientY - dragOffset.y;
  dragCard.style.transform = `translate(${cardPos.x}px, ${cardPos.y}px)`;
  controller.setTarget(e.clientX, e.clientY, true);
});
dragCard.addEventListener('pointerup', () => {
  dragOffset = null;
  dragCard.classList.remove('dragging');
  controller.isDragging = false;
});

// Bottom dock demo triggers (locked until mouse moves > 72px so you can actually watch them!)
document.querySelectorAll('#demo-triggers button').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = btn.dataset.trigger;
    const loop = !['click', 'twirl', 'startled'].includes(id);
    controller.triggerClip(id, loop);
    if (id === 'click' || id === 'twirl') {
      controller.spawnPollen(controller.x, controller.y, activeSpecies, 13, 1.2);
    }
  });
});

// Wing Lab Transport & Sliders
btnPlayPause.addEventListener('click', () => {
  labPlaying = !labPlaying;
  btnPlayPause.textContent = labPlaying ? '暂停' : '播放';
});

btnPrevFrame.addEventListener('click', () => {
  labPlaying = false;
  btnPlayPause.textContent = '播放';
  labProgress = (labProgress - 1 / labClip.frames + 1) % 1;
});

btnNextFrame.addEventListener('click', () => {
  labPlaying = false;
  btnPlayPause.textContent = '播放';
  labProgress = (labProgress + 1 / labClip.frames) % 1;
});

frameScrubber.addEventListener('input', () => {
  labPlaying = false;
  btnPlayPause.textContent = '播放';
  labProgress = Number(frameScrubber.value) / 1000;
});

speedGroup.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    labSpeed = Number(btn.dataset.speed);
    speedGroup.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

labShowRigInput.addEventListener('change', () => {
  labShowRig = labShowRigInput.checked;
  renderAllStrips();
});

sliderTilt.addEventListener('input', () => {
  labTiltDeg = Number(sliderTilt.value);
  outTilt.textContent = `${labTiltDeg}°`;
  renderAllStrips();
});

sliderScale.addEventListener('input', () => {
  labScale = Number(sliderScale.value) / 10;
  outScale.textContent = `${labScale.toFixed(1)}×`;
});

sliderAsym.addEventListener('input', () => {
  physics.asymmetry = Number(sliderAsym.value) / 100;
  outAsym.textContent = physics.asymmetry.toFixed(2);
  syncPhysicsToController();
  renderAllStrips();
});

sliderHindLag.addEventListener('input', () => {
  physics.hindLag = Number(sliderHindLag.value) / 100;
  outHindLag.textContent = `${physics.hindLag.toFixed(2)} rad`;
  syncPhysicsToController();
  renderAllStrips();
});

sliderFlex.addEventListener('input', () => {
  physics.tipFlex = Number(sliderFlex.value) / 100;
  outFlex.textContent = physics.tipFlex.toFixed(2);
  syncPhysicsToController();
  renderAllStrips();
});

sliderBob.addEventListener('input', () => {
  physics.bobScale = Number(sliderBob.value) / 100;
  outBob.textContent = `${physics.bobScale.toFixed(2)}×`;
  syncPhysicsToController();
});

btnResetPhysics.addEventListener('click', () => {
  physics = { ...DEFAULT_PHYSICS };
  sliderAsym.value = Math.round(physics.asymmetry * 100);
  outAsym.textContent = physics.asymmetry.toFixed(2);
  sliderHindLag.value = Math.round(physics.hindLag * 100);
  outHindLag.textContent = `${physics.hindLag.toFixed(2)} rad`;
  sliderFlex.value = Math.round(physics.tipFlex * 100);
  outFlex.textContent = physics.tipFlex.toFixed(2);
  sliderBob.value = Math.round(physics.bobScale * 100);
  outBob.textContent = `${physics.bobScale.toFixed(2)}×`;
  syncPhysicsToController();
  renderAllStrips();
});

window.addEventListener('resize', () => {
  resizeCanvases();
  if (activeView === 'sheet') renderAllStrips();
});

// Main Animation Loop
let lastTs = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  if (activeView === 'play') {
    liveCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const pose = controller.update(dt, activeSpecies);
    controller.render(liveCtx, pose, activeSpecies, isDark);
    liveTriggerText.textContent = controller.triggerLabel;
    liveStateText.textContent = controller.stateLabel;
    liveFlapHz.textContent = `${controller.flapHz.toFixed(1)} Hz`;
  } else {
    if (labPlaying) {
      labProgress = (labProgress + (dt * labSpeed) / labClip.duration) % 1;
      frameScrubber.value = Math.round(labProgress * 1000);
    }
    const frameIdx = Math.min(labClip.frames, Math.floor(labProgress * labClip.frames) + 1);
    frameCounter.textContent = `${frameIdx} / ${labClip.frames}`;

    const rect = labCanvas.parentElement.getBoundingClientRect();
    labCtx.clearRect(0, 0, rect.width, rect.height);

    const cx = rect.width * 0.5;
    const cy = rect.height * 0.52;
    const ringR = Math.min(rect.width, rect.height) * 0.34;
    labCtx.save();
    labCtx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(34,31,27,0.08)';
    labCtx.lineWidth = 1;
    labCtx.beginPath();
    labCtx.ellipse(cx, cy + 16, ringR, ringR * Math.cos((labTiltDeg * Math.PI) / 180), 0, 0, Math.PI * 2);
    labCtx.stroke();
    labCtx.restore();

    const pose = labClip.sample(labProgress);
    labPhaseReadout.textContent = `φ ${(pose.phase % (Math.PI * 2)).toFixed(2)} rad`;

    renderButterfly(labCtx, {
      x: cx,
      y: cy,
      scale: labScale,
      yaw: labHeading,
      pose,
      species: activeSpecies,
      physics,
      tiltDeg: labTiltDeg,
      showRig: labShowRig,
      showHotspot: true,
      isDark,
    });
  }

  requestAnimationFrame(tick);
}

// Init (load extensible species JSONs if served via HTTP, fallback to built-in)
loadSpeciesFromManifest('./species/').then(() => {
  buildSpeciesPicker();
  selectSpecies(activeSpecies.id);
});
buildSpeciesPicker();
buildClipGrid();
buildDirPad();
buildStripsDOM();
selectSpecies(activeSpecies.id);
selectLabClip(labClip.id);
setView(activeView);
requestAnimationFrame(tick);
