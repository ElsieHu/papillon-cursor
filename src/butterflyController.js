import { getClipById, renderButterfly, DEFAULT_PHYSICS } from './wingPhysics.js';

const TAU = Math.PI * 2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function normalizeAngle(a) {
  let r = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return r;
}

function lerpAngle(a, b, t) {
  const diff = normalizeAngle(b - a);
  return normalizeAngle(a + diff * t);
}

/**
 * Live interactive butterfly cursor controller (v3 — Option A: Starlight Anchor + Companion Butterfly).
 *
 * Anti-jitter guarantees:
 * 1. Safe modular angle normalization (fixes JS negative `%` wrap glitches).
 * 2. Every pose parameter (including bobAmp, yawOffset, posX, posY) is smoothly lerped.
 * 3. Velocity hysteresis (enter flight > 65 px/s, exit to idle < 22 px/s) prevents threshold chatter.
 * 4. Zero-latency precision starlight reticle drawn directly at raw (targetX, targetY);
 *    butterfly gracefully accompanies it at a non-occluding bottom-right offset.
 */
export class ButterflyController {
  constructor() {
    // Raw OS cursor coordinates (ZERO lag — used for the precision starlight anchor)
    this.targetX = window.innerWidth * 0.56;
    this.targetY = window.innerHeight * 0.36;

    // Companion butterfly world position
    this.x = this.targetX + 26;
    this.y = this.targetY + 22;
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.smoothYawRate = 0;
    this.isMoving = false; // Hysteresis latch

    // Heading: 0 = facing UP (-y); default -0.58 rad (~33° up-left, looking toward the starlight!)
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

    this.stillTime = 0;
    this.isDragging = false;
    this.hoverContext = 'default'; // 'default' | 'pointer' | 'text' | 'perch'
    this.glideTimer = 0;
    this.recentSpeed = 0;
    this.artStyle = 'natural';
    this.ibeamScale = 1.0;

    // Scroll & typing reactive timers
    this.scrollDir = 0;
    this.scrollTimer = 0;
    this.typePulse = 0;

    // Precision reticle smooth animations (smart auto-appear)
    this.reticleScale = 1.0;
    this.reticleOpacity = 0.0;
    this.ibeamScale = 1.0;
    this.clickAnchorTimer = 0;
    this.ripples = [];

    // Shake detector
    this.lastMoveDirX = 0;
    this.shakeScore = 0;

    // One-shot or demo clip
    this.activeClip = null;
    this.clipTime = 0;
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
    this.showHotspot = true; // Smart mist anchor
    this.alwaysShowAnchor = false; // True in desktop mode when OS cursor is hidden
    this.showRig = false;
    this.scale = 1.04;
    this.followSpeed = 1.0; // 0.4 (dreamy) .. 1.0 (balanced) .. 3.0 (instant)
    this.dotScale = 1.0;    // 0.7 (delicate) .. 1.0 (default) .. 2.2 (large accessible)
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
      this.stillTime = 0;

      if (this.activeClip && this.clipLoop) {
        const movedFromAnchor = Math.hypot(x - this.clipAnchorX, y - this.clipAnchorY);
        if (movedFromAnchor > this.clipLockDist) {
          this.activeClip = null;
        }
      }

      if (Math.abs(dx) > 20 && !isDrag) {
        const dir = Math.sign(dx);
        if (this.lastMoveDirX !== 0 && dir !== this.lastMoveDirX) {
          this.shakeScore = Math.min(10, this.shakeScore + 1.8);
          if (this.shakeScore > 7.5 && (!this.activeClip || this.activeClip.id !== 'startled')) {
            this.triggerClip('startled', false);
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
    if (Math.abs(deltaY) < 1) return;
    this.scrollDir = deltaY > 0 ? 1 : -1;
    this.scrollTimer = 0.45;
    this.stillTime = 0;
    if (this.activeClip && this.clipLoop) {
      this.activeClip = null;
    }
  }

  notifyKeystroke(species) {
    this.typePulse = 1.0;
    this.stillTime = 0;
    if (this.pollenEnabled && Math.random() < 0.35) {
      this.spawnPollen(this.x, this.y, species, 1, 0.35);
    }
  }

  triggerClick(species) {
    this.stillTime = 0;
    this.clickAnchorTimer = 0.5;
    // Crisp ripple right at the exact clicked pixel!
    this.ripples.push({
      x: this.targetX,
      y: this.targetY,
      life: 0,
      maxLife: 0.45,
    });
    this.triggerClip('click', false);
    if (this.pollenEnabled) {
      this.spawnPollen(this.targetX, this.targetY, species, 9, 1.05);
    }
  }

  triggerTwirl(species) {
    this.stillTime = 0;
    this.triggerClip('twirl', false);
    if (this.pollenEnabled) {
      this.spawnPollen(this.x, this.y, species, 12, 1.0);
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

  spawnPollen(x, y, species, count = 3, boost = 1.0) {
    const colors = species.pollen || ['#ffffff'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const spd = (12 + Math.random() * 34) * boost;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 4,
        size: 1.0 + Math.random() * 1.9,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.6,
        color: colors[Math.floor(Math.random() * colors.length)],
        twinkle: Math.random() * TAU,
      });
    }
  }

  update(dt, species) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.shakeScore = Math.max(0, this.shakeScore - clampedDt * 5.0);
    this.scrollTimer = Math.max(0, this.scrollTimer - clampedDt);
    this.typePulse = Math.max(0, this.typePulse - clampedDt * 4.5);

    // Companion butterfly sits gracefully to the bottom-right of the precision starlight
    // so it NEVER blocks small checkboxes, buttons, or text!
    const restOffset = this.hoverContext === 'text' ? { dx: 24, dy: 16 } : { dx: 26, dy: 22 };
    const desiredX = this.targetX + restOffset.dx;
    const desiredY = this.targetY + restOffset.dy;

    const baseFollow = this.isDragging ? 11.5 : 9.5;
    const followRate = this.followSpeed >= 2.85 ? 60 : baseFollow * Math.max(0.35, this.followSpeed);
    const prevX = this.x;
    const prevY = this.y;
    this.x = lerp(this.x, desiredX, 1 - Math.exp(-followRate * clampedDt));
    this.y = lerp(this.y, desiredY, 1 - Math.exp(-followRate * clampedDt));

    const instVx = (this.x - prevX) / clampedDt;
    const instVy = (this.y - prevY) / clampedDt;

    // Strong velocity smoothing eliminates micro-step jitter
    const velSmooth = 1 - Math.exp(-9 * clampedDt);
    this.smoothVx = lerp(this.smoothVx, instVx, velSmooth);
    this.smoothVy = lerp(this.smoothVy, instVy, velSmooth);
    const speed = Math.hypot(this.smoothVx, this.smoothVy);
    this.recentSpeed = lerp(this.recentSpeed, speed, 1 - Math.exp(-5 * clampedDt));

    // Hysteresis latch: prevents rapid toggling between moving & idle!
    if (!this.isMoving && speed > 65) {
      this.isMoving = true;
    } else if (this.isMoving && speed < 24) {
      this.isMoving = false;
    }

    // Serene glide after a brisk sweep
    if (this.recentSpeed > 280 && speed < 140 && this.glideTimer <= 0 && !this.activeClip) {
      this.glideTimer = 0.6;
    }
    if (this.glideTimer > 0) {
      this.glideTimer = Math.max(0, this.glideTimer - clampedDt);
    }

    // Smooth heading & banking (no abrupt flips!)
    if (this.isMoving) {
      const targetYaw = Math.atan2(this.smoothVx, -this.smoothVy);
      const prevYaw = this.yaw;
      const turnStrength = Math.min(1, (speed - 24) / 160) * 7.5;
      this.yaw = lerpAngle(this.yaw, targetYaw, 1 - Math.exp(-turnStrength * clampedDt));
      const yawDelta = normalizeAngle(this.yaw - prevYaw);
      this.smoothYawRate = lerp(this.smoothYawRate, yawDelta / clampedDt, 1 - Math.exp(-6 * clampedDt));
      const targetRoll = Math.max(-0.42, Math.min(0.42, this.smoothYawRate * 0.075));
      this.roll = lerp(this.roll, targetRoll, 1 - Math.exp(-6.5 * clampedDt));
      this.stillTime = 0;
    } else {
      this.stillTime += clampedDt;
      this.smoothYawRate = lerp(this.smoothYawRate, 0, 1 - Math.exp(-7 * clampedDt));
      // When stationary, gently orient toward the starlight anchor (up-left, ~ -0.58 rad)
      const idleYaw = this.hoverContext === 'text' ? -0.25 : -0.58;
      this.yaw = lerpAngle(this.yaw, idleYaw, 1 - Math.exp(-3.8 * clampedDt));
      const idleRoll = this.hoverContext === 'text' ? 0.28 : this.stillTime > 2.8 ? 0.16 : 0;
      this.roll = lerp(this.roll, idleRoll, 1 - Math.exp(-4.0 * clampedDt));
    }

    // Subtle pollen shimmer during flight
    if (this.pollenEnabled && (speed > 170 || this.scrollTimer > 0.1) && Math.random() < clampedDt * 16) {
      this.spawnPollen(this.x, this.y, species, 1, 0.45);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += clampedDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vx *= Math.exp(-2.5 * clampedDt);
      p.vy = p.vy * Math.exp(-2.5 * clampedDt) + 10 * clampedDt;
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
    }

    // Update click ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life += clampedDt;
      if (r.life >= r.maxLife) {
        this.ripples.splice(i, 1);
      }
    }

    // Smart reticle auto-appear:
    // - In web mode: fades in over clickable/text elements or on click
    // - In desktop hidden-cursor mode: softly visible while active, dims gently while resting
    this.clickAnchorTimer = Math.max(0, this.clickAnchorTimer - clampedDt);
    let targetOpacity = 0.0;
    if (this.alwaysShowAnchor) {
      targetOpacity = this.stillTime > 3.2 ? 0.28 : 0.88;
    } else {
      const wantsAnchor =
        this.hoverContext === 'pointer' ||
        this.hoverContext === 'text' ||
        this.clickAnchorTimer > 0;
      targetOpacity = wantsAnchor ? 1.0 : 0.0;
    }
    const fadeRate = targetOpacity > this.reticleOpacity ? 12 : 5.5;
    this.reticleOpacity = lerp(this.reticleOpacity, targetOpacity, 1 - Math.exp(-fadeRate * clampedDt));

    const targetReticle = this.hoverContext === 'pointer' ? 1.15 : 1.0;
    this.reticleScale = lerp(this.reticleScale, targetReticle, 1 - Math.exp(-10 * clampedDt));

    // Active one-shot or demo clip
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

    // Autonomous serene flight state machine (all targets smoothly blended!)
    const restDelay = this.hoverContext === 'perch' ? 1.0 : 3.0;
    let targetAmp = 0.86;
    let targetMid = 0.34;
    let targetHz = 2.2;
    let targetPitch = 0.22;
    let targetAlt = 20;
    let targetBobAmp = 3.2;

    if (this.isDragging) {
      targetHz = 3.4;
      targetAmp = 1.1;
      targetMid = 0.24;
      targetPitch = 0.26;
      targetAlt = 25;
      targetBobAmp = 4.6;
      this.triggerLabel = '按住拖拽';
      this.stateLabel = '从容牵引 · Drag';
    } else if (this.scrollTimer > 0) {
      if (this.scrollDir > 0) {
        targetHz = 1.4;
        targetAmp = 0.22;
        targetMid = 0.58;
        targetPitch = -0.24;
        targetAlt = 23;
        targetBobAmp = 1.2;
        this.triggerLabel = '滚轮向下滑动';
        this.stateLabel = '乘风滑降 · Scroll Down';
      } else {
        targetHz = 3.4;
        targetAmp = 0.96;
        targetMid = 0.26;
        targetPitch = 0.32;
        targetAlt = 26;
        targetBobAmp = 4.2;
        this.triggerLabel = '滚轮向上滑动';
        this.stateLabel = '轻盈攀升 · Scroll Up';
      }
    } else if (this.isMoving && speed > 420) {
      targetHz = 4.8;
      targetAmp = 1.06;
      targetMid = 0.22;
      targetPitch = -0.04;
      targetAlt = 28;
      targetBobAmp = 3.8;
      this.triggerLabel = '快速移动';
      this.stateLabel = '轻盈疾飞 · Swift';
    } else if (this.glideTimer > 0 && this.isMoving) {
      targetHz = 0.9;
      targetAmp = 0.1;
      targetMid = 0.28;
      targetPitch = 0.06;
      targetAlt = 27;
      targetBobAmp = 1.2;
      this.triggerLabel = '减速漂移';
      this.stateLabel = '顺风滑翔 · Glide';
    } else if (this.isMoving) {
      const k = Math.min(1, (speed - 24) / 360);
      targetHz = 2.8 + k * 1.6;
      targetAmp = 0.94 + k * 0.12;
      targetMid = 0.28 - k * 0.05;
      targetPitch = 0.14 - k * 0.14;
      targetAlt = 23 + k * 4;
      targetBobAmp = 4.2;
      this.triggerLabel = '移动鼠标';
      this.stateLabel = '优雅漫飞 · Cruise';
    } else if (this.hoverContext === 'text') {
      targetHz = 0.5;
      targetAmp = 0.02;
      targetMid = 1.38 - this.typePulse * 0.26;
      targetPitch = 0.05;
      targetAlt = 6;
      targetBobAmp = 0;
      this.triggerLabel = this.typePulse > 0.05 ? '键盘输入中' : '悬停输入区';
      this.stateLabel = '静栖伴读 · Text';
    } else if (this.hoverContext === 'pointer') {
      targetHz = 1.7;
      targetAmp = 0.26;
      targetMid = 0.66;
      targetPitch = 0.16;
      targetAlt = 15;
      targetBobAmp = 1.2;
      this.triggerLabel = '悬停可点击元素';
      this.stateLabel = '振翅欲落 · Pointer';
    } else if (this.stillTime > restDelay) {
      const restT = this.stillTime - restDelay;
      const breath = Math.pow(Math.max(0, Math.sin(restT * 1.35 - 0.8)), 3);
      targetHz = 0.3;
      targetAmp = 0.02;
      targetMid = 1.42 - breath * 0.54;
      targetPitch = 0.08;
      targetAlt = 3.5;
      targetBobAmp = 0;
      this.triggerLabel = this.hoverContext === 'perch' ? '停驻于花枝' : '静止超过 3 秒';
      this.stateLabel = this.hoverContext === 'perch' ? '花枝停驻 · Perched' : '合翅小憩 · Rest';
    } else {
      targetHz = 2.2;
      targetAmp = 0.84;
      targetMid = 0.34;
      targetPitch = 0.22;
      targetAlt = 20;
      targetBobAmp = 3.0;
      this.triggerLabel = '默认静止';
      this.stateLabel = '原地悬停 · Hover';
    }

    const blend = 1 - Math.exp(-5.0 * clampedDt);
    this.flapHz = lerp(this.flapHz, targetHz, blend);
    this.amp = lerp(this.amp, targetAmp, blend);
    this.mid = lerp(this.mid, targetMid, blend);
    this.pitch = lerp(this.pitch, targetPitch, blend);
    this.alt = lerp(this.alt, targetAlt, blend);
    this.bobAmp = lerp(this.bobAmp, targetBobAmp, blend);
    this.phase = (this.phase + clampedDt * this.flapHz * TAU) % (TAU * 100);
    this.antennaSway = Math.sin(this.phase * 0.5) * 0.07 + this.typePulse * 0.12;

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

  renderStarlightAnchor(ctx, species, isDark) {
    const tx = this.targetX;
    const ty = this.targetY;
    const now = performance.now() * 0.001;
    const breathe = 0.5 + 0.5 * Math.sin(now * 2.6);

    // 1. Soft water-drop light ripple at exact clicked pixel
    for (const r of this.ripples) {
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      const alpha = (1 - t) * (1 - t) * 0.42;
      const rad = 3 + ease * 20;
      ctx.save();
      ctx.strokeStyle = species.accent;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(0.6, 2.0 * (1 - ease));
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    if (!this.showHotspot || this.reticleOpacity < 0.015) return;

    ctx.save();
    ctx.globalAlpha = this.reticleOpacity;

    // 2. Species-matched luminous soft-dot & independent text I-beam (matches desktop app!)
    const ds = Math.max(0.6, Math.min(5.0, this.dotScale || 1.0));
    const is = Math.max(0.6, Math.min(2.5, this.ibeamScale || 1.0));
    const tint = isDark ? (species.swatch || species.accent) : species.accent;

    if (this.hoverContext === 'text') {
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
    } else {
      // Soft outer halo + clearly readable monochrome luminous core (no harsh ring, no white center)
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
    // 1. Shimmering pollen particles
    if (this.particles.length > 0) {
      ctx.save();
      for (const p of this.particles) {
        const progress = p.life / p.maxLife;
        const alpha =
          Math.sin((1 - progress) * Math.PI * 0.5) *
          (0.55 + 0.45 * Math.sin(p.life * 14 + p.twinkle));
        ctx.globalAlpha = Math.max(0, alpha * 0.85);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - progress * 0.45), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Companion butterfly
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

    // 3. Zero-latency precision starlight anchor on top so it's always crystal clear
    this.renderStarlightAnchor(ctx, species, isDark);
  }
}
