/**
 * 2.5D / 3D Procedural Butterfly Wing Kinematics & Anatomical Renderer (v2)
 *
 * Upgrades:
 * - Renders species-specific anatomical silhouettes (Morpho scallops, Swallowtail
 *   streamers, Luna silk ribbons, Sakura glasswing petals).
 * - Multi-layered botanical wing markings: translucent radial wash, velvet border
 *   bands, discal cell venation, submarginal pearls, dorsal & ventral ocelli, and
 *   angle-dependent iridescent specular sheen.
 * - Serene, lifelike butterfly wingbeat frequencies (2.2–4.8 Hz) — never frantic.
 * - Full desktop cursor action clip library (pointer, text, scrollDown, scrollUp, drag, etc.).
 */

export const DEFAULT_PHYSICS = {
  asymmetry: 0.36, // Downstroke power asymmetry
  hindLag: 0.30,   // Radians hindwing trails forewing
  tipFlex: 0.42,   // Aero-elastic tip & trailing-edge lag
  bobScale: 1.0,   // Aerodynamic body lift recoil
};

export const CLIPS = [
  {
    id: 'hover',
    label: '悬停',
    en: 'Hover',
    trigger: '默认静止 (0–3秒)',
    desc: '轻柔缓慢的原地悬停扇翅（约 2.2 Hz），身体微仰，伴随舒缓的气动升沉。',
    duration: 1.35,
    frames: 32,
    sample(u) {
      const phi = u * Math.PI * 2 * 2;
      return {
        phase: phi,
        amp: 0.88,
        mid: 0.34,
        pitch: 0.24,
        roll: Math.sin(u * Math.PI * 2) * 0.04,
        alt: 22,
        bobAmp: 3.8,
        yawOffset: Math.sin(u * Math.PI * 2) * 0.04,
        posX: Math.sin(u * Math.PI * 2) * 1.8,
        posY: Math.cos(u * Math.PI * 4) * 1.0,
        antennaSway: Math.sin(u * Math.PI * 2) * 0.08,
      };
    },
  },
  {
    id: 'cruise',
    label: '漫飞',
    en: 'Cruise',
    trigger: '移动鼠标',
    desc: '优雅舒展的深幅扇翅（约 3.2 Hz），下拍有力、上扬轻收，入弯自然侧倾。',
    duration: 1.25,
    frames: 32,
    sample(u) {
      const phi = u * Math.PI * 2 * 2;
      return {
        phase: phi,
        amp: 1.05,
        mid: 0.26,
        pitch: 0.1 + Math.sin(phi - 0.5) * 0.06,
        roll: Math.sin(u * Math.PI * 2) * 0.15,
        alt: 26,
        bobAmp: 5.2,
        yawOffset: Math.sin(u * Math.PI * 2) * 0.08,
        posX: Math.sin(u * Math.PI * 2) * 4.5,
        posY: -Math.sin(phi) * 2.4,
        antennaSway: Math.sin(phi) * 0.06,
      };
    },
  },
  {
    id: 'glide',
    label: '滑翔',
    en: 'Glide',
    trigger: '移动后减速漂移',
    desc: '顺风展开双翅保持柔和上扬二面角，乘着气流静静滑行，偶有一次轻盈补拍。',
    duration: 2.2,
    frames: 32,
    sample(u) {
      let glideAngle = 0.28 + Math.sin(u * Math.PI * 2) * 0.035;
      let phase = 0.35;
      let amp = 0.05;
      if (u > 0.72) {
        const t = (u - 0.72) / 0.28;
        const env = Math.sin(t * Math.PI);
        phase = t * Math.PI * 2;
        amp = 0.62 * env;
      }
      return {
        phase,
        amp,
        mid: glideAngle,
        pitch: 0.06,
        roll: Math.sin(u * Math.PI * 2) * 0.2,
        alt: 28 + Math.sin(u * Math.PI * 2) * 2.2,
        bobAmp: 1.8,
        yawOffset: Math.sin(u * Math.PI * 2) * 0.07,
        posX: Math.sin(u * Math.PI * 2) * 5,
        posY: 0,
        antennaSway: -0.04,
      };
    },
  },
  {
    id: 'pointer',
    label: '欲落',
    en: 'Pointer',
    trigger: '悬停按钮 / 链接',
    desc: '悬停在可点击元素上时，蝴蝶轻盈前倾对准目标，双翅呈优雅 V 形微颤蓄势。',
    duration: 1.6,
    frames: 24,
    sample(u) {
      const pulse = Math.sin(u * Math.PI * 2 * 2);
      return {
        phase: u * Math.PI * 2 * 2,
        amp: 0.24,
        mid: 0.68 + pulse * 0.08,
        pitch: 0.16,
        roll: 0,
        alt: 16,
        bobAmp: 1.4,
        yawOffset: 0,
        posX: 0,
        posY: -1.5,
        antennaSway: pulse * 0.1,
      };
    },
  },
  {
    id: 'text',
    label: '静栖伴读',
    en: 'Text / I-Beam',
    trigger: '悬停输入框 / 打字',
    desc: '进入文字输入区时自动侧身合拢双翅静栖一旁，不遮挡文字；敲击键盘时翅尖极轻柔微颤。',
    duration: 2.6,
    frames: 24,
    sample(u) {
      const tap = Math.pow(Math.max(0, Math.sin(u * Math.PI * 4)), 6);
      return {
        phase: Math.PI * 0.5,
        amp: 0.0,
        mid: 1.38 - tap * 0.22,
        pitch: 0.05,
        roll: 0.26, // Graceful side profile so it stays slim like an I-beam
        alt: 6,
        bobAmp: 0,
        yawOffset: 0.22,
        posX: 0,
        posY: 0,
        antennaSway: tap * 0.16,
      };
    },
  },
  {
    id: 'scrollDown',
    label: '乘风滑降',
    en: 'Scroll Down',
    trigger: '滚轮向下滑动',
    desc: '页面向下滚动时，蝴蝶微微收翅前倾，顺着视觉流优雅俯冲滑降。',
    duration: 1.4,
    frames: 24,
    sample(u) {
      return {
        phase: u * Math.PI * 2,
        amp: 0.22,
        mid: 0.58,
        pitch: -0.26,
        roll: Math.sin(u * Math.PI * 2) * 0.14,
        alt: 24,
        bobAmp: 1.4,
        yawOffset: 0,
        posX: 0,
        posY: 3.5,
        antennaSway: -0.14,
      };
    },
  },
  {
    id: 'scrollUp',
    label: '轻盈攀升',
    en: 'Scroll Up',
    trigger: '滚轮向上滑动',
    desc: '页面向上滚动时，仰起机身舒展下拍，伴随轻盈的上升浮力。',
    duration: 1.1,
    frames: 24,
    sample(u) {
      const phi = u * Math.PI * 2 * 2;
      return {
        phase: phi,
        amp: 0.96,
        mid: 0.28,
        pitch: 0.34,
        roll: Math.sin(u * Math.PI * 2) * 0.08,
        alt: 26,
        bobAmp: 4.8,
        yawOffset: 0,
        posX: 0,
        posY: -3.0,
        antennaSway: 0.08,
      };
    },
  },
  {
    id: 'drag',
    label: '从容牵引',
    en: 'Drag',
    trigger: '按住拖拽元素',
    desc: '沉稳有力的深幅扇翅（约 3.4 Hz），机身微仰、从容牵引，告别急促扑棱感。',
    duration: 1.15,
    frames: 28,
    sample(u) {
      const phi = u * Math.PI * 2 * 2;
      return {
        phase: phi,
        amp: 1.14,
        mid: 0.24,
        pitch: 0.26 + Math.sin(phi) * 0.07,
        roll: Math.sin(u * Math.PI * 2) * 0.1,
        alt: 26,
        bobAmp: 5.5,
        yawOffset: 0,
        posX: 0,
        posY: 1.5,
        antennaSway: -0.08,
      };
    },
  },
  {
    id: 'click',
    label: '轻点洒粉',
    en: 'Click Tap',
    trigger: '左键点击',
    desc: '点击瞬间轻盈下压并优雅一扇，翅尖掠过时抖落细碎微光鳞粉。',
    duration: 0.72,
    frames: 24,
    sample(u) {
      const env = Math.sin(u * Math.PI);
      const phi = u * Math.PI * 2 * 1.2 - 0.35;
      return {
        phase: phi,
        amp: 1.12,
        mid: 0.2,
        pitch: -0.2 * env + 0.14,
        roll: Math.sin(u * Math.PI * 2) * 0.1,
        alt: 22 - 11 * Math.pow(env, 1.4),
        bobAmp: 3.6,
        yawOffset: 0,
        posX: 0,
        posY: -3.5 * env,
        antennaSway: -0.14 * env,
      };
    },
  },
  {
    id: 'twirl',
    label: '优雅旋舞',
    en: 'Twirl',
    trigger: '右键 / 双击',
    desc: '倾斜身姿在空中划出一道优美的圆弧旋舞，同时洒落星点微光。',
    duration: 1.45,
    frames: 32,
    sample(u) {
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const phi = u * Math.PI * 2 * 2.5;
      return {
        phase: phi,
        amp: 0.92,
        mid: 0.3,
        pitch: 0.16,
        roll: 0.44 * Math.sin(u * Math.PI),
        alt: 26 + 5 * Math.sin(u * Math.PI),
        bobAmp: 3.0,
        yawOffset: ease * Math.PI * 2,
        posX: Math.sin(u * Math.PI * 2) * 7,
        posY: (1 - Math.cos(u * Math.PI * 2)) * 3.5 - 3.5,
        antennaSway: 0.12 * Math.sin(u * Math.PI),
      };
    },
  },
  {
    id: 'rest',
    label: '合翅小憩',
    en: 'Rest',
    trigger: '静止超过 3 秒 / 停在花枝',
    desc: '缓缓落定后双翅优雅合拢，显露柔和翅背与眼斑，如呼吸般偶尔轻轻微张。',
    duration: 3.8,
    frames: 32,
    sample(u) {
      const breath = Math.pow(Math.max(0, Math.sin(u * Math.PI * 2 - 0.8)), 3);
      return {
        phase: Math.PI * 0.5,
        amp: 0.0,
        mid: 1.42 - breath * 0.54,
        pitch: 0.08,
        roll: 0.18,
        alt: 3.5,
        bobAmp: 0,
        yawOffset: 0,
        posX: 0,
        posY: 0,
        antennaSway: Math.sin(u * Math.PI * 2) * 0.06,
      };
    },
  },
  {
    id: 'loading',
    label: '环绕加载',
    en: 'Loading',
    trigger: '系统等待 / 加载中',
    desc: '围绕中心点优雅盘旋，温柔侧倾入弯，呈现宁静的等待态。',
    duration: 1.9,
    frames: 32,
    sample(u) {
      const angle = u * Math.PI * 2;
      const r = 15;
      const phi = u * Math.PI * 2 * 3;
      return {
        phase: phi,
        amp: 0.86,
        mid: 0.28,
        pitch: 0.1,
        roll: 0.36,
        alt: 25,
        bobAmp: 2.8,
        yawOffset: angle + Math.PI * 0.5,
        posX: Math.cos(angle) * r,
        posY: Math.sin(angle) * r,
        antennaSway: 0.07,
      };
    },
  },
  {
    id: 'startled',
    label: '受惊轻旋',
    en: 'Startled',
    trigger: '剧烈左右晃动鼠标',
    desc: '突然受到惊扰时绕圈轻旋两周，随后优雅稳住身姿。',
    duration: 1.25,
    frames: 32,
    sample(u) {
      const decay = 1 - u * 0.55;
      const phi = u * Math.PI * 2 * 3.5;
      return {
        phase: phi,
        amp: 1.1 * decay + 0.2,
        mid: 0.3,
        pitch: 0.26 * decay,
        roll: Math.sin(u * Math.PI * 4) * 0.45 * decay,
        alt: 28 + Math.sin(u * Math.PI) * 9,
        bobAmp: 4.5,
        yawOffset: u * Math.PI * 2 * 1.5,
        posX: Math.cos(u * Math.PI * 4) * 9 * decay,
        posY: Math.sin(u * Math.PI * 4) * 7 * decay,
        antennaSway: Math.sin(u * Math.PI * 6) * 0.2,
      };
    },
  },
];

