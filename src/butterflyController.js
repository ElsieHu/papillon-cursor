import { getClipById, renderButterfly, DEFAULT_PHYSICS } from './wingPhysics.js';

const TAU = Math.PI * 2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function normalizeAngle(a) {
  return ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

function lerpAngle(a, b, t) {
  const diff = normalizeAngle(b - a);
  return normalizeAngle(a + diff * t);
}

const DEFAULT_PERSONALITY = {
  glideBias: 1.0,
  perchDelay: 2.8,
  baskFreq: 1.0,
  baskSpan: 1.7,
  startleMode: 'normal',
  stealthAlpha: 1.0,
  sparkleBias: 1.0,
  nightBoost: 1.0,
  flapTempo: 1.0,
  orbitRadius: 28,
  hoverWander: 1.0,
};

function getPersonality(species) {
  return species && species.personality
    ? { ...DEFAULT_PERSONALITY, ...species.personality }
    : DEFAULT_PERSONALITY;
}

/**
 * Live interactive butterfly cursor controller (v5 — Art-Style Cohesive VFX & Refined Common Actions).
 *
 * Refined common interactions:
 * - Left-click: crisp dragonfly-tap dive (LOCKED heading — zero head shake!) + style-matched ripple/particles
 * - Double-click: joyful double-flutter upward hop + twin concentric ripple
 * - Right-click: brisk 0.32s side wing-fan flourish (never delays the next menu click!)
 * - Scroll Down: true motionless-wing streamlined dive (amp ≈ 0.03) with 0.18s bounce debounce
 * - Scroll Up: energetic high-frequency climb (4.6Hz, pitched upward)
 * - Drag: tucks closely over the dot carrying it with a faint gossamer light-thread
 * - Mouse Shake: responsive sweeping 360° aerial ballet arc + shimmering scale ribbon
 * - Idle Rest: smoothly morphs resting point into an art-style cohesive emblem
 *   (Natural warm firefly / Sumi-e ink halo / Watercolor wash / Oil gold bead /
 *    Gongbi filigree gold ring / Sticker cute star / Hologram rotating energy orb!)
 */
export class ButterflyController {
  constructor() {
    this.targetX = window.innerWidth * 0.56;
    this.targetY = window.innerHeight * 0.36;

    this.x = this.targetX + 26;
    this.y = this.targetY + 22;
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.smoothYawRate = 0;
    this.isMoving = false;

    this.yaw = -0.58;
    this.roll = 0;
    this.pitch = 0.16;
    this.alt = 22;
    this.bobAmp = 3.2;

    this.phase = 0;
    this.amp = 0.85;
    this.mid = 0.34;
    this.flapHz = 2.2;
    this.antennaSway = 0;
    this.renderAlpha = 1.0;

    this.stillTime = 0;
    this.wasPerched = false;
    this.restBlend = 0; // 0..1 smooth blend into resting emblem
    this.isDragging = false;
    this.hoverContext = 'default';
    this.glideTimer = 0;
    this.recentSpeed = 0;
    this.artStyle = 'natural';
    this.ibeamScale = 1.0;

    // Refined common action timers
    this.clickPeckTimer = 0;
    this.clickPeckYaw = -0.58; // Locked heading during tap — zero head shaking!
    this.lastClickTs = 0;
    this.doubleClickTimer = 0;
    this.rightFanTimer = 0;    // Brisk 0.32s side wing-fan flourish on right-click
    this.takeoffTimer = 0;
    this.flashEyesTimer = 0;
    this.shakeOrbitTimer = 0;  // Graceful 1.05s aerial ballet arc on mouse shake
    this.shakeOrbitDur = 1.05;
    this.shakeOrbitCenterX = 0;
    this.shakeOrbitCenterY = 0;
    this.seekArcTimer = 0;
    this.seekArcDir = 1;
    this.isDarkContext = false;
    this.restToyPhase = 0;
    this.toyInteractPulse = 0;
    this.toyBubbles = [];
    this.bubbleTouchTimer = 0; // Physical fly-over & feet-touch timer for watercolor bubble
    this.bubbleTouchedThisCycle = false;
    this.sumieRipples = [];    // Tranquil xuan-paper ink-wash ripples for sumi-e rest
    this.wasRestActive = false;
    this.onRestStateChange = null;

    // Scroll & typing reactive timers (with 0.18s direction debounce)
    this.scrollDir = 0;
    this.scrollTimer = 0;
    this.lastScrollTs = 0;
    this.typePulse = 0;

    // Precision reticle smooth animations
    this.reticleScale = 1.0;
    this.reticleOpacity = 0.0;
    this.clickAnchorTimer = 0;
    this.ripples = [];

    // Shake detector (responsive & natural)
    this.lastMoveDirX = 0;
    this.shakeScore = 0;
    this.pendingShake = false;

    // One-shot or demo clip (e.g., Loading orbit)
    this.activeClip = null;
    this.clipTime = 0;
    this.clipElapsed = 0;
    this.clipLoop = false;
    this.clipLockDist = 0;
    this.clipAnchorX = 0;
    this.clipAnchorY = 0;
    this.clipMaxDuration = 0;

    // Telemetry
    this.triggerLabel = '默认静止';
    this.stateLabel = '原地悬停 · Hover';

    // Particles
    this.particles = [];
    this.pollenEnabled = true;
    this.showHotspot = true;
    this.alwaysShowAnchor = false;
    this.showRig = false;
    this.scale = 1.04;
    this.followSpeed = 1.0;
    this.dotScale = 1.0;
    this.restDelayBase = 5.0; // Default 5s; <= 0 disables auto-rest
    this.sumieDipTimer = 0;
    this.physics = { ...DEFAULT_PHYSICS };
  }

  setHoverContext(ctxName) {
    this.hoverContext = ctxName || 'default';
  }

  setTarget(x, y, isDrag = false) {
    const dx = x - this.targetX;
    const dy = y - this.targetY;
    const dist = Math.hypot(dx, dy);

    if (dist > 1.5) {
      if (this.wasPerched && dist > 6 && !isDrag) {
        this.takeoffTimer = 0.36;
        this.wasPerched = false;
      }
      // Cancel right-click flourish & bubble-touch lock immediately on user movement!
      if (this.rightFanTimer > 0 && dist > 8) {
        this.rightFanTimer = 0;
      }
      this.bubbleTouchTimer = 0;
      this.bubbleTouchLockTimer = 0;
      this.sumieDipTimer = 0;
      this.stillTime = 0;
      // Immediately clear resting prop on mouse movement so it NEVER trails as a ghost/afterimage!
      if (dist > 2.2) {
        this.restBlend = 0;
      }

      if (this.activeClip && this.clipLoop) {
        const movedFromAnchor = Math.hypot(x - this.clipAnchorX, y - this.clipAnchorY);
        if (movedFromAnchor > this.clipLockDist) {
          this.activeClip = null;
        }
      }

      if (Math.abs(dx) > 14 && !isDrag) {
        const dir = Math.sign(dx);
        if (this.lastMoveDirX !== 0 && dir !== this.lastMoveDirX) {
          this.shakeScore = Math.min(10, this.shakeScore + 2.1);
          if (this.shakeScore > 4.6 && this.shakeOrbitTimer <= 0 && this.flashEyesTimer <= 0) {
            this.pendingShake = true;
            this.shakeScore = 0;
          }
        }
        this.lastMoveDirX = dir;
      }
    }

    this.targetX = x;
    this.targetY = y;
    this.isDragging = isDrag;
  }

  notifyScroll(deltaY) {
    if (Math.abs(deltaY) < 1.2) return;
    const now = performance.now();
    const newDir = deltaY > 0 ? 1 : -1;
    // 0.18s direction debounce filters trackpad end-of-scroll bounce!
    if (this.scrollTimer > 0.12 && newDir !== this.scrollDir && (now - this.lastScrollTs) < 180) {
      return;
    }
    this.scrollDir = newDir;
    this.scrollTimer = 0.56;
    this.lastScrollTs = now;
    this.stillTime = 0;
    this.wasPerched = false;
    if (this.activeClip && this.clipLoop) {
      this.activeClip = null;
    }
  }

  notifyKeystroke(species) {
    this.typePulse = 1.0;
    if (this.pollenEnabled && species && Math.random() < 0.25) {
      this.spawnStyleParticles(this.x, this.y, species, 1, 0.30);
    }
  }

  triggerClick(species) {
    const p = getPersonality(species);
    const now = performance.now();
    const isDouble = now - this.lastClickTs < 380;
    this.lastClickTs = now;

    this.stillTime = 0;
    this.wasPerched = false;
    this.rightFanTimer = 0;
    this.clickAnchorTimer = 0.55;
    this.clickPeckTimer = 0.34;
    // Lock heading cleanly during the tap so the butterfly NEVER shakes its head!
    this.clickPeckYaw = this.yaw;

    if (isDouble) {
      this.doubleClickTimer = 0.56;
    }
    if (p.startleMode === 'flashEyes') {
      this.flashEyesTimer = 0.68;
    }

    this.ripples.push({
      x: this.targetX,
      y: this.targetY,
      life: 0,
      maxLife: isDouble ? 0.58 : 0.46,
      maxRad: isDouble ? 27 : 20,
      style: this.artStyle,
    });
    if (isDouble) {
      this.ripples.push({
        x: this.targetX,
        y: this.targetY,
        life: -0.09,
        maxLife: 0.48,
        maxRad: 18,
        style: this.artStyle,
      });
    }

    if (this.pollenEnabled && species) {
      const n = Math.round((isDouble ? 9 : 5) * p.sparkleBias);
      this.spawnStyleParticles(this.targetX, this.targetY, species, Math.max(3, n), isDouble ? 1.12 : 0.90);
    }
  }

  triggerTwirl(species) {
    // Right-click: brisk 0.32s side wing-fan flourish (distinct from left-click, never delays menu clicks!)
    const p = getPersonality(species);
    this.stillTime = 0;
    this.wasPerched = false;
    this.clickPeckTimer = 0;
    this.rightFanTimer = 0.32;
    if (p.startleMode === 'flashEyes') {
      this.flashEyesTimer = 0.65;
    }

    this.ripples.push({
      x: this.targetX,
      y: this.targetY,
      life: 0,
      maxLife: 0.38,
      maxRad: 22,
      style: this.artStyle,
      arcOnly: true,
    });
    if (this.pollenEnabled && species) {
      this.spawnStyleParticles(this.x + 8, this.y - 4, species, Math.round(4 * p.sparkleBias), 0.78);
    }
  }

  triggerLoading(seconds = 3.0) {
    this.triggerClip('loading', true, seconds);
  }

  triggerClip(clipId, loop = false, maxDuration = 0) {
    this.activeClip = getClipById(clipId);
    this.clipTime = 0;
    this.clipElapsed = 0;
    this.clipLoop = loop;
    this.clipMaxDuration = maxDuration;
    this.clipAnchorX = this.targetX;
    this.clipAnchorY = this.targetY;
    this.clipLockDist = loop ? 72 : 0;
    this.triggerLabel = this.activeClip.trigger || '动效演示';
    this.stateLabel = `${this.activeClip.label} · ${this.activeClip.en}`;
  }

  spawnStyleParticles(x, y, species, count = 3, boost = 1.0) {
    const style = this.artStyle || 'natural';
    const baseColors = (species && species.pollen) || ['#ffffff'];
    let palette = baseColors;
    let kind = 'dot';

    if (style === 'sumie') {
      palette = this.isDarkContext ? ['#d8e2ee', '#a8b6c8', '#eef4fa'] : ['#242830', '#48505c', '#6e7682'];
      kind = 'ink';
    } else if (style === 'watercolor') {
      palette = [species?.swatch || '#74b6f5', species?.accent || '#4a8fe0', ...(baseColors.slice(0, 2))];
      kind = 'drop';
    } else if (style === 'oil') {
      palette = ['#f2c96b', '#e6a84a', species?.swatch || '#d99a3c'];
      kind = 'fleck';
    } else if (style === 'shangmei') {
      palette = ['#e6be63', '#f5da8c', '#d49e3a'];
      kind = 'gold';
    } else if (style === 'sticker') {
      palette = ['#ffd45e', '#ff8cb8', '#7ac7ff', '#9be59f'];
      kind = 'star';
    } else if (style === 'hologram') {
      palette = ['#58f0ff', '#a87dff', '#78c8ff', '#ff7ae2'];
      kind = 'pixel';
    }

    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const spd = (14 + Math.random() * 34) * boost;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 5,
        size: kind === 'star' ? (2.6 + Math.random() * 2.2) : (1.1 + Math.random() * 2.0),
        life: 0,
        maxLife: 0.52 + Math.random() * 0.55,
        color: palette[Math.floor(Math.random() * palette.length)],
        twinkle: Math.random() * TAU,
        kind,
        rot: Math.random() * TAU,
      });
    }
  }

  update(dt, species) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const p = getPersonality(species);
    const nightMul = this.isDarkContext ? p.nightBoost : 1.0;

    this.shakeScore = Math.max(0, this.shakeScore - clampedDt * 4.2);
    this.scrollTimer = Math.max(0, this.scrollTimer - clampedDt);
    this.typePulse = Math.max(0, this.typePulse - clampedDt * 4.5);
    this.clickPeckTimer = Math.max(0, this.clickPeckTimer - clampedDt);
    this.doubleClickTimer = Math.max(0, this.doubleClickTimer - clampedDt);
    this.rightFanTimer = Math.max(0, this.rightFanTimer - clampedDt);
    this.takeoffTimer = Math.max(0, this.takeoffTimer - clampedDt);
    this.flashEyesTimer = Math.max(0, this.flashEyesTimer - clampedDt);
    this.shakeOrbitTimer = Math.max(0, this.shakeOrbitTimer - clampedDt);
    this.seekArcTimer = Math.max(0, this.seekArcTimer - clampedDt);

    // Mouse shake -> sweeping graceful 360° aerial ballet arc + sparkle ribbon!
    if (this.pendingShake) {
      this.pendingShake = false;
      if (p.startleMode === 'flashEyes') {
        this.flashEyesTimer = 0.85;
      } else {
        this.shakeOrbitTimer = this.shakeOrbitDur;
        this.shakeOrbitCenterX = this.targetX;
        this.shakeOrbitCenterY = this.targetY;
      }
      if (this.pollenEnabled && species) {
        this.spawnStyleParticles(this.x, this.y, species, Math.round(14 * p.sparkleBias), 1.3);
      }
    }

    if (this.takeoffTimer > 0.32 && this.pollenEnabled && species) {
      this.spawnStyleParticles(this.x, this.y, species, Math.round(4 * p.sparkleBias), 0.9);
    }

    const autoRestEnabled = this.restDelayBase > 0;
    const personalityFactor = Math.max(0.75, Math.min(1.25, p.perchDelay / 2.8));
    const restDelay = this.hoverContext === 'perch'
      ? 1.1
      : (autoRestEnabled ? this.restDelayBase * personalityFactor : 1e9);
    const isResting = autoRestEnabled && !this.isMoving && !this.isDragging && this.stillTime > restDelay && this.shakeOrbitTimer <= 0 && this.rightFanTimer <= 0;
    if (isResting) {
      this.restBlend = lerp(this.restBlend, 1.0, 1 - Math.exp(-3.8 * clampedDt));
    } else {
      // Disappear cleanly & immediately when rest ends — ZERO trailing afterimage!
      this.restBlend = 0;
    }

    // Notify native host when entering/leaving idle rest so ALL OS cursors (Arrow/PointingHand/IBeam) hide cleanly!
    const restActiveNow = this.restBlend > 0.45 && isResting;
    if (restActiveNow !== this.wasRestActive) {
      this.wasRestActive = restActiveNow;
      if (typeof this.onRestStateChange === 'function') {
        this.onRestStateChange(restActiveNow);
      }
    }

    // Drive serene interactive idle toy rhythm while resting!
    if (isResting) {
      this.restToyPhase += clampedDt;
      const st = this.artStyle || 'natural';
      const prevCycle = Math.floor((this.restToyPhase - clampedDt) / 3.4);
      const curCycle = Math.floor(this.restToyPhase / 3.4);
      if (curCycle > prevCycle && this.restToyPhase > 1.2) {
        if (st === 'hologram') {
          this.toyInteractPulse = 1.0;
          this.ripples.push({ x: this.targetX, y: this.targetY, life: 0, maxLife: 0.72, maxRad: 30, style: 'hologram' });
        } else if (st === 'sumie') {
          this.toyInteractPulse = 1.0;
          this.sumieDipTimer = 0.56;
          // 3-wave concentric ripple train centered right underneath the butterfly's feet!
          const spScale = Math.max(0.85, this.scale * ((species && species.wingScale) || 1.0));
          const rxCenter = this.targetX + 4;
          const ryCenter = this.targetY + 11 * spScale;
          const baseSeed = Math.random() * TAU;
          for (let w = 0; w < 3; w++) {
            this.sumieRipples.push({
              x: rxCenter,
              y: ryCenter,
              life: -w * 0.36,
              maxLife: 2.55 - w * 0.12,
              maxRad: 36 - w * 4,
              seed: baseSeed + w * 0.9,
              ringIdx: w,
            });
          }
        } else if (st === 'sticker') {
          this.toyInteractPulse = 1.0;
          if (this.pollenEnabled && species) {
            this.spawnStyleParticles(this.targetX, this.targetY, species, 3, 0.72);
          }
        } else if (st === 'watercolor') {
          // Physically fly over to the bubble & tap it with feet!
          this.bubbleTouchTimer = 0.92;
          this.bubbleTouchLockTimer = 1.42;
          this.bubbleTouchedThisCycle = false;
        } else if (st === 'shangmei' && this.pollenEnabled && species) {
          this.toyInteractPulse = 1.0;
          this.spawnStyleParticles(this.targetX, this.targetY, species, 3, 0.45);
        }
      }
    } else {
      this.restToyPhase = 0;
      this.bubbleTouchTimer = 0;
      this.bubbleTouchLockTimer = 0;
      this.sumieDipTimer = 0;
    }
    this.toyInteractPulse = Math.max(0, this.toyInteractPulse - clampedDt * 2.0);
    this.bubbleTouchTimer = Math.max(0, this.bubbleTouchTimer - clampedDt);
    this.bubbleTouchLockTimer = Math.max(0, (this.bubbleTouchLockTimer || 0) - clampedDt);
    this.sumieDipTimer = Math.max(0, (this.sumieDipTimer || 0) - clampedDt);

    // Trigger bubble squish + mini-bubbles at the exact moment butterfly's feet touch the bubble!
    if (this.bubbleTouchTimer > 0) {
      const u = 1 - this.bubbleTouchTimer / 0.92;
      if (u >= 0.44 && !this.bubbleTouchedThisCycle) {
        this.bubbleTouchedThisCycle = true;
        this.toyInteractPulse = 1.0;
        const pastel = ['#8cc8ff', '#d6a8ff', '#ffb8d2', '#8ee6d4'];
        const count = Math.random() < 0.5 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          this.toyBubbles.push({
            x: this.targetX - 10 + (Math.random() - 0.5) * 8,
            y: this.targetY + 8,
            vx: -5 + (Math.random() - 0.5) * 8,
            vy: -13 - Math.random() * 9,
            r: 2.2 + Math.random() * 2.4,
            life: 0,
            maxLife: 1.7 + Math.random() * 0.7,
            color: pastel[Math.floor(Math.random() * pastel.length)],
          });
        }
      }
    }

    // Update tranquil sumi-e ink-wash ripples
    for (let i = this.sumieRipples.length - 1; i >= 0; i--) {
      const r = this.sumieRipples[i];
      r.life += clampedDt;
      if (r.life >= r.maxLife) this.sumieRipples.splice(i, 1);
    }

    // Update floating mini watercolor bubbles
    for (let i = this.toyBubbles.length - 1; i >= 0; i--) {
      const b = this.toyBubbles[i];
      b.life += clampedDt;
      if (b.life >= b.maxLife) {
        this.toyBubbles.splice(i, 1);
        continue;
      }
      b.x += (b.vx + Math.sin(b.life * 4.5) * 5) * clampedDt;
      b.y += b.vy * clampedDt;
    }

    // Dynamic desired position relative to cursor point
    let offsetX = 26;
    let offsetY = 22;

    if (this.shakeOrbitTimer > 0) {
      // Sweeping graceful aerial ballet arc (wide smooth 360° glide!)
      const prog = 1 - this.shakeOrbitTimer / this.shakeOrbitDur;
      const ease = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
      const ang = 0.55 + ease * TAU;
      const rx = 56 * Math.sin(prog * Math.PI * 0.85 + 0.15);
      const ry = 38 * Math.sin(prog * Math.PI * 0.85 + 0.15);
      offsetX = Math.cos(ang) * Math.max(20, rx);
      offsetY = Math.sin(ang) * Math.max(16, ry) - Math.sin(prog * Math.PI) * 14;
    } else if (this.clickPeckTimer > 0) {
      // Crisp dragonfly-tap: clean smooth dip toward the dot & spring back (zero overshoot!)
      const u = 1 - this.clickPeckTimer / 0.34;
      const dip = Math.sin(u * Math.PI);
      offsetX = lerp(25, 13, dip);
      offsetY = lerp(21, 10, dip);
    } else if (this.rightFanTimer > 0) {
      // Brisk side wing-fan flourish: leans gracefully to the right-top without flying away!
      const u = 1 - this.rightFanTimer / 0.32;
      const fan = Math.sin(u * Math.PI);
      offsetX = 26 + fan * 9;
      offsetY = 22 - fan * 6;
    } else if (this.isDragging) {
      offsetX = 12;
      offsetY = 10;
    } else if (this.hoverContext === 'text') {
      offsetX = 16;
      offsetY = 7;
    } else if (isResting) {
      const landT = Math.min(1, (this.stillTime - restDelay) / 0.85);
      const st = this.artStyle || 'natural';
      const spScale = Math.max(0.85, this.scale * ((species && species.wingScale) || 1.0));
      if (st === 'hologram') {
        const floatY = Math.sin(this.restToyPhase * 2.2) * 3.4;
        const pulse = Math.sin(this.toyInteractPulse * Math.PI);
        offsetX = lerp(26, 0, landT);
        offsetY = lerp(22, -20 * spScale + floatY - pulse * 3.5, landT);
      } else if (st === 'sumie') {
        // Serene water-skimming perch with a delicate foot-dip right as each ripple wave-train begins!
        const dip = this.sumieDipTimer > 0 ? Math.sin((1 - this.sumieDipTimer / 0.56) * Math.PI) * 3.4 : 0;
        offsetX = lerp(26, 4, landT);
        offsetY = lerp(22, -2 + dip, landT);
      } else if (st === 'shangmei') {
        // Perches delicately ON the crescent moon (dark) or Gongbi branch arch (light)!
        offsetX = lerp(26, 0, landT);
        offsetY = lerp(22, -2 * spScale, landT);
      } else if (st === 'oil') {
        // Perches delicately on the upper rim of the wooden oil-painting palette!
        offsetX = lerp(26, 4, landT);
        offsetY = lerp(22, -6 * spScale, landT);
      } else if (st === 'watercolor') {
        // Physically flies over to touch the bubble with its feet, then flutters back!
        if (this.bubbleTouchTimer > 0) {
          const u = 1 - this.bubbleTouchTimer / 0.92;
          const touch = Math.sin(u * Math.PI); // 0 -> 1 (touch at bubble!) -> 0
          offsetX = lerp(22, -8, touch);
          offsetY = lerp(-8, 2, touch) - Math.sin(u * Math.PI * 2) * 3.5;
        } else {
          offsetX = lerp(26, 22, landT);
          offsetY = lerp(22, -8 + Math.sin(this.restToyPhase * 1.8) * 1.8, landT);
        }
      } else {
        const nudge = Math.sin(this.toyInteractPulse * Math.PI) * 4.0;
        offsetX = lerp(26, 21 - nudge, landT);
        offsetY = lerp(22, 14 - nudge * 0.6, landT);
      }
    } else if (this.seekArcTimer > 0) {
      const u = this.seekArcTimer / 0.55;
      const arc = Math.sin(u * Math.PI) * 12 * p.hoverWander;
      offsetX = 24 + Math.cos(u * Math.PI) * arc * this.seekArcDir;
      offsetY = 20 - Math.sin(u * Math.PI) * arc * 0.6;
    }

    const desiredX = this.targetX + offsetX;
    const desiredY = this.targetY + offsetY;

    const baseFollow = this.clickPeckTimer > 0 ? 18.0 : this.shakeOrbitTimer > 0 ? 14.0 : this.isDragging ? 13.5 : 9.5;
    const followRate = this.followSpeed >= 2.85 ? 60 : baseFollow * Math.max(0.35, this.followSpeed);
    const prevX = this.x;
    const prevY = this.y;
    this.x = lerp(this.x, desiredX, 1 - Math.exp(-followRate * clampedDt));
    this.y = lerp(this.y, desiredY, 1 - Math.exp(-followRate * clampedDt));

    const instVx = (this.x - prevX) / clampedDt;
    const instVy = (this.y - prevY) / clampedDt;

    const velSmooth = 1 - Math.exp(-9 * clampedDt);
    this.smoothVx = lerp(this.smoothVx, instVx, velSmooth);
    this.smoothVy = lerp(this.smoothVy, instVy, velSmooth);
    const speed = Math.hypot(this.smoothVx, this.smoothVy);
    this.recentSpeed = lerp(this.recentSpeed, speed, 1 - Math.exp(-5 * clampedDt));

    const wasMoving = this.isMoving;
    // Suppress false 'isMoving' triggers during autonomous bubble-touch flight AND spring return so butterfly NEVER whips its head!
    if ((this.bubbleTouchLockTimer || 0) > 0) {
      this.isMoving = false;
    } else if (!this.isMoving && speed > 62) {
      this.isMoving = true;
    } else if (this.isMoving && speed < 22) {
      this.isMoving = false;
      if (wasMoving && this.recentSpeed > 240 && !this.isDragging && this.shakeOrbitTimer <= 0) {
        this.seekArcTimer = 0.55;
        this.seekArcDir = this.smoothVx >= 0 ? 1 : -1;
      }
    }

    const glideThresh = 290 / Math.max(0.65, p.glideBias);
    if (this.recentSpeed > glideThresh && speed < 155 && this.glideTimer <= 0 && !this.activeClip && this.shakeOrbitTimer <= 0) {
      this.glideTimer = 0.55 * p.glideBias;
    }
    if (this.glideTimer > 0) {
      this.glideTimer = Math.max(0, this.glideTimer - clampedDt);
    }

    // Smooth heading & banking (ZERO head-shaking on click!)
    if (this.shakeOrbitTimer > 0) {
      const targetYaw = Math.atan2(this.smoothVx, -this.smoothVy);
      this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.exp(-12 * clampedDt));
      this.roll = lerp(this.roll, 0.36, 1 - Math.exp(-8 * clampedDt));
    } else if (this.clickPeckTimer > 0) {
      // Keep steady, graceful locked heading during tap!
      this.yaw = lerpAngle(this.yaw, this.clickPeckYaw, 1 - Math.exp(-12 * clampedDt));
      this.roll = lerp(this.roll, 0, 1 - Math.exp(-10 * clampedDt));
    } else if (this.rightFanTimer > 0) {
      // Gentle side tilt flourish
      const u = 1 - this.rightFanTimer / 0.32;
      const fan = Math.sin(u * Math.PI);
      this.yaw = lerpAngle(this.yaw, -0.58 + fan * 0.42, 1 - Math.exp(-14 * clampedDt));
      this.roll = lerp(this.roll, -0.34 * fan, 1 - Math.exp(-14 * clampedDt));
    } else if (this.isMoving) {
      const targetYaw = Math.atan2(this.smoothVx, -this.smoothVy);
      const prevYaw = this.yaw;
      const turnStrength = Math.min(1, (speed - 22) / 150) * 7.8;
      this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.exp(-turnStrength * clampedDt));
      const yawDelta = normalizeAngle(this.yaw - prevYaw);
      this.smoothYawRate = lerp(this.smoothYawRate, yawDelta / clampedDt, 1 - Math.exp(-6 * clampedDt));
      const targetRoll = Math.max(-0.44, Math.min(0.44, this.smoothYawRate * 0.075));
      this.roll = lerp(this.roll, targetRoll, 1 - Math.exp(-6.5 * clampedDt));
      this.stillTime = 0;
    } else {
      this.stillTime += clampedDt;
      this.smoothYawRate = lerp(this.smoothYawRate, 0, 1 - Math.exp(-7 * clampedDt));
      const idleYaw = this.hoverContext === 'text'
        ? -0.22
        : (isResting && this.artStyle === 'natural')
          ? -0.62 + Math.sin(this.restToyPhase * 1.4) * 0.24
          : -0.62;
      this.yaw = lerpAngle(this.yaw, idleYaw, 1 - Math.exp(-4.0 * clampedDt));
      const idleRoll = this.hoverContext === 'text' ? 0.26 : this.stillTime > restDelay ? 0.16 : 0;
      this.roll = lerp(this.roll, idleRoll, 1 - Math.exp(-4.0 * clampedDt));
    }

    if (this.stillTime > restDelay + 0.9 && !this.isMoving && !this.isDragging) {
      this.wasPerched = true;
    }

    // Species stealth alpha while resting (Glasswing & Pireta gently melt into background)
    const targetAlpha = isResting ? p.stealthAlpha : 1.0;
    this.renderAlpha = lerp(this.renderAlpha, targetAlpha, 1 - Math.exp(-2.8 * clampedDt));

    // Shimmering style-matched particles during flight, shake ballet, or night Luna flight
    const shimmerRate = this.shakeOrbitTimer > 0
      ? 36 * p.sparkleBias
      : (speed > 170 || this.scrollTimer > 0.1)
        ? 14 * p.sparkleBias * nightMul
        : (this.isDarkContext && p.nightBoost > 1.1 ? 3.2 : 0);
    if (this.pollenEnabled && shimmerRate > 0 && Math.random() < clampedDt * shimmerRate) {
      this.spawnStyleParticles(this.x, this.y, species, 1, this.shakeOrbitTimer > 0 ? 0.72 : 0.44);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += clampedDt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vx *= Math.exp(-2.5 * clampedDt);
      pt.vy = pt.vy * Math.exp(-2.5 * clampedDt) + (pt.kind === 'pixel' ? 2 : 10) * clampedDt;
      pt.x += pt.vx * clampedDt;
      pt.y += pt.vy * clampedDt;
      pt.rot += clampedDt * 2.2;
    }

    // Update ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life += clampedDt;
      if (r.life >= r.maxLife) {
        this.ripples.splice(i, 1);
      }
    }

    // Smart reticle auto-appear
    this.clickAnchorTimer = Math.max(0, this.clickAnchorTimer - clampedDt);
    let targetOpacity = 0.0;
    if (this.alwaysShowAnchor) {
      targetOpacity = isResting ? 0.85 : 0.88;
    } else {
      const wantsAnchor =
        this.hoverContext === 'pointer' ||
        this.hoverContext === 'text' ||
        this.clickAnchorTimer > 0 ||
        isResting;
      targetOpacity = wantsAnchor ? 1.0 : 0.0;
    }
    const fadeRate = targetOpacity > this.reticleOpacity ? 12 : 5.5;
    this.reticleOpacity = lerp(this.reticleOpacity, targetOpacity, 1 - Math.exp(-fadeRate * clampedDt));

    const targetReticle = this.hoverContext === 'pointer' ? 1.15 : 1.0;
    this.reticleScale = lerp(this.reticleScale, targetReticle, 1 - Math.exp(-10 * clampedDt));

    // Active clip (e.g., Loading orbit)
    if (this.activeClip) {
      this.clipTime += clampedDt;
      this.clipElapsed = (this.clipElapsed || 0) + clampedDt;
      const dur = this.activeClip.duration;
      if (this.clipMaxDuration > 0 && this.clipElapsed >= this.clipMaxDuration) {
        this.activeClip = null;
      } else if (this.clipTime >= dur) {
        if (this.clipLoop) {
          this.clipTime %= dur;
        } else {
          this.activeClip = null;
        }
      }
      if (this.activeClip) {
        const u = (this.clipTime % dur) / dur;
        const sampled = this.activeClip.sample(u);
        this.flapHz = Math.min(4.8, 1.8 / Math.max(0.45, dur * 0.5));
        this.triggerLabel = this.activeClip.trigger;
        this.stateLabel = `${this.activeClip.label} · ${this.activeClip.en}`;
        return sampled;
      }
    }

    // Expressive flight state machine
    let targetAmp = 0.86;
    let targetMid = 0.34;
    let targetHz = 2.2 * p.flapTempo * nightMul;
    let targetPitch = 0.22;
    let targetAlt = 20;
    let targetBobAmp = 3.2;

    if (this.flashEyesTimer > 0) {
      targetHz = 0.8;
      targetAmp = 0.05;
      targetMid = 0.04;
      targetPitch = 0.10;
      targetAlt = 14;
      targetBobAmp = 0.5;
      this.triggerLabel = '惊扰展翼';
      this.stateLabel = '亮出眼斑 · Eyespot Flash';
    } else if (this.shakeOrbitTimer > 0) {
      // Graceful aerial ballet glide-turn
      targetHz = 3.2 * p.flapTempo;
      targetAmp = 0.72;
      targetMid = 0.20;
      targetPitch = 0.12;
      targetAlt = 28;
      targetBobAmp = 3.0;
      this.triggerLabel = '晃动旋舞';
      this.stateLabel = '凌空旋舞 · Ballet Twirl';
    } else if (this.doubleClickTimer > 0) {
      targetHz = 5.4 * p.flapTempo;
      targetAmp = 1.08;
      targetMid = 0.18;
      targetPitch = 0.30;
      targetAlt = 28;
      targetBobAmp = 5.0;
      this.triggerLabel = '双击雀跃';
      this.stateLabel = '双翅雀跃 · Flutter Hop';
    } else if (this.clickPeckTimer > 0) {
      const u = 1 - this.clickPeckTimer / 0.34;
      targetHz = 4.6 * p.flapTempo;
      targetAmp = 1.02;
      targetMid = 0.20;
      targetPitch = -0.14 * Math.sin(u * Math.PI);
      targetAlt = 11 + 11 * Math.abs(u - 0.5) * 2;
      targetBobAmp = 2.0;
      this.triggerLabel = '左键轻点';
      this.stateLabel = '蜻蜓点水 · Tap';
    } else if (this.rightFanTimer > 0) {
      // Crisp wide wing-fan flourish
      targetHz = 1.2;
      targetAmp = 0.18;
      targetMid = 0.06;
      targetPitch = 0.18;
      targetAlt = 22;
      targetBobAmp = 1.0;
      this.triggerLabel = '右键轻拂';
      this.stateLabel = '展翼轻拂 · Wing Fan';
    } else if (this.takeoffTimer > 0) {
      targetHz = (p.startleMode === 'dart' ? 5.6 : 4.8) * p.flapTempo;
      targetAmp = 1.10;
      targetMid = 0.16;
      targetPitch = 0.28;
      targetAlt = 28;
      targetBobAmp = 4.6;
      this.triggerLabel = '惊起振翅';
      this.stateLabel = '振翅起飞 · Takeoff';
    } else if (this.isDragging) {
      targetHz = 3.8 * p.flapTempo;
      targetAmp = 1.12;
      targetMid = 0.22;
      targetPitch = 0.30;
      targetAlt = 24;
      targetBobAmp = 4.4;
      this.triggerLabel = '按住拖拽';
      this.stateLabel = '衔光而行 · Carry';
    } else if (this.scrollTimer > 0) {
      if (this.scrollDir > 0) {
        // Graceful living glide-dive (subtle gentle wing-breathe, clearly distinct from scroll-up flapping!)
        targetHz = 1.15 * p.flapTempo;
        targetAmp = 0.13;
        targetMid = 0.44;
        targetPitch = -0.24;
        targetAlt = 23;
        targetBobAmp = 1.0;
        this.triggerLabel = '滚轮向下滑动';
        this.stateLabel = '展翼滑降 · Glide Down';
      } else {
        // Unmistakable high-frequency energetic climb!
        targetHz = 4.6 * p.flapTempo;
        targetAmp = 1.05;
        targetMid = 0.22;
        targetPitch = 0.36;
        targetAlt = 27;
        targetBobAmp = 4.6;
        this.triggerLabel = '滚轮向上滑动';
        this.stateLabel = '振翅攀升 · Climb Up';
      }
    } else if (this.isMoving && speed > 420) {
      targetHz = 4.8 * p.flapTempo;
      targetAmp = 1.06;
      targetMid = 0.22;
      targetPitch = -0.04;
      targetAlt = 28;
      targetBobAmp = 3.8;
      this.triggerLabel = '快速移动';
      this.stateLabel = '轻盈疾飞 · Swift';
    } else if (this.glideTimer > 0 && this.isMoving) {
      targetHz = 0.65 * p.flapTempo;
      targetAmp = 0.05;
      targetMid = 0.20;
      targetPitch = 0.06;
      targetAlt = 27;
      targetBobAmp = 0.8;
      this.triggerLabel = '顺风滑翔';
      this.stateLabel = '乘风滑翔 · Glide';
    } else if (this.isMoving) {
      const k = Math.min(1, (speed - 22) / 360);
      targetHz = (2.8 + k * 1.6) * p.flapTempo * nightMul;
      targetAmp = 0.94 + k * 0.12;
      targetMid = 0.28 - k * 0.05;
      targetPitch = 0.14 - k * 0.14;
      targetAlt = 23 + k * 4;
      targetBobAmp = 4.2;
      this.triggerLabel = '移动鼠标';
      this.stateLabel = '优雅漫飞 · Cruise';
    } else if (this.hoverContext === 'text') {
      targetHz = 0.5;
      targetAmp = 0.02 + this.typePulse * 0.08;
      targetMid = 1.38 - this.typePulse * 0.34;
      targetPitch = 0.05;
      targetAlt = 5;
      targetBobAmp = 0;
      this.triggerLabel = this.typePulse > 0.05 ? '键盘输入中' : '悬停输入区';
      this.stateLabel = '落丝伴读 · Text';
    } else if (this.hoverContext === 'pointer') {
      targetHz = 1.7 * p.flapTempo;
      targetAmp = 0.26;
      targetMid = 0.66;
      targetPitch = 0.16;
      targetAlt = 15;
      targetBobAmp = 1.2;
      this.triggerLabel = '悬停可点击元素';
      this.stateLabel = '振翅欲落 · Pointer';
    } else if (isResting) {
      const restT = this.stillTime - restDelay;
      let baskOpen = 0;
      if (p.baskFreq > 0 && restT > 4.8) {
        const cycleLen = 8.0 / p.baskFreq;
        const inCycle = (restT - 4.8) % cycleLen;
        if (inCycle < p.baskSpan) {
          baskOpen = Math.sin((inCycle / p.baskSpan) * Math.PI);
        }
      }
      const playFlutter = Math.sin(this.toyInteractPulse * Math.PI);
      const isTouchingBubble = this.artStyle === 'watercolor' && this.bubbleTouchTimer > 0;
      const breathAmp = p.baskFreq === 0 ? 0.04 : 0.38;
      const breath = Math.pow(Math.max(0, Math.sin(restT * 1.25 - 0.8)), 3) * breathAmp;
      if (this.artStyle === 'hologram') {
        targetHz = 1.6 + playFlutter * 2.2;
        targetAmp = 0.28 + playFlutter * 0.45;
        targetMid = 0.50 - playFlutter * 0.36;
        targetPitch = 0.14;
        targetAlt = 14.0 + playFlutter * 4.0;
        targetBobAmp = 1.8;
      } else if (isTouchingBubble) {
        // Energetic graceful flutter while flying over to touch the bubble & returning!
        targetHz = 3.4;
        targetAmp = 0.85;
        targetMid = 0.28;
        targetPitch = 0.14;
        targetAlt = 14.0;
        targetBobAmp = 2.6;
      } else {
        targetHz = 0.35;
        targetAmp = 0.02 + playFlutter * 0.10;
        targetMid = Math.max(0.14, 1.42 - Math.max(breath, Math.max(baskOpen * 1.15, playFlutter * 0.52)));
        targetPitch = 0.08;
        targetAlt = 3.5;
        targetBobAmp = 0;
      }
      this.triggerLabel = baskOpen > 0.25 ? '展翅晒暖' : (p.baskFreq === 0 ? '枯叶拟态中' : '合翅小憩');
      this.stateLabel = baskOpen > 0.25 ? '舒翼晒暖 · Basking' : '合翅小憩 · Rest';
    } else {
      targetHz = 2.2 * p.flapTempo * nightMul;
      targetAmp = 0.84;
      targetMid = 0.34;
      targetPitch = 0.22;
      targetAlt = 20;
      targetBobAmp = 3.0;
      this.triggerLabel = '默认静止';
      this.stateLabel = '原地悬停 · Hover';
    }

    const blendRate = (this.clickPeckTimer > 0 || this.rightFanTimer > 0 || this.flashEyesTimer > 0 || this.takeoffTimer > 0 || this.scrollTimer > 0) ? 10.5 : 5.2;
    const blend = 1 - Math.exp(-blendRate * clampedDt);
    this.flapHz = lerp(this.flapHz, targetHz, blend);
    this.amp = lerp(this.amp, targetAmp, blend);
    this.mid = lerp(this.mid, targetMid, blend);
    this.pitch = lerp(this.pitch, targetPitch, blend);
    this.alt = lerp(this.alt, targetAlt, blend);
    this.bobAmp = lerp(this.bobAmp, targetBobAmp, blend);
    this.phase = (this.phase + clampedDt * this.flapHz * TAU) % (TAU * 100);
    this.antennaSway = Math.sin(this.phase * 0.5) * 0.07 + this.typePulse * 0.16;

    return {
      phase: this.phase,
      amp: this.amp,
      mid: this.mid,
      pitch: this.pitch,
      roll: this.roll,
      alt: this.alt,
      bobAmp: this.bobAmp,
      yawOffset: 0,
      posX: 0,
      posY: 0,
      antennaSway: this.antennaSway,
    };
  }

  renderRestEmblem(ctx, tx, ty, species, isDark, now, alpha) {
    if (alpha < 0.02) return;
    const style = this.artStyle || 'natural';
    const tint = isDark ? (species.swatch || species.accent) : species.accent;
    const ds = Math.max(0.75, Math.min(2.4, this.dotScale || 1.0));
    const breathe = 0.5 + 0.5 * Math.sin(now * 2.2);
    const pulse = Math.sin(this.toyInteractPulse * Math.PI);

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(ds, ds);
    ctx.globalAlpha = alpha;

    if (style === 'hologram') {
      // Rotating floating dual-ring holographic energy orb that brightens on charge pulse!
      const orbR = 11 + pulse * 2.8;
      const g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, orbR);
      g.addColorStop(0, 'rgba(200, 252, 255, 0.96)');
      g.addColorStop(0.38, 'rgba(72, 224, 255, 0.52)');
      g.addColorStop(1, 'rgba(140, 96, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, orbR, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(104, 238, 255, 0.84)';
      ctx.lineWidth = 1.15;
      ctx.save();
      ctx.rotate(now * 1.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, 10 + pulse * 1.6, 3.8, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = 'rgba(196, 132, 255, 0.74)';
      ctx.save();
      ctx.rotate(-now * 1.2 + 1.05);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9.2 + pulse * 1.4, 3.4, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // Sci-fi upward holographic energy projection cone cradling the hovering butterfly above!
      const coneH = 26 * Math.max(0.85, this.scale);
      const coneGrad = ctx.createLinearGradient(0, 0, 0, -coneH);
      coneGrad.addColorStop(0, `rgba(96, 238, 255, ${0.26 + pulse * 0.24})`);
      coneGrad.addColorStop(1, 'rgba(96, 238, 255, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.lineTo(15, -coneH);
      ctx.lineTo(-15, -coneH);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'sticker') {
      // Pure vivid golden 4-point star (NO thick white outline swallowing the star!)
      const hopY = -pulse * 6.5;
      const spin = Math.sin(now * 1.6) * 0.14 + this.toyInteractPulse * Math.PI;
      const s = 7.4 + breathe * 0.9 + pulse * 1.5;
      ctx.save();
      ctx.translate(0, hopY);
      ctx.rotate(spin);
      const sg = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, s);
      sg.addColorStop(0, '#fff4b8');
      sg.addColorStop(0.55, isDark ? '#ffd84d' : '#ffba26');
      sg.addColorStop(1, '#f29e18');
      ctx.fillStyle = sg;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? s : s * 0.38;
        const a = (i / 8) * TAU - Math.PI * 0.5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (style === 'sumie') {
      // Quiet water-surface ink point directly beneath the butterfly's feet (静水墨点 — 涟漪波源)
      const spScale = Math.max(0.85, (this.scale * ((species && species.wingScale) || 1.0)) / Math.max(0.75, ds));
      const rgb = isDark ? '196, 214, 234' : '28, 34, 42';
      const wy = 11 * spScale;
      const wx = 4;
      const bleedR = 6.2 + breathe * 0.9;
      const g = ctx.createRadialGradient(wx, wy, 0.4, wx, wy, bleedR);
      g.addColorStop(0, `rgba(${rgb}, ${isDark ? 0.36 : 0.28})`);
      g.addColorStop(0.55, `rgba(${rgb}, ${isDark ? 0.10 : 0.08})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(wx, wy, bleedR, bleedR * 0.46, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = `rgba(${rgb}, ${isDark ? 0.58 : 0.52})`;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 2.2 + breathe * 0.16, 1.05 + breathe * 0.08, 0, 0, TAU);
      ctx.fill();
    } else if (style === 'watercolor') {
      // Iridescent watercolor bubble sitting peacefully until physically tapped by the butterfly's feet!
      const swayX = -10.0 - pulse * 4.2;
      const swayY = 8.0 + pulse * 3.0;
      const rx = 7.6 + Math.sin(now * 2.8) * 0.32 + pulse * 1.8;
      const ry = 7.6 - Math.sin(now * 2.8) * 0.32 - pulse * 1.1;
      ctx.save();
      ctx.translate(swayX, swayY);

      const bg = ctx.createRadialGradient(-2, -2, 1, 0, 0, 8.8);
      bg.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
      bg.addColorStop(0.58, `${tint}22`);
      bg.addColorStop(0.84, 'rgba(220, 178, 255, 0.38)');
      bg.addColorStop(1, 'rgba(130, 206, 255, 0.04)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
      ctx.fill();

      const rimGrad = ctx.createLinearGradient(-rx, -ry, rx, ry);
      rimGrad.addColorStop(0, isDark ? 'rgba(165, 228, 255, 0.80)' : 'rgba(104, 182, 248, 0.70)');
      rimGrad.addColorStop(0.5, isDark ? 'rgba(224, 188, 255, 0.65)' : 'rgba(196, 152, 242, 0.54)');
      rimGrad.addColorStop(1, isDark ? 'rgba(255, 198, 222, 0.74)' : 'rgba(240, 166, 196, 0.64)');
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.94, ry * 0.94, 0, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.68, -Math.PI * 0.82, -Math.PI * 0.45);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.70, Math.PI * 0.16, Math.PI * 0.34);
      ctx.stroke();
      ctx.restore();
    } else if (style === 'shangmei') {
      // Day / Night Gongbi Perch following system Light/Dark Mode!
      // Dark Mode (Night): Crisp pure-gold crescent moon seat
      // Light Mode (Day): Fine-line Gongbi slender branch & mineral-green leaves (工笔细枝嫩叶)
      const spScale = Math.max(0.85, (this.scale * ((species && species.wingScale) || 1.0)) / Math.max(0.75, ds));
      ctx.save();
      ctx.scale(spScale, spScale);

      if (isDark) {
        ctx.translate(12, -14);
        ctx.rotate(-0.88); // Cradling upward-right bowl matching the butterfly's graceful posture

        const R = 26.0;
        const r = 22.8;
        const d = 8.8;
        const cosA = (R * R + d * d - r * r) / (2 * R * d);
        const angA = Math.acos(Math.max(-1, Math.min(1, cosA)));
        const ix = R * Math.cos(angA);
        const iy = R * Math.sin(angA);
        const angB = Math.atan2(iy, ix - d);

        const moonGrad = ctx.createLinearGradient(-R, -R, R * 0.6, R * 0.6);
        moonGrad.addColorStop(0, 'rgba(255, 244, 192, 0.98)');
        moonGrad.addColorStop(0.55, 'rgba(248, 208, 112, 0.94)');
        moonGrad.addColorStop(1, 'rgba(228, 174, 72, 0.90)');
        ctx.fillStyle = moonGrad;
        ctx.beginPath();
        ctx.arc(0, 0, R, angA, TAU - angA, false);
        ctx.arc(d, 0, r, -angB, angB, true);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 250, 224, 0.72)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      } else {
        // Light Mode: Classical Song-dynasty Gongbi articulated branch (宋画工笔折枝嫩叶)
        // Scaled 1.42x for generous framing, smooth continuous tapered bough (zero segment notches!),
        // and aligned so the butterfly's thorax & feet perch squarely on the main branch bend!
        const sway = Math.sin(now * 1.35) * 0.018;
        ctx.scale(1.42, 1.42);
        ctx.translate(-5, -5.5);
        ctx.rotate(sway);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Helper: SILKY continuous tapered calligraphic branch (filled polygon — zero alpha overlap seams!)
        const drawTwig = (pts, wStart, wEnd) => {
          const steps = 18;
          const sample = (t) => {
            const u = 1 - t;
            return [
              u * u * pts[0][0] + 2 * u * t * pts[1][0] + t * t * pts[2][0],
              u * u * pts[0][1] + 2 * u * t * pts[1][1] + t * t * pts[2][1],
            ];
          };
          const leftSide = [];
          const rightSide = [];
          const centerPts = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const p = sample(t);
            const pPrev = sample(Math.max(0, t - 0.02));
            const pNext = sample(Math.min(1, t + 0.02));
            const dx = pNext[0] - pPrev[0];
            const dy = pNext[1] - pPrev[1];
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const halfW = (wStart + (wEnd - wStart) * t) * 0.5;
            leftSide.push([p[0] + nx * halfW, p[1] + ny * halfW]);
            rightSide.push([p[0] - nx * halfW, p[1] - ny * halfW]);
            centerPts.push(p);
          }

          ctx.fillStyle = 'rgba(68, 48, 34, 0.94)';
          ctx.beginPath();
          ctx.moveTo(leftSide[0][0], leftSide[0][1]);
          for (let i = 1; i <= steps; i++) ctx.lineTo(leftSide[i][0], leftSide[i][1]);
          for (let i = steps; i >= 0; i--) ctx.lineTo(rightSide[i][0], rightSide[i][1]);
          ctx.closePath();
          ctx.fill();

          // Continuous subtle warm ochre bark highlight along upper edge
          if (wStart > 1.2) {
            ctx.strokeStyle = 'rgba(154, 118, 78, 0.52)';
            ctx.lineWidth = Math.max(0.45, wEnd * 0.42);
            ctx.beginPath();
            ctx.moveTo(centerPts[0][0], centerPts[0][1] - 0.25);
            for (let i = 1; i <= steps; i++) ctx.lineTo(centerPts[i][0], centerPts[i][1] - 0.25);
            ctx.stroke();
          }
        };

        // Helper: Gongbi curved pointed leaf (石绿/嫩汁绿 + 铁线描细墨边 + 弯弧主脉)
        const drawGongbiLeaf = (ox, oy, ang, len, wid, curve, colTip, colBase) => {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(ang);
          const lg = ctx.createLinearGradient(0, 0, len, curve * 0.4);
          lg.addColorStop(0, colBase);
          lg.addColorStop(0.65, colTip);
          lg.addColorStop(1, 'rgba(198, 222, 154, 0.94)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(len * 0.44, -wid + curve * 0.5, len, curve);
          ctx.quadraticCurveTo(len * 0.46, wid + curve * 0.5, 0, 0);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(46, 74, 52, 0.86)';
          ctx.lineWidth = 0.56;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(56, 88, 60, 0.52)';
          ctx.lineWidth = 0.42;
          ctx.beginPath();
          ctx.moveTo(1.2, 0);
          ctx.quadraticCurveTo(len * 0.48, curve * 0.45, len * 0.86, curve * 0.86);
          ctx.stroke();
          ctx.restore();
        };

        // Helper: delicate Gongbi blossom bud (工笔点染小花苞)
        const drawBud = (ox, oy, ang, s = 1.0) => {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(ang);
          ctx.scale(s, s);
          ctx.fillStyle = 'rgba(84, 128, 86, 0.94)';
          ctx.beginPath();
          ctx.ellipse(-0.8, 0, 1.4, 1.2, 0, 0, TAU);
          ctx.fill();
          const bg = ctx.createRadialGradient(1.2, -0.4, 0.2, 1.5, 0, 3.2);
          bg.addColorStop(0, 'rgba(255, 244, 240, 0.98)');
          bg.addColorStop(0.58, 'rgba(240, 158, 152, 0.95)');
          bg.addColorStop(1, 'rgba(202, 98, 96, 0.90)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.moveTo(0, -1.2);
          ctx.quadraticCurveTo(2.4, -2.1, 4.2, 0);
          ctx.quadraticCurveTo(2.4, 2.1, 0, 1.2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 72, 70, 0.68)';
          ctx.lineWidth = 0.42;
          ctx.stroke();
          ctx.restore();
        };

        // 1. Articulated main bough with 3 calligraphic bends:
        //    Butterfly's thorax/feet sit right around (-2, 8) on Segment 2!
        drawTwig([[-29, 24], [-19, 15], [-11, 16]], 2.5, 1.85);      // Lower-left gnarled entry
        drawTwig([[-11, 16], [-2, 8.5], [9, 5.5]], 1.85, 1.38);      // Perch arch directly under thorax/feet
        drawTwig([[9, 5.5], [18, 2.5], [27, -8.5]], 1.38, 0.78);     // Graceful upper-right lift (clear of tail!)

        // Subtle dark bark knuckles at the 2 branch joints
        ctx.fillStyle = 'rgba(58, 40, 28, 0.92)';
        ctx.beginPath();
        ctx.ellipse(-11, 16, 1.25, 0.92, 0.25, 0, TAU);
        ctx.ellipse(9, 5.5, 1.05, 0.78, -0.25, 0, TAU);
        ctx.fill();

        // 2. Lower-left secondary fork
        drawTwig([[-13, 15.8], [-5, 21], [5, 23.5]], 1.3, 0.68);

        // 3. Upper-right delicate side shoot arching clearly past the butterfly
        drawTwig([[16, 1.2], [23, 3.8], [30, 1.5]], 0.95, 0.56);

        // 4. Layered Gongbi leaves framing the butterfly cleanly
        drawGongbiLeaf(-18, 16.8, 2.38, 11.5, 3.1, -1.6, 'rgba(128, 174, 122, 0.94)', 'rgba(68, 116, 84, 0.94)');
        drawGongbiLeaf(-4, 21.5, 0.52, 12.2, 3.3, 1.8, 'rgba(154, 196, 132, 0.95)', 'rgba(84, 136, 94, 0.95)');
        drawGongbiLeaf(4.2, 23.2, -0.20, 9.4, 2.5, -1.2, 'rgba(170, 208, 140, 0.93)', 'rgba(98, 148, 102, 0.93)');

        drawGongbiLeaf(21, 2.8, 0.74, 10.6, 2.8, 1.6, 'rgba(146, 188, 128, 0.94)', 'rgba(78, 128, 92, 0.94)');
        drawGongbiLeaf(19, -1.6, -0.92, 9.6, 2.5, -1.5, 'rgba(166, 206, 138, 0.92)', 'rgba(94, 144, 100, 0.92)');

        // Tender pink buds at both upper-right tips
        drawBud(27.2, -8.8, -0.82, 0.96);
        drawBud(30.2, 1.4, -0.20, 0.78);
      }
      ctx.restore();
    } else if (style === 'oil') {
      // Version 2: Minimalist Painterly Wooden Oil Palette with true even-odd transparent thumb-hole
      // & 5 buttery impasto paint blobs (including the active butterfly's own pigment!)
      const spScale = Math.max(0.85, (this.scale * ((species && species.wingScale) || 1.0)) / Math.max(0.75, ds));
      ctx.save();
      ctx.scale(spScale * 1.14, spScale * 1.14);
      const bob = Math.sin(now * 1.45) * 0.65;
      ctx.translate(-3, 9 + bob);

      const clampC = (v) => Math.max(0, Math.min(255, Math.round(v)));
      const shiftC = (rgb, d) => [clampC(rgb[0] + d), clampC(rgb[1] + d), clampC(rgb[2] + d)];
      const rgbA = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
      const hexToRGB = (hex) => {
        const c = String(hex || '#6eb89e').replace(/[^0-9a-f]/gi, '');
        if (c.length !== 6) return [126, 184, 158];
        const n = parseInt(c, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      };

      // Full 5-pigment oil palette curated for each butterfly species (and auto-extracted for custom species!)
      const SPECIES_PALETTES = {
        helena:       ['#10266e', '#1e78f0', '#58c4ff', '#f7f4e8', '#1c3b8c'], // 光明女神闪蝶
        glasswing:    ['#3c2216', '#c85a1c', '#d8eef4', '#f8f6f0', '#7e482e'], // 宽纹黑脉绡蝶
        pireta:       ['#f44278', '#f886aa', '#fbd0de', '#f8f4f6', '#723a52'], // 玫瑰粉透翅蝶
        kallima:      ['#1a4db8', '#f08a1e', '#9c6634', '#58391c', '#d8b482'], // 枯叶蝶
        kallima_leaf: ['#4a2d14', '#7a4f26', '#ad7942', '#cfa468', '#e6cca0'], // 秋叶枯叶蝶
        peacock:      ['#8c1a16', '#d83a22', '#4a8cf0', '#f4dc8a', '#36241c'], // 孔雀蛱蝶
        luna:         ['#6ab898', '#9ee0be', '#f6f2df', '#9c7c92', '#b08e7a'], // 长尾水青蛾
        hecuba:       ['#2c1b12', '#c8681c', '#e8a232', '#f6d884', '#58321c'], // 赫库巴大闪蝶
        alexandrae:   ['#1e2628', '#22a696', '#38d2b6', '#f2cf36', '#f4f0e4'], // 亚历山大鸟翼蝶
        euploea:      ['#241646', '#4a2e9c', '#7462d4', '#cfe4f8', '#f2f6fc'], // 幻紫斑蝶
        monarch:      ['#1e1a18', '#e85e12', '#f59c22', '#f8cf54', '#f6f4ee'], // 帝王蝶
      };
      const getSpeciesFiveColors = (sp) => {
        if (sp && sp.id && SPECIES_PALETTES[sp.id]) {
          return SPECIES_PALETTES[sp.id].map(hexToRGB);
        }
        // Fallback for user-imported custom species JSON: extract 5 distinct hues from dorsal/ventral/accent
        const picks = [];
        const addHex = (h) => {
          if (typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h)) picks.push(hexToRGB(h));
        };
        if (sp) {
          addHex(sp.accent);
          addHex(sp.swatch);
          if (sp.dorsal) {
            if (Array.isArray(sp.dorsal.fore)) sp.dorsal.fore.forEach(addHex);
            if (Array.isArray(sp.dorsal.hind)) sp.dorsal.hind.forEach(addHex);
            addHex(sp.dorsal.border);
          }
          if (sp.ventral && Array.isArray(sp.ventral.fore)) sp.ventral.fore.forEach(addHex);
        }
        const defaults = [[218, 122, 134], [242, 198, 88], [126, 184, 158], [104, 144, 196], [252, 246, 232]];
        while (picks.length < 5) picks.push(defaults[picks.length]);
        return picks.slice(0, 5);
      };
      const fiveCols = getSpeciesFiveColors(species);

      ctx.lineCap = 'round';
      const impastoStroke = (x0, y0, x1, y1, lw, rgb, hasHi = false, a = 0.94) => {
        ctx.strokeStyle = rgbA(shiftC(rgb, -36), a * 0.55);
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x0 + 0.65, y0 + 0.75);
        ctx.lineTo(x1 + 0.65, y1 + 0.75);
        ctx.stroke();

        ctx.strokeStyle = rgbA(rgb, a);
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        if (hasHi) {
          ctx.strokeStyle = 'rgba(255, 250, 232, 0.44)';
          ctx.lineWidth = Math.max(0.65, lw * 0.28);
          ctx.beginPath();
          ctx.moveTo(x0 - 0.4, y0 - 0.4);
          ctx.lineTo(x1 - 0.4, y1 - 0.4);
          ctx.stroke();
        }
      };

      // Soft ground contact shadow under palette
      ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.32)' : 'rgba(92, 74, 58, 0.14)';
      ctx.beginPath();
      ctx.ellipse(0, 4.5, 23.5, 11.2, -0.10, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.rotate(-0.10);

      // Outer kidney-shaped wooden palette silhouette
      const outerPath = new Path2D();
      outerPath.moveTo(-22, -1);
      outerPath.bezierCurveTo(-22, -11.5, -6, -14.5, 11, -11.0);
      outerPath.bezierCurveTo(23, -8.5, 25.5, -1.5, 21.0, 4.5);
      outerPath.bezierCurveTo(17.5, 9.2, 10.5, 6.2, 7.2, 8.8);
      outerPath.bezierCurveTo(3.5, 11.8, -8.5, 12.6, -16.5, 8.6);
      outerPath.bezierCurveTo(-21.2, 6.2, -22, 3.2, -22, -1);
      outerPath.closePath();

      // Combined even-odd path with TRUE transparent thumb-hole cutout!
      const palWithHole = new Path2D();
      palWithHole.addPath(outerPath);
      palWithHole.moveTo(12.2 + 3.6 * Math.cos(0.18), 1.6 + 3.6 * Math.sin(0.18));
      palWithHole.ellipse(12.2, 1.6, 3.6, 2.3, 0.18, 0, TAU);

      // 3D wooden thickness bevel underneath (also punched with thumb-hole!)
      ctx.save();
      ctx.translate(0, 1.9);
      ctx.fillStyle = isDark ? '#785a42' : '#967254';
      ctx.fill(palWithHole, 'evenodd');
      ctx.restore();

      // Warm linen-walnut wood face
      const woodBase = isDark ? [196, 164, 130] : [224, 194, 158];
      ctx.fillStyle = rgbA(woodBase, 0.98);
      ctx.fill(palWithHole, 'evenodd');

      // Subtle painterly woodgrain brushstrokes clipped inside the palette (avoiding the thumb-hole!)
      ctx.save();
      ctx.clip(palWithHole, 'evenodd');
      impastoStroke(-20, -6, 16, -8, 4.8, shiftC(woodBase, 14), true, 0.72);
      impastoStroke(-18,  0, 19, -2, 5.2, shiftC(woodBase, -10), false, 0.65);
      impastoStroke(-16,  6, 12,  5, 4.6, shiftC(woodBase, -20), false, 0.68);
      impastoStroke(-10, -2,  6, -3, 3.5, shiftC(woodBase, 20), false, 0.55);
      ctx.restore();

      // Warm umber oil-paint rim on outer edge & thumb-hole edge
      ctx.strokeStyle = isDark ? 'rgba(138, 106, 82, 0.85)' : 'rgba(148, 114, 88, 0.82)';
      ctx.lineWidth = 1.35;
      ctx.stroke(outerPath);

      ctx.strokeStyle = isDark ? 'rgba(116, 88, 66, 0.85)' : 'rgba(146, 112, 84, 0.78)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.ellipse(12.2, 1.6, 3.6, 2.3, 0.18, 0, TAU);
      ctx.stroke();

      // 5 buttery impasto oil-paint blobs along the upper-left rim (including the active butterfly's own color!)
      const paintBlob = (x, y, rx, ry, rot, rgb) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(84, 62, 44, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0.7, 0.9, rx * 1.04, ry * 1.02, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgbA(rgb, 0.98);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 252, 240, 0.56)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.24, -ry * 0.24, rx * 0.42, ry * 0.34, -0.3, 0, TAU);
        ctx.fill();
        ctx.restore();
      };

      paintBlob(-14.2,  3.2, 3.4, 2.3,  0.2, fiveCols[0]);
      paintBlob(-15.4, -3.2, 3.6, 2.4, -0.2, fiveCols[1]);
      paintBlob( -9.2, -7.8, 3.8, 2.4, -0.1, fiveCols[2]);
      paintBlob( -1.2, -8.8, 3.4, 2.3,  0.1, fiveCols[3]);
      paintBlob(  6.8, -7.6, 3.2, 2.1,  0.2, fiveCols[4]);

      ctx.restore();
      ctx.restore();
    } else {
      // Natural: a gently dancing warm forest firefly that the butterfly watches curiously!
      const fx = Math.sin(now * 1.5) * 5.2;
      const fy = Math.cos(now * 2.1) * 3.6 - 2.0;
      const glowR = 7.5 + breathe * 2.4;
      const g = ctx.createRadialGradient(fx, fy, 0.4, fx, fy, glowR);
      g.addColorStop(0, 'rgba(255, 250, 214, 0.96)');
      g.addColorStop(0.35, isDark ? 'rgba(255, 224, 128, 0.62)' : `${tint}68`);
      g.addColorStop(1, 'rgba(255, 224, 128, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, glowR, 0, TAU);
      ctx.fill();
    }

    ctx.restore();

    // True flattened water-perspective concentric ink-wash ripple wave-train (水面斜透视三叠水墨涟漪!)
    if (this.sumieRipples.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      const rgb = isDark ? '198, 216, 236' : '26, 32, 40';
      for (const r of this.sumieRipples) {
        if (r.life < 0) continue; // Staggered wave-train delay
        const u = r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - u, 2.1);
        const rx = 4.5 + ease * r.maxRad;
        const ry = rx * 0.44; // True flat horizontal water perspective!
        const waveFade = (1 - (r.ringIdx || 0) * 0.18);
        const fade = Math.sin(Math.min(1, u * 1.25) * Math.PI) * Math.pow(1 - u, 0.9) * waveFade;
        if (fade <= 0.006) continue;

        // Soft xuan-paper water sheen under the fine ink ripple
        ctx.strokeStyle = `rgba(${rgb}, ${(0.12 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.1, 2.4 * (1 - u * 0.5));
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rx, ry, 0, 0, TAU);
        ctx.stroke();

        // Crisp calligraphic ripple segments: heavier on the near/far crest, breathing dry-brush gap on flanks
        const seed = (r.seed || 0) * 0.18;
        const segs = [
          { a0: 0.14 + seed, a1: 2.86 + seed, w: 1.25, a: 0.56 }, // Near-side water wave crest
          { a0: 3.38 + seed, a1: 5.96 + seed, w: 0.85, a: 0.36 }, // Far-side gentler echo
        ];
        for (const seg of segs) {
          ctx.strokeStyle = `rgba(${rgb}, ${(seg.a * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.45, seg.w * (1 - u * 0.55));
          ctx.beginPath();
          ctx.ellipse(r.x, r.y, rx, ry, 0, seg.a0, seg.a1);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Floating translucent mini watercolor bubbles!
    if (this.toyBubbles.length > 0) {
      ctx.save();
      for (const b of this.toyBubbles) {
        const u = b.life / b.maxLife;
        const ba = Math.sin(u * Math.PI) * 0.65;
        ctx.globalAlpha = ba;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, Math.max(0.6, b.r * 0.28), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderStarlightAnchor(ctx, species, isDark) {
    const tx = this.targetX;
    const ty = this.targetY;
    const now = performance.now() * 0.001;
    const breathe = 0.5 + 0.5 * Math.sin(now * 2.6);
    const tint = isDark ? (species.swatch || species.accent) : species.accent;

    // 0. Whisper-thin gossamer light-thread linking butterfly & dot during drag
    if (this.isDragging) {
      const dist = Math.hypot(this.x - tx, this.y - ty);
      if (dist > 4 && dist < 120) {
        ctx.save();
        const grad = ctx.createLinearGradient(tx, ty, this.x, this.y);
        grad.addColorStop(0, `${tint}99`);
        grad.addColorStop(1, `${tint}00`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 1. Art-style cohesive click ripples!
    for (const r of this.ripples) {
      if (r.life < 0) continue;
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      const alpha = (1 - t) * (1 - t) * 0.54;
      const rad = 3 + ease * (r.maxRad || 20);
      const st = r.style || this.artStyle || 'natural';

      ctx.save();
      ctx.globalAlpha = alpha;
      const a0 = r.arcOnly ? -0.9 : 0;
      const a1 = r.arcOnly ? 1.15 : TAU;

      if (st === 'sumie') {
        ctx.strokeStyle = isDark ? '#d8e4f2' : '#252a32';
        ctx.lineWidth = Math.max(0.8, 3.2 * (1 - ease));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, a0, a1);
        ctx.stroke();
      } else if (st === 'shangmei') {
        ctx.strokeStyle = isDark ? '#f5d888' : '#c8942c';
        ctx.lineWidth = Math.max(0.6, 1.5 * (1 - ease));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, a0, a1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r.x, r.y, Math.max(2, rad * 0.72), a0, a1);
        ctx.stroke();
      } else if (st === 'hologram') {
        ctx.strokeStyle = '#5cf0ff';
        ctx.lineWidth = Math.max(0.7, 1.8 * (1 - ease));
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, a0, a1);
        ctx.stroke();
      } else if (st === 'sticker') {
        ctx.strokeStyle = '#ffbe3d';
        ctx.lineWidth = Math.max(0.8, 2.2 * (1 - ease));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, a0, a1);
        ctx.stroke();
      } else {
        ctx.strokeStyle = tint;
        ctx.lineWidth = Math.max(0.6, 2.0 * (1 - ease));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, a0, a1);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!this.showHotspot || this.reticleOpacity < 0.015) return;

    // Active reticle fades out cleanly to 0 when resting (matching desktop native idle hide!)
    const activeAlpha = this.reticleOpacity * Math.max(0, 1 - this.restBlend * 1.15);
    if (activeAlpha < 0.015) return;

    ctx.save();
    ctx.globalAlpha = activeAlpha;

    const ds = Math.max(0.6, Math.min(5.0, this.dotScale || 1.0));
    const is = Math.max(0.6, Math.min(2.5, this.ibeamScale || 1.0));
    const us = Math.max(0.85, Math.min(1.6, Math.sqrt(ds)));
    const hctx = this.loadingTimer > 0 ? 'wait' : (this.isDragging && this.hoverContext === 'grab' ? 'grabbing' : this.hoverContext);

    if (hctx === 'text') {
      const h = 10.5 * is;
      const grad = ctx.createLinearGradient(tx, ty - h, tx, ty + h);
      grad.addColorStop(0, `${tint}00`);
      grad.addColorStop(0.18, `${tint}dd`);
      grad.addColorStop(0.5, tint);
      grad.addColorStop(0.82, `${tint}dd`);
      grad.addColorStop(1, `${tint}00`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.85 * Math.sqrt(is);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty - h);
      ctx.lineTo(tx, ty + h);
      ctx.stroke();
    } else if (hctx === 'wait') {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(now * 4.2);
      ctx.strokeStyle = tint;
      ctx.lineWidth = 2.0 * us;
      ctx.lineCap = 'round';
      ctx.shadowColor = tint;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 8.2 * us, 0, Math.PI * 1.35);
      ctx.stroke();
      ctx.restore();
    } else if (hctx === 'resize-ew' || hctx === 'resize-ns' || hctx === 'resize-nwse' || hctx === 'resize-nesw') {
      const angMap = { 'resize-ew': 0, 'resize-ns': Math.PI * 0.5, 'resize-nwse': Math.PI * 0.25, 'resize-nesw': -Math.PI * 0.25 };
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(angMap[hctx]);
      const L = 10.0 * us;
      const ah = 3.8 * us;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.85 * us;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = tint;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.moveTo(-L, 0); ctx.lineTo(L, 0);
      ctx.moveTo(-L + ah, -ah); ctx.lineTo(-L, 0); ctx.lineTo(-L + ah, ah);
      ctx.moveTo(L - ah, -ah); ctx.lineTo(L, 0); ctx.lineTo(L - ah, ah);
      ctx.stroke();
      ctx.restore();
    } else if (hctx === 'zoom-in' || hctx === 'zoom-out') {
      ctx.save();
      ctx.translate(tx, ty);
      const r = 7.4 * us;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.75 * us;
      ctx.lineCap = 'round';
      ctx.shadowColor = tint;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      const m = 3.3 * us;
      ctx.beginPath();
      ctx.moveTo(-m, 0); ctx.lineTo(m, 0);
      if (hctx === 'zoom-in') {
        ctx.moveTo(0, -m); ctx.lineTo(0, m);
      }
      ctx.stroke();
      ctx.restore();
    } else if (hctx === 'grab' || hctx === 'grabbing') {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(us, us);
      ctx.shadowColor = tint;
      ctx.shadowBlur = 6;
      ctx.fillStyle = isDark ? '#f7f5f0' : '#fffdf9';
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.45;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (hctx === 'grabbing') {
        // Warm closed rounded hand
        ctx.beginPath();
        ctx.roundRect(-6.2, -4.4, 12.4, 9.8, 4.4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-2.2, -4.2); ctx.lineTo(-2.2, -0.5);
        ctx.moveTo(0.8, -4.2);  ctx.lineTo(0.8, -0.5);
        ctx.moveTo(3.5, -3.8);  ctx.lineTo(3.5, -0.8);
        ctx.stroke();
      } else {
        // Warm open rounded hand
        ctx.beginPath();
        ctx.roundRect(-6.2, -1.8, 12.4, 8.6, 4.0);
        ctx.fill();
        ctx.stroke();
        for (const [fx, fy, fh] of [[-4.4, -7.0, 5.8], [-1.5, -8.2, 6.8], [1.4, -7.8, 6.4], [4.1, -6.2, 5.2]]) {
          ctx.beginPath();
          ctx.roundRect(fx - 1.15, fy, 2.3, fh, 1.15);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (hctx === 'pointer') {
      const ringR = 7.4 * ds;
      ctx.save();
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.5 * Math.sqrt(ds);
      ctx.shadowColor = tint;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(tx, ty, ringR, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(tx, ty, 2.3 * Math.sqrt(ds), 0, TAU);
      ctx.fill();
      ctx.restore();
    } else {
      const outerR = (11.5 + breathe * 1.1) * this.reticleScale * ds;
      const mist = ctx.createRadialGradient(tx, ty, 0, tx, ty, outerR);
      mist.addColorStop(0, `${tint}f5`);
      mist.addColorStop(0.28, `${tint}e6`);
      mist.addColorStop(0.46, `${tint}88`);
      mist.addColorStop(0.74, `${tint}28`);
      mist.addColorStop(1, `${tint}00`);

      ctx.fillStyle = mist;
      ctx.beginPath();
      ctx.arc(tx, ty, outerR, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  render(ctx, pose, species, isDark) {
    this.isDarkContext = Boolean(isDark);

    // 1. Style-matched particles (scales / ink drops / stars / cyber pixels / gold dust)
    if (this.particles.length > 0) {
      ctx.save();
      for (const p of this.particles) {
        const progress = p.life / p.maxLife;
        const alpha =
          Math.sin((1 - progress) * Math.PI * 0.5) *
          (0.58 + 0.42 * Math.sin(p.life * 14 + p.twinkle));
        ctx.globalAlpha = Math.max(0, alpha * 0.88);
        ctx.fillStyle = p.color;
        const sz = p.size * (1 - progress * 0.42);

        if (p.kind === 'star') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const r = i % 2 === 0 ? sz : sz * 0.38;
            const a = (i / 8) * TAU;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'pixel') {
          ctx.fillRect(p.x - sz * 0.7, p.y - sz * 0.7, sz * 1.4, sz * 1.4);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, sz, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 1.5. Art-style resting perch emblem rendered UNDERNEATH the butterfly's feet!
    if (this.restBlend > 0.02) {
      const now = performance.now() * 0.001;
      this.renderRestEmblem(ctx, this.targetX, this.targetY, species, isDark, now, this.restBlend);
    }

    // 2. Companion butterfly
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, Math.min(1.0, this.renderAlpha));
    renderButterfly(ctx, {
      x: this.x,
      y: this.y,
      scale: this.scale,
      yaw: this.yaw,
      pose,
      species,
      physics: this.physics,
      tiltDeg: 28,
      showRig: this.showRig,
      showHotspot: false,
      isDark,
      artStyle: this.artStyle,
    });
    ctx.restore();

    // 3. Art-style resting emblem + click ripples + anchor
    this.renderStarlightAnchor(ctx, species, isDark);
  }
}