export function getClipById(id) {
  return CLIPS.find((c) => c.id === id) || CLIPS[1];
}

export function evalWingDihedral(phi, amp, mid, asymmetry) {
  const warped = phi + asymmetry * Math.sin(phi);
  const wave = Math.sin(warped) + 0.14 * Math.sin(2 * warped - 0.35);
  return Math.max(-0.56, Math.min(1.48, mid + amp * 0.78 * wave));
}

export function evalWingVelocity(phi, amp, asymmetry) {
  const d = 0.02;
  const a = evalWingDihedral(phi + d, amp, 0, asymmetry);
  const b = evalWingDihedral(phi - d, amp, 0, asymmetry);
  return (a - b) / (2 * d);
}

function sampleBezierLoop(segments, stepsPerSeg = 8) {
  const pts = [];
  for (let i = 0; i < segments.length; i++) {
    const [p0, c1, c2, p3] = segments[i];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const mt = 1 - t;
      const x =
        mt * mt * mt * p0[0] +
        3 * mt * mt * t * c1[0] +
        3 * mt * t * t * c2[0] +
        t * t * t * p3[0];
      const y =
        mt * mt * mt * p0[1] +
        3 * mt * mt * t * c1[1] +
        3 * mt * t * t * c2[1] +
        t * t * t * p3[1];
      pts.push([x, y]);
    }
  }
  return pts;
}

const wingCache = new Map();

function annotatePoint(x, y, maxSpan, yMin, yRange) {
  return {
    x,
    y,
    u: Math.min(1.15, Math.hypot(x, y * 0.55) / maxSpan),
    v: Math.max(0, Math.min(1, (y - yMin) / yRange)),
  };
}

function getWingTemplates(species) {
  if (wingCache.has(species.id)) return wingCache.get(species.id);

  const forePts = sampleBezierLoop(species.foreSegments, 8).map(([x, y]) =>
    annotatePoint(x, y, 36, -24, 32)
  );
  const hindPts = sampleBezierLoop(species.hindSegments, 8).map(([x, y]) =>
    annotatePoint(x, y, 34, -2, 42)
  );

  const foreVeins = (species.foreVeins || []).map((line) =>
    line.map(([x, y]) => annotatePoint(x, y, 36, -24, 32))
  );
  const hindVeins = (species.hindVeins || []).map((line) =>
    line.map(([x, y]) => annotatePoint(x, y, 34, -2, 42))
  );

  const forePearls = (species.dorsal.pearls || []).map(([x, y]) =>
    annotatePoint(x, y, 36, -24, 32)
  );
  const hindPearls = (species.dorsal.hindPearls || []).map(([x, y]) =>
    annotatePoint(x, y, 34, -2, 42)
  );

  const ventralEyespots = (species.ventral.eyespots || []).map((es) => ({
    ...es,
    pt: annotatePoint(es.x, es.y, 34, -2, 42),
  }));

  const dorsalOcellus = species.dorsal.dorsalOcellus
    ? {
        ...species.dorsal.dorsalOcellus,
        isFore: species.dorsal.dorsalOcellus.y < 2,
        pt: annotatePoint(
          species.dorsal.dorsalOcellus.x,
          species.dorsal.dorsalOcellus.y,
          species.dorsal.dorsalOcellus.y < 2 ? 36 : 34,
          species.dorsal.dorsalOcellus.y < 2 ? -24 : -2,
          species.dorsal.dorsalOcellus.y < 2 ? 32 : 42
        ),
      }
    : null;

  const hindOcellus = species.dorsal.hindOcellus
    ? {
        ...species.dorsal.hindOcellus,
        pt: annotatePoint(species.dorsal.hindOcellus.x, species.dorsal.hindOcellus.y, 34, -2, 42),
      }
    : null;

  const dorsalBand = species.dorsal.diagonalBand
    ? {
        ...species.dorsal.diagonalBand,
        pts: species.dorsal.diagonalBand.points.map(([x, y]) => annotatePoint(x, y, 36, -24, 32)),
        hindPoints: species.dorsal.diagonalBand.hindPoints
          ? species.dorsal.diagonalBand.hindPoints.map(([x, y]) => annotatePoint(x, y, 34, -2, 42))
          : null,
      }
    : null;

  const apexTip = species.dorsal.apexTip
    ? {
        ...species.dorsal.apexTip,
        pts: species.dorsal.apexTip.points.map(([x, y]) => annotatePoint(x, y, 36, -24, 32)),
      }
    : null;

  const leafMidrib = species.ventral.leafMidrib
    ? {
        fore: species.ventral.leafMidrib.fore.map(([x, y]) => annotatePoint(x, y, 36, -24, 32)),
        hind: species.ventral.leafMidrib.hind.map(([x, y]) => annotatePoint(x, y, 34, -2, 42)),
        lateralFore: species.ventral.leafMidrib.lateralFore.map((l) =>
          l.map(([x, y]) => annotatePoint(x, y, 36, -24, 32))
        ),
        lateralHind: species.ventral.leafMidrib.lateralHind.map((l) =>
          l.map(([x, y]) => annotatePoint(x, y, 34, -2, 42))
        ),
        speckles: (species.ventral.leafMidrib.speckles || []).map(([x, y]) =>
          annotatePoint(x, y, y < 2 ? 36 : 34, y < 2 ? -24 : -2, y < 2 ? 32 : 42)
        ),
      }
    : null;

  const dorsalLeafMidrib = species.dorsal.leafMidrib
    ? {
        fore: species.dorsal.leafMidrib.fore.map(([x, y]) => annotatePoint(x, y, 36, -24, 32)),
        hind: species.dorsal.leafMidrib.hind.map(([x, y]) => annotatePoint(x, y, 34, -2, 42)),
        lateralFore: species.dorsal.leafMidrib.lateralFore.map((l) =>
          l.map(([x, y]) => annotatePoint(x, y, 36, -24, 32))
        ),
        lateralHind: species.dorsal.leafMidrib.lateralHind.map((l) =>
          l.map(([x, y]) => annotatePoint(x, y, 34, -2, 42))
        ),
        speckles: (species.dorsal.leafMidrib.speckles || []).map(([x, y]) =>
          annotatePoint(x, y, y < 2 ? 36 : 34, y < 2 ? -24 : -2, y < 2 ? 32 : 42)
        ),
      }
    : null;

  const hindBlush = species.dorsal.hindBlush
    ? {
        ...species.dorsal.hindBlush,
        pt: annotatePoint(species.dorsal.hindBlush.x, species.dorsal.hindBlush.y, 34, -2, 42),
      }
    : null;

  const peacockEyes = (species.dorsal.peacockEyes || []).map((e) => ({
    ...e,
    isFore: e.y < 2,
    pt: annotatePoint(e.x, e.y, e.y < 2 ? 36 : 34, e.y < 2 ? -24 : -2, e.y < 2 ? 32 : 42),
  }));

  const tpl = {
    forePts,
    hindPts,
    foreVeins,
    hindVeins,
    forePearls,
    hindPearls,
    ventralEyespots,
    dorsalOcellus,
    hindOcellus,
    dorsalBand,
    apexTip,
    leafMidrib,
    dorsalLeafMidrib,
    hindBlush,
    peacockEyes,
  };
  wingCache.set(species.id, tpl);
  return tpl;
}

function createProjector(cx, cy, scale, yaw, pitch, roll, alt, tiltRad) {
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);
  const camDist = 420;

  function toWorld(x, y, z) {
    const y1 = y * cosP - z * sinP;
    const z1 = y * sinP + z * cosP;
    const x2 = x * cosR + z1 * sinR;
    const z2 = -x * sinR + z1 * cosR;
    const x3 = x2 * cosY - y1 * sinY;
    const y3 = x2 * sinY + y1 * cosY;
    return [x3, y3, z2 + alt];
  }

  function projectWorld(wx, wy, wz) {
    const yc = wy * cosT - wz * sinT;
    const zc = wy * sinT + wz * cosT;
    const persp = camDist / Math.max(120, camDist - zc);
    return {
      sx: cx + wx * persp * scale,
      sy: cy + yc * persp * scale,
      z: zc,
      persp,
    };
  }

  return {
    project(x, y, z) {
      const [wx, wy, wz] = toWorld(x, y, z);
      return projectWorld(wx, wy, wz);
    },
    projectShadow(x, y, z) {
      const [wx, wy, wz] = toWorld(x, y, z);
      return projectWorld(wx + wz * 0.34, wy + wz * 0.44, 0);
    },
  };
}

function transformWingPoint(pt, side, basePhase, amp, mid, physics, isHind) {
  const phaseLag = physics.tipFlex * (0.72 * Math.pow(pt.u, 1.4) + 0.28 * pt.v);
  const localPhase = basePhase - phaseLag;
  const theta = evalWingDihedral(localPhase, amp * (isHind ? 0.88 : 1.0), mid, physics.asymmetry);

  const vel = evalWingVelocity(localPhase, amp, physics.asymmetry);
  const camber = -vel * 1.95 * pt.u * (pt.v - 0.35) * physics.tipFlex;

  const r = pt.x;
  const x = side * (r * Math.cos(theta) - camber * Math.sin(theta));
  const z = r * Math.sin(theta) + camber * Math.cos(theta);
  const sweep = -Math.sin(theta) * 1.35 * pt.u;
  return [x, pt.y + sweep, z];
}

export function renderButterfly(ctx, opts) {
  const {
    x,
    y,
    scale = 1.0,
    yaw = 0,
    pose,
    species,
    physics = DEFAULT_PHYSICS,
    tiltDeg = 28,
    showRig = false,
    showHotspot = false,
    isDark = false,
  } = opts;

  const tpl = getWingTemplates(species);
  const effectiveScale = scale * (species.wingScale || 1.0);
  const tiltRad = (tiltDeg * Math.PI) / 180;

  const wingVel = evalWingVelocity(pose.phase, pose.amp, physics.asymmetry);
  const bob = -Math.sin(pose.phase + 0.3) * (pose.bobAmp || 0) * physics.bobScale;
  const alt = Math.max(2, (pose.alt || 20) + bob);
  const totalYaw = yaw + (pose.yawOffset || 0);

  const proj = createProjector(
    x + (pose.posX || 0) * effectiveScale,
    y + (pose.posY || 0) * effectiveScale,
    effectiveScale,
    totalYaw,
    pose.pitch || 0,
    pose.roll || 0,
    alt,
    tiltRad
  );

  const wingConfigs = [
    { key: 'lh', side: -1, isHind: true, pts: tpl.hindPts, veins: tpl.hindVeins, phase: pose.phase - physics.hindLag },
    { key: 'rh', side: 1, isHind: true, pts: tpl.hindPts, veins: tpl.hindVeins, phase: pose.phase - physics.hindLag },
    { key: 'lf', side: -1, isHind: false, pts: tpl.forePts, veins: tpl.foreVeins, phase: pose.phase },
    { key: 'rf', side: 1, isHind: false, pts: tpl.forePts, veins: tpl.foreVeins, phase: pose.phase },
  ];

  const builtWings = wingConfigs.map((cfg) => {
    const projected = [];
    const shadowPts = [];
    let sumZ = 0;
    for (let i = 0; i < cfg.pts.length; i++) {
      const [lx, ly, lz] = transformWingPoint(
        cfg.pts[i],
        cfg.side,
        cfg.phase,
        pose.amp,
        pose.mid,
        physics,
        cfg.isHind
      );
      const p = proj.project(lx, ly, lz);
      projected.push(p);
      shadowPts.push(proj.projectShadow(lx, ly, lz));
      sumZ += p.z;
    }

    const pA = projected[0];
    const pB = projected[Math.floor(projected.length * 0.22)];
    const pC = projected[Math.floor(projected.length * 0.62)];
    const cross = (pB.sx - pA.sx) * (pC.sy - pA.sy) - (pB.sy - pA.sy) * (pC.sx - pA.sx);
    const isDorsal = cfg.side > 0 ? cross >= 0 : cross <= 0;

    const rootP = projected[0];
    const tipIdx = cfg.isHind ? Math.floor(projected.length * 0.36) : Math.floor(projected.length * 0.24);
    const tipP = projected[tipIdx];
    const midTheta = evalWingDihedral(cfg.phase, pose.amp * (cfg.isHind ? 0.88 : 1.0), pose.mid, physics.asymmetry);

    return {
      ...cfg,
      projected,
      shadowPts,
      avgZ: sumZ / projected.length + (cfg.isHind ? -0.6 : 0.6),
      isDorsal,
      rootP,
      tipP,
      midTheta,
    };
  });

  // 1. Dynamic cast shadow
  ctx.save();
  const shadowAlpha = Math.max(0.05, Math.min(0.2, 0.19 - alt * 0.003));
  ctx.fillStyle = isDark
    ? `rgba(0, 0, 0, ${(shadowAlpha * 1.75).toFixed(3)})`
    : `rgba(26, 22, 18, ${shadowAlpha.toFixed(3)})`;
  ctx.filter = `blur(${Math.max(1.5, Math.min(9, alt * 0.16 * effectiveScale)).toFixed(1)}px)`;
  for (const w of builtWings) {
    ctx.beginPath();
    w.shadowPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 2. Depth-sorted wings & body
  const bodyCenter = proj.project(0, 2, 0);
  const drawables = [
    ...builtWings.map((w) => ({ type: 'wing', z: w.avgZ, data: w })),
    { type: 'body', z: bodyCenter.z + 0.18, data: null },
  ];
  drawables.sort((a, b) => a.z - b.z);

  for (const item of drawables) {
    if (item.type === 'wing') {
      drawSingleWing(ctx, item.data, tpl, species, proj, pose, physics, effectiveScale);
    } else {
      drawBodyAndAntennae(ctx, proj, species, pose, effectiveScale);
    }
  }

  if (showRig) {
    drawRigOverlay(ctx, builtWings, proj, wingVel, isDark);
  }

  if (showHotspot) {
    const hot = proj.project(0, -14.5, 0);
    ctx.save();
    ctx.strokeStyle = species.accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(hot.sx, hot.sy, 5.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = species.accent;
    ctx.beginPath();
    ctx.arc(hot.sx, hot.sy, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSingleWing(ctx, w, tpl, species, proj, pose, physics, scale) {
  const palette = w.isDorsal ? species.dorsal : species.ventral;

  ctx.save();
  ctx.beginPath();
  w.projected.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
  ctx.closePath();

  // Luminous gradient from wing root to tip (supports separate foreStops / hindStops for photo accuracy!)
  const grad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;
  if (Array.isArray(activeStops) && activeStops.length >= 2) {
    for (const [stopPos, stopCol] of activeStops) {
      grad.addColorStop(stopPos, stopCol);
    }
  } else {
    grad.addColorStop(0, palette.inner);
    grad.addColorStop(0.52, palette.mid);
    grad.addColorStop(1, palette.base);
  }

  const ventralAlpha = species.dorsal.translucency < 0.35 ? species.dorsal.translucency + 0.08 : 0.96;
  ctx.globalAlpha = w.isDorsal ? species.dorsal.translucency : ventralAlpha;
  ctx.fillStyle = grad;
  ctx.fill();

  // Everything inside wing silhouette is clipped cleanly
  ctx.save();
  ctx.clip();

  // Optional iconic diagonal sash & smoky apex tip with smooth curved contours (never jagged rectangles!)
  if (w.isDorsal && tpl.dorsalBand && (tpl.dorsalBand.bothWings || !w.isHind)) {
    const bandPts = w.isHind && tpl.dorsalBand.hindPoints ? tpl.dorsalBand.hindPoints : tpl.dorsalBand.pts;
    if (bandPts && bandPts.length > 2) {
      ctx.save();
      const projPts = bandPts.map((pt) => {
        const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
        return proj.project(lx, ly, lz);
      });
      // Smooth closed quadratic curve through midpoints for organic botanical shape
      ctx.beginPath();
      const n = projPts.length;
      const firstMidX = (projPts[n - 1].sx + projPts[0].sx) * 0.5;
      const firstMidY = (projPts[n - 1].sy + projPts[0].sy) * 0.5;
      ctx.moveTo(firstMidX, firstMidY);
      for (let i = 0; i < n; i++) {
        const next = projPts[(i + 1) % n];
        const midX = (projPts[i].sx + next.sx) * 0.5;
        const midY = (projPts[i].sy + next.sy) * 0.5;
        ctx.quadraticCurveTo(projPts[i].sx, projPts[i].sy, midX, midY);
      }
      ctx.closePath();

      const bandGrad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
      if (tpl.dorsalBand.soft) {
        bandGrad.addColorStop(0.0, `${tpl.dorsalBand.color}22`);
        bandGrad.addColorStop(0.32, tpl.dorsalBand.color);
        bandGrad.addColorStop(0.62, tpl.dorsalBand.highlight || tpl.dorsalBand.color);
        bandGrad.addColorStop(0.88, tpl.dorsalBand.color);
        bandGrad.addColorStop(1.0, `${tpl.dorsalBand.color}22`);
        ctx.filter = `blur(${Math.max(1.8, 2.8 * scale).toFixed(1)}px)`;
      } else {
        bandGrad.addColorStop(0.15, tpl.dorsalBand.color);
        bandGrad.addColorStop(0.55, tpl.dorsalBand.highlight || tpl.dorsalBand.color);
        bandGrad.addColorStop(0.92, tpl.dorsalBand.color);
      }
      ctx.globalAlpha = tpl.dorsalBand.alpha ?? 0.9;
      ctx.fillStyle = bandGrad;
      ctx.fill();
      ctx.restore();
    }
  }
  if (w.isDorsal && !w.isHind && tpl.apexTip) {
    ctx.save();
    ctx.beginPath();
    tpl.apexTip.pts.forEach((pt, idx) => {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, false);
      const p = proj.project(lx, ly, lz);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    if (tpl.apexTip.soft) {
      ctx.filter = `blur(${Math.max(1.0, 1.8 * scale).toFixed(1)}px)`;
    }
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = tpl.apexTip.color;
    ctx.fill();
    ctx.restore();
  }

  // Optional radial blush / golden patch on hindwing (Rose Phantom Pireta / Golden Kaiser)
  if (w.isDorsal && w.isHind && tpl.hindBlush) {
    const hb = tpl.hindBlush;
    const [lx, ly, lz] = transformWingPoint(hb.pt, w.side, w.phase, pose.amp, pose.mid, physics, true);
    const p = proj.project(lx, ly, lz);
    const rad = hb.r * scale;
    const bg = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, rad);
    bg.addColorStop(0, hb.inner || hb.color);
    bg.addColorStop(0.55, hb.color);
    bg.addColorStop(1, `${hb.color}00`);
    ctx.save();
    ctx.globalAlpha = hb.alpha ?? 0.88;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Optional multi-ring peacock eyespots (Aglais io)
  if (w.isDorsal && tpl.peacockEyes && tpl.peacockEyes.length > 0) {
    for (const eye of tpl.peacockEyes) {
      if (eye.isFore !== !w.isHind) continue;
      const [lx, ly, lz] = transformWingPoint(eye.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      const radii = [1.0, 0.78, 0.56, 0.34, 0.16];
      eye.rings.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(0.6, eye.r * radii[i] * scale), 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // Subtle botanical wing-base velvet depth near thorax hinge
  if (w.isDorsal && species.dorsal.translucency > 0.5) {
    const baseDepth = ctx.createRadialGradient(w.rootP.sx, w.rootP.sy, 0, w.rootP.sx, w.rootP.sy, 14 * scale);
    baseDepth.addColorStop(0, 'rgba(18, 14, 24, 0.22)');
    baseDepth.addColorStop(1, 'rgba(18, 14, 24, 0)');
    ctx.fillStyle = baseDepth;
    ctx.fill();
  }

  // Optional realistic autumn-leaf midrib & lateral veins (ventral or dorsal for autumn-leaf Kallima!)
  const activeMidrib = w.isDorsal ? tpl.dorsalLeafMidrib : tpl.leafMidrib;
  if (activeMidrib) {
    const midLine = w.isHind ? activeMidrib.hind : activeMidrib.fore;
    const laterals = w.isHind ? activeMidrib.lateralHind : activeMidrib.lateralFore;

    ctx.save();
    // Prominent dark leaf midrib
    ctx.strokeStyle = 'rgba(48, 28, 12, 0.85)';
    ctx.lineWidth = Math.max(1.2, 1.9 * scale * 0.78);
    ctx.lineCap = 'round';
    ctx.beginPath();
    midLine.forEach((pt, idx) => {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.stroke();

    // Angled lateral leaf veins
    ctx.strokeStyle = 'rgba(56, 34, 16, 0.56)';
    ctx.lineWidth = Math.max(0.65, 0.95 * scale * 0.75);
    for (const lat of laterals) {
      ctx.beginPath();
      lat.forEach((pt, idx) => {
        const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
        const p = proj.project(lx, ly, lz);
        if (idx === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      });
      ctx.stroke();
    }

    // Subtle dark dried-leaf speckles
    ctx.fillStyle = 'rgba(45, 26, 12, 0.38)';
    for (const sp of activeMidrib.speckles) {
      if ((sp.y < 2) !== !w.isHind) continue;
      const [lx, ly, lz] = transformWingPoint(sp, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(0.8, 1.25 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Velvet outer border band (supports separate hindBorderBand e.g. Greta oto copper rim or Birdwing emerald!)
  const activeBorderBand =
    w.isDorsal && w.isHind && palette.hindBorderBand
      ? palette.hindBorderBand
      : palette.borderBand;
  if (activeBorderBand) {
    ctx.strokeStyle = activeBorderBand;
    ctx.lineWidth = Math.max(1.5, (species.dorsal.borderWidth || 2.4) * scale * 1.45);
    ctx.globalAlpha = w.isDorsal ? 0.88 : 0.7;
    ctx.stroke();
  }

  // Angle-dependent iridescent specular sheen on dorsal side
  if (w.isDorsal) {
    const lightMatch = Math.max(0, Math.cos(w.midTheta - 0.38));
    const sheenAlpha = Math.pow(lightMatch, 2.8) * 0.52;
    if (sheenAlpha > 0.02) {
      const sheenGrad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
      sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
      sheenGrad.addColorStop(0.38, species.dorsal.shimmer);
      sheenGrad.addColorStop(0.84, 'rgba(255,255,255,0)');
      ctx.globalAlpha = sheenAlpha;
      ctx.fillStyle = sheenGrad;
      ctx.fill();
    }
  }

  // Delicate branching venation
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = palette.vein;
  ctx.lineWidth = Math.max(0.55, 0.82 * scale * 0.72);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const vein of w.veins) {
    ctx.beginPath();
    vein.forEach((pt, idx) => {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.stroke();
  }

  // Submarginal pearls/spots on dorsal forewing & optional hindwing
  if (!w.isHind && w.isDorsal && tpl.forePearls.length > 0) {
    ctx.fillStyle = species.dorsal.pearlColor || '#ffffff';
    for (const pt of tpl.forePearls) {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, false);
      const p = proj.project(lx, ly, lz);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(0.8, (species.dorsal.pearlRadius || 1.25) * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (w.isHind && w.isDorsal && tpl.hindPearls && tpl.hindPearls.length > 0) {
    ctx.fillStyle = species.dorsal.hindPearlColor || species.dorsal.pearlColor || '#ffffff';
    for (const pt of tpl.hindPearls) {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, true);
      const p = proj.project(lx, ly, lz);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(0.8, (species.dorsal.hindPearlRadius || 1.35) * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dorsal ocelli (Luna moon spots / Swallowtail jewel spot)
  if (w.isDorsal && tpl.dorsalOcellus && tpl.dorsalOcellus.isFore === !w.isHind) {
    const oc = tpl.dorsalOcellus;
    const [lx, ly, lz] = transformWingPoint(oc.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const p = proj.project(lx, ly, lz);
    ctx.fillStyle = oc.outer;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, oc.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = oc.inner;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, oc.r * 0.52 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  if (w.isDorsal && w.isHind && tpl.hindOcellus) {
    const oc = tpl.hindOcellus;
    const [lx, ly, lz] = transformWingPoint(oc.pt, w.side, w.phase, pose.amp, pose.mid, physics, true);
    const p = proj.project(lx, ly, lz);
    ctx.fillStyle = oc.outer;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, oc.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = oc.inner;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, oc.r * 0.52 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ventral eyespots (visible when folded or banked!)
  if (w.isHind && !w.isDorsal && tpl.ventralEyespots.length > 0) {
    for (const es of tpl.ventralEyespots) {
      const [lx, ly, lz] = transformWingPoint(es.pt, w.side, w.phase, pose.amp, pose.mid, physics, true);
      const p = proj.project(lx, ly, lz);
      const radii = [1.0, 0.7, 0.42, 0.18];
      es.rings.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(0.5, es.r * radii[i] * scale), 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  ctx.restore(); // end clip

  // Crisp botanical hairline outer rim
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = Math.max(0.7, 1.05 * scale * 0.72);
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawBodyAndAntennae(ctx, proj, species, pose, scale) {
  ctx.save();
  const sway = pose.antennaSway || 0;

  // Hair-thin gracefully arched antennae with delicate teardrop clubs
  for (const side of [-1, 1]) {
    const base = proj.project(side * 0.75, -7.2, 0.8);
    const ctrl = proj.project(side * (3.6 + sway * 5), -13.2, 2.4);
    const tip = proj.project(side * (5.8 + sway * 8), -16.8, 3.2);

    ctx.strokeStyle = species.body.thorax;
    ctx.lineWidth = Math.max(0.6, 0.82 * scale * 0.72);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.sx, base.sy);
    ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, tip.sx, tip.sy);
    ctx.stroke();

    ctx.fillStyle = species.body.thorax;
    ctx.beginPath();
    ctx.arc(tip.sx, tip.sy, Math.max(0.85, 1.15 * scale * 0.82), 0, Math.PI * 2);
    ctx.fill();
  }

  // Sleek, slender tapered abdomen & defined thorax
  const segments = [
    { y: 13.5, r: 0.65, col: species.body.abdomen },
    { y: 10.2, r: 1.15, col: species.body.abdomen },
    { y: 6.2, r: 1.45, col: species.body.abdomen },
    { y: 2.0, r: 1.6, col: species.body.thorax },
    { y: -2.0, r: 1.95, col: species.body.thorax },
    { y: -5.2, r: 1.65, col: species.body.thorax },
    { y: -7.5, r: 1.45, col: species.body.thorax },
  ];

  ctx.lineCap = 'round';
  for (let i = 0; i < segments.length - 1; i++) {
    const a = proj.project(0, segments[i].y, 0.5);
    const b = proj.project(0, segments[i + 1].y, 0.6);
    ctx.strokeStyle = segments[i + 1].col;
    ctx.lineWidth = Math.max(1.2, ((segments[i].r + segments[i + 1].r) * 0.5) * 1.9 * scale * 0.72);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }

  // Velvet highlight along thorax
  const hiA = proj.project(-0.35, -4.5, 2.0);
  const hiB = proj.project(-0.25, 1.2, 1.8);
  ctx.strokeStyle = species.body.highlight;
  ctx.lineWidth = Math.max(0.65, 0.95 * scale * 0.7);
  ctx.beginPath();
  ctx.moveTo(hiA.sx, hiA.sy);
  ctx.lineTo(hiB.sx, hiB.sy);
  ctx.stroke();

  ctx.restore();
}

function drawRigOverlay(ctx, builtWings, proj, wingVel, isDark) {
  ctx.save();
  const head = proj.project(0, -10, 1);
  const tail = proj.project(0, 14, 0.5);
  ctx.strokeStyle = isDark ? '#f5d27a' : '#b8761c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(head.sx, head.sy);
  ctx.lineTo(tail.sx, tail.sy);
  ctx.stroke();

  for (const w of builtWings) {
    ctx.strokeStyle = w.isHind ? '#c26b84' : '#3d82d6';
    ctx.lineWidth = 1.3;
    ctx.setLineDash(w.isHind ? [3, 3] : []);
    ctx.beginPath();
    ctx.moveTo(w.rootP.sx, w.rootP.sy);
    ctx.lineTo(w.tipP.sx, w.tipP.sy);
    ctx.stroke();

    ctx.fillStyle = w.isDorsal ? '#38b27b' : '#e07a5f';
    ctx.beginPath();
    ctx.arc(w.tipP.sx, w.tipP.sy, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.setLineDash([]);

  const center = proj.project(0, -1, 1);
  const liftTip = proj.project(0, -1, 1 + Math.max(-14, Math.min(18, -wingVel * 8)));
  ctx.strokeStyle = '#38b27b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(center.sx, center.sy);
  ctx.lineTo(liftTip.sx, liftTip.sy);
  ctx.stroke();
  ctx.restore();
}
