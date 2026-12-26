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

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildArtGeometry(pts, isHind) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanX = Math.max(8, maxX - minX);
  const spanY = Math.max(8, maxY - minY);
  const maxSpan = isHind ? 34 : 36;
  const yMin = isHind ? -2 : -24;
  const yRange = isHind ? 42 : 32;
  const rand = seededRand(isHind ? 918273 : 135791);

  // 1. Directional Impasto Oil Brushstrokes (follow radial root -> tip flow!)
  const oilDabs = [];
  const rows = isHind ? 6 : 7;
  const cols = isHind ? 5 : 6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const fu = (c + 0.18 + rand() * 0.64) / cols;
      const fv = (r + 0.15 + rand() * 0.7) / rows;
      const x0 = minX + fu * spanX;
      const y0 = minY + fv * spanY;
      // Radial brush direction from wing root (1, 0) outward
      const ang = Math.atan2(y0 * 0.72, Math.max(2, x0)) + (rand() - 0.5) * 0.28;
      const len = (isHind ? 5.2 : 6.4) + rand() * 3.8;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;
      oilDabs.push({
        p0: annotatePoint(x0, y0, maxSpan, yMin, yRange),
        p1: annotatePoint(x1, y1, maxSpan, yMin, yRange),
        u: fu,
        w: 2.3 + rand() * 2.1,
        tone: (rand() - 0.5) * 2,
        hasHi: rand() > 0.52,
      });
    }
  }

  // 2. Parallel Diagonal Crayon Hatching Strokes (back-and-forth hand-colored wax lines!)
  const crayonStrokes = [];
  const numHatch = isHind ? 22 : 26;
  for (let i = 0; i < numHatch; i++) {
    const t = (i + 0.35 + (rand() - 0.5) * 0.45) / numHatch;
    const xBase = minX + t * spanX;
    const yTop = minY - 2 + (rand() - 0.5) * 3.5;
    const yBot = maxY + 2 + (rand() - 0.5) * 3.5;
    // Slight diagonal hand-slant + mid-bend for organic wax rub
    const slant = (isHind ? 4.2 : 5.5) * (0.7 + rand() * 0.6);
    const xm = xBase + slant * 0.5 + (rand() - 0.5) * 2.0;
    const ym = (yTop + yBot) * 0.5;
    crayonStrokes.push({
      p0: annotatePoint(xBase - slant * 0.4, yTop, maxSpan, yMin, yRange),
      pm: annotatePoint(xm, ym, maxSpan, yMin, yRange),
      p1: annotatePoint(xBase + slant * 0.6, yBot, maxSpan, yMin, yRange),
      u: t,
      w: 1.55 + rand() * 1.45,
      alpha: 0.52 + rand() * 0.34,
      isHighlight: i % 5 === 1,
    });
  }

  // 3. Chinese Ink Wash Puddles (泼墨团块) + Expressive Ink Splatters (飞墨点)
  const inkPuddles = [
    { pt: annotatePoint(minX + spanX * 0.82, minY + spanY * 0.28, maxSpan, yMin, yRange), r: spanX * 0.42, kind: 'dark' },
    { pt: annotatePoint(minX + spanX * 0.68, minY + spanY * 0.62, maxSpan, yMin, yRange), r: spanX * 0.46, kind: 'mid' },
    { pt: annotatePoint(minX + spanX * 0.48, minY + spanY * 0.44, maxSpan, yMin, yRange), r: spanX * 0.36, kind: 'mineral' },
    { pt: annotatePoint(minX + spanX * 0.26, minY + spanY * 0.52, maxSpan, yMin, yRange), r: spanX * 0.32, kind: 'mist' },
  ];
  const inkDots = [];
  for (let i = 0; i < 6; i++) {
    const dx = minX + spanX * (0.55 + rand() * 0.42);
    const dy = minY + spanY * (0.18 + rand() * 0.72);
    inkDots.push({
      pt: annotatePoint(dx, dy, maxSpan, yMin, yRange),
      r: 0.7 + rand() * 1.35,
    });
  }

  // 4. Watercolor Wet-on-Wet Overlapping Pigment Blooms
  const wcBlooms = [
    { pt: annotatePoint(minX + spanX * 0.28, minY + spanY * 0.46, maxSpan, yMin, yRange), r: spanX * 0.48, slot: 'inner' },
    { pt: annotatePoint(minX + spanX * 0.56, minY + spanY * 0.36, maxSpan, yMin, yRange), r: spanX * 0.50, slot: 'mid' },
    { pt: annotatePoint(minX + spanX * 0.62, minY + spanY * 0.68, maxSpan, yMin, yRange), r: spanX * 0.46, slot: 'mid' },
    { pt: annotatePoint(minX + spanX * 0.84, minY + spanY * 0.42, maxSpan, yMin, yRange), r: spanX * 0.44, slot: 'base' },
  ];

  // Deterministic jitter per perimeter vertex
  const contourJitter = pts.map(() => [(rand() - 0.5) * 1.9, (rand() - 0.5) * 1.9]);

  // 5. Monet Pointillism dabs (64 fine broken-color light dots mapped across 3D wing!)
  const monetDots = [];
  for (let i = 0; i < 64; i++) {
    const fu = 0.06 + rand() * 0.90;
    const fv = 0.08 + rand() * 0.84;
    monetDots.push({
      pt: annotatePoint(minX + fu * spanX, minY + fv * spanY, maxSpan, yMin, yRange),
      u: fu,
      rx: 1.45 + rand() * 1.65,
      ry: 0.95 + rand() * 1.15,
      rot: (rand() - 0.5) * 1.2,
      hueShift: Math.floor(rand() * 4), // 0: warm gold, 1: lavender, 2: mint-sky, 3: rose-cream
    });
  }

  // 6. Klimt Golden Mosaic tiles & concentric spirals along outer rim
  const klimtTiles = [];
  for (let i = 0; i < 18; i++) {
    const fu = 0.42 + rand() * 0.52;
    const fv = 0.14 + rand() * 0.74;
    klimtTiles.push({
      pt: annotatePoint(minX + fu * spanX, minY + fv * spanY, maxSpan, yMin, yRange),
      kind: i % 3 === 0 ? 'spiral' : 'rect',
      sz: 1.4 + rand() * 1.6,
      rot: (rand() - 0.5) * 0.8,
    });
  }

  // 7. Wu Guanzhong dancing ink dots (poetic, varied sizes, asymmetrical organic rhythm!)
  const wuDots = [];
  for (let i = 0; i < 11; i++) {
    const fu = 0.16 + rand() * 0.78;
    const fv = 0.16 + rand() * 0.70;
    wuDots.push({
      pt: annotatePoint(minX + fu * spanX, minY + fv * spanY, maxSpan, yMin, yRange),
      u: fu,
      r: 0.95 + rand() * 1.55,
      colIdx: i % 4,
    });
  }
  const wuPureDots = [];
  const pureCount = isHind ? 9 : 11;
  for (let i = 0; i < pureCount; i++) {
    const fu = 0.16 + rand() * 0.76;
    const fv = 0.14 + rand() * 0.72;
    // Varied poetic sizes: mostly delicate small/medium dots + 2–3 hero dots
    const r = i < 2 ? (2.0 + rand() * 0.85) : (0.85 + rand() * 1.15);
    wuPureDots.push({
      pt: annotatePoint(minX + fu * spanX, minY + fv * spanY, maxSpan, yMin, yRange),
      u: fu,
      r,
      pick: i,
    });
  }

  return { oilDabs, crayonStrokes, inkPuddles, inkDots, wcBlooms, contourJitter, monetDots, klimtTiles, wuDots, wuPureDots, minX, maxX, minY, maxY };
}

function getWingTemplates(species) {
  if (wingCache.has(species.id)) return wingCache.get(species.id);

  const forePts = sampleBezierLoop(species.foreSegments, 8).map(([x, y]) =>
    annotatePoint(x, y, 36, -24, 32)
  );
  const hindPts = sampleBezierLoop(species.hindSegments, 8).map(([x, y]) =>
    annotatePoint(x, y, 34, -2, 42)
  );
  const foreArt = buildArtGeometry(forePts, false);
  const hindArt = buildArtGeometry(hindPts, true);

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

  const stripes = (species.dorsal.stripes || []).map((st) => ({
    ...st,
    isHind: Boolean(st.isHind),
    pts: st.points.map(([x, y]) =>
      annotatePoint(x, y, st.isHind ? 34 : 36, st.isHind ? -2 : -24, st.isHind ? 42 : 32)
    ),
  }));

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

  const softPatches = (species.dorsal.softPatches || []).map((sp) => ({
    ...sp,
    isHind: Boolean(sp.isHind),
    pt: annotatePoint(
      sp.x,
      sp.y,
      sp.isHind ? 34 : 36,
      sp.isHind ? -2 : -24,
      sp.isHind ? 42 : 32
    ),
  }));

  const tpl = {
    forePts,
    hindPts,
    foreArt,
    hindArt,
    foreVeins,
    hindVeins,
    forePearls,
    hindPearls,
    ventralEyespots,
    dorsalOcellus,
    hindOcellus,
    dorsalBand,
    stripes,
    apexTip,
    leafMidrib,
    dorsalLeafMidrib,
    hindBlush,
    peacockEyes,
    softPatches,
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
    artStyle = 'natural',
  } = opts;

  // Holographic chromatic dispersion under-pass (Cyber Hologram style!)
  if (artStyle === 'hologram' && !opts._isHoloGhost) {
    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'screen' : 'source-over';
    ctx.globalAlpha = isDark ? 0.38 : 0.22;
    renderButterfly(ctx, { ...opts, x: x + 2.4 * scale, y: y - 1.0 * scale, _isHoloGhost: 'cyan' });
    renderButterfly(ctx, { ...opts, x: x - 2.4 * scale, y: y + 1.0 * scale, _isHoloGhost: 'magenta' });
    ctx.restore();
  }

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

  // 1.5 Sticker die-cut white vinyl backing silhouette (Cat Cursor style!)
  if (artStyle === 'sticker') {
    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.58)' : 'rgba(28, 24, 38, 0.28)';
    ctx.shadowBlur = Math.max(4, 6.5 * effectiveScale);
    ctx.shadowOffsetY = Math.max(1.5, 2.2 * effectiveScale);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(6.0, 7.6 * effectiveScale);
    for (const w of builtWings) {
      ctx.beginPath();
      w.projected.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
    const headP = proj.project(0, -5.0, 0.8);
    const tailP = proj.project(0, 9.8, 0.5);
    ctx.lineWidth = Math.max(2.2, 2.8 * effectiveScale);
    ctx.beginPath();
    ctx.moveTo(headP.sx, headP.sy);
    ctx.lineTo(tailP.sx, tailP.sy);
    ctx.stroke();
    ctx.restore();

    // Subtle crisp paper cut-edge hairline on light backgrounds so the white die-cut rim is ALWAYS visible!
    if (!isDark) {
      ctx.save();
      ctx.strokeStyle = 'rgba(40, 34, 48, 0.16)';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(6.8, 8.4 * effectiveScale);
      for (const w of builtWings) {
        ctx.beginPath();
        w.projected.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.closePath();
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(5.8, 7.3 * effectiveScale);
      for (const w of builtWings) {
        ctx.beginPath();
        w.projected.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 2. Depth-sorted wings & body
  const bodyCenter = proj.project(0, 2, 0);
  const drawables = [
    ...builtWings.map((w) => ({ type: 'wing', z: w.avgZ, data: w })),
    { type: 'body', z: bodyCenter.z + 0.18, data: null },
  ];
  drawables.sort((a, b) => a.z - b.z);

  for (const item of drawables) {
    if (item.type === 'wing') {
      drawSingleWing(ctx, item.data, tpl, species, proj, pose, physics, effectiveScale, artStyle, isDark, opts._isHoloGhost);
    } else {
      drawBodyAndAntennae(ctx, proj, species, pose, effectiveScale, artStyle, isDark);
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

function drawSingleWing(ctx, w, tpl, species, proj, pose, physics, scale, artStyle = 'natural', isDark = false, holoGhost = null) {
  const palette = w.isDorsal ? species.dorsal : species.ventral;

  // Build reusable Path2D for the wing silhouette so sub-markings (diagonalBand, apexTip,
  // hindBlush, veins, pearls) NEVER clobber the wing outline used by borderBand/sheen/edge!
  const wingPath = new Path2D();
  w.projected.forEach((p, idx) => (idx === 0 ? wingPath.moveTo(p.sx, p.sy) : wingPath.lineTo(p.sx, p.sy)));
  wingPath.closePath();

  if (artStyle && artStyle !== 'natural') {
    if (artStyle === 'sumie') {
      drawSumieWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark);
      return;
    }
    if (artStyle === 'watercolor') {
      drawWatercolorWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark);
      return;
    }
    if (artStyle === 'oil') {
      drawOilWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale);
      return;
    }
    if (artStyle === 'sticker') {
      drawStickerWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale);
      return;
    }
    if (artStyle === 'hologram') {
      drawHologramWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark, holoGhost);
      return;
    }
    if (artStyle === 'wuguanzhong') {
      drawWuGuanzhongWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark, false);
      return;
    }
    if (artStyle === 'wuguanzhong_dots') {
      drawWuGuanzhongWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark, true);
      return;
    }
    if (artStyle === 'klimt') {
      drawKlimtWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark);
      return;
    }
    if (artStyle === 'nianhua') {
      drawNianhuaWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark);
      return;
    }
    if (artStyle === 'shangmei') {
      drawShangmeiWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark);
      return;
    }
  }

  ctx.save();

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
  ctx.fill(wingPath);

  // Everything inside wing silhouette is clipped cleanly
  ctx.save();
  ctx.clip(wingPath);

  // Optional organic or crisp botanical stripes/markings (Sunset Moth tiger-stripes, Kallima W-scalloped sash!)
  if (w.isDorsal && tpl.stripes && tpl.stripes.length > 0) {
    for (const st of tpl.stripes) {
      if (st.isHind !== w.isHind || st.pts.length < 3) continue;
      ctx.save();
      const projPts = st.pts.map((pt) => {
        const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
        return proj.project(lx, ly, lz);
      });
      ctx.beginPath();
      const n = projPts.length;
      if (st.crisp) {
        // Preserve exact botanical jagged notches & tiger-stripe teeth (NO midpoint melting!)
        projPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      } else {
        ctx.moveTo((projPts[n - 1].sx + projPts[0].sx) * 0.5, (projPts[n - 1].sy + projPts[0].sy) * 0.5);
        for (let i = 0; i < n; i++) {
          const next = projPts[(i + 1) % n];
          ctx.quadraticCurveTo(projPts[i].sx, projPts[i].sy, (projPts[i].sx + next.sx) * 0.5, (projPts[i].sy + next.sy) * 0.5);
        }
      }
      ctx.closePath();
      if (st.soft) {
        ctx.filter = `blur(${Math.max(0.7, 1.05 * scale).toFixed(1)}px)`;
      }
      if (st.color2) {
        const sg = ctx.createLinearGradient(projPts[0].sx, projPts[0].sy, projPts[Math.floor(n / 2)].sx, projPts[Math.floor(n / 2)].sy);
        sg.addColorStop(0, st.color);
        if (st.colorMid) sg.addColorStop(0.5, st.colorMid);
        sg.addColorStop(1, st.color2);
        ctx.fillStyle = sg;
      } else {
        ctx.fillStyle = st.color;
      }
      ctx.globalAlpha = st.alpha ?? 0.96;
      ctx.fill();
      ctx.restore();
    }
  }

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

  // Optional luminous iridescent glow (makes Morpho helena / electric species truly glow!)
  if (w.isDorsal && palette.iridescentGlow) {
    const glow = palette.iridescentGlow;
    const angleBoost = 0.62 + 0.38 * Math.max(0, Math.cos(w.midTheta - 0.3));
    const cx = w.rootP.sx * 0.52 + w.tipP.sx * 0.48;
    const cy = w.rootP.sy * 0.52 + w.tipP.sy * 0.48;
    const rad = Math.max(12, Math.hypot(w.tipP.sx - w.rootP.sx, w.tipP.sy - w.rootP.sy) * (glow.radius || 0.72));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, glow.core || '#70e8ff');
    g.addColorStop(0.45, glow.mid || '#1f9aff');
    g.addColorStop(1, 'rgba(0, 120, 255, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.95, (glow.alpha || 0.68) * angleBoost);
    ctx.fillStyle = g;
    ctx.fill(wingPath);
    ctx.restore();
  }

  // Optional feathered organic patches (e.g. Helena's vein-broken cream-gold luminous spots)
  if (w.isDorsal && tpl.softPatches && tpl.softPatches.length > 0) {
    for (const sp of tpl.softPatches) {
      if (sp.isHind !== w.isHind) continue;
      const [lx, ly, lz] = transformWingPoint(sp.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      const rx = Math.max(1.2, (sp.rx || 3.0) * scale);
      const ry = Math.max(1.2, (sp.ry || 2.2) * scale);
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate((sp.rot || 0) * (w.side < 0 ? -1 : 1));
      ctx.scale(1, ry / rx);
      const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      pg.addColorStop(0, sp.core || '#ffffff');
      pg.addColorStop(0.45, sp.color || '#fff6cc');
      pg.addColorStop(1, `${sp.color || '#fff6cc'}00`);
      ctx.globalAlpha = sp.alpha ?? 0.88;
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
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

  // Optional multi-ring peacock eyespots (Aglais io) with jeweled blue sheen
  if (w.isDorsal && tpl.peacockEyes && tpl.peacockEyes.length > 0) {
    for (const eye of tpl.peacockEyes) {
      if (eye.isFore !== !w.isHind) continue;
      const [lx, ly, lz] = transformWingPoint(eye.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      const radii = [1.0, 0.76, 0.54, 0.34, 0.16];
      ctx.save();
      eye.rings.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(0.6, eye.r * (radii[i] ?? 0.16) * scale), 0, Math.PI * 2);
        ctx.fill();
      });
      // Subtle iridescent sapphire glint inside the eyespot
      const glintR = Math.max(0.5, eye.r * 0.22 * scale);
      ctx.fillStyle = 'rgba(205, 236, 255, 0.82)';
      ctx.beginPath();
      ctx.arc(p.sx - glintR * 0.45 * w.side, p.sy - glintR * 0.35, glintR * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Subtle botanical wing-base velvet depth near thorax hinge
  if (w.isDorsal && species.dorsal.translucency > 0.5) {
    const baseDepth = ctx.createRadialGradient(w.rootP.sx, w.rootP.sy, 0, w.rootP.sx, w.rootP.sy, 14 * scale);
    baseDepth.addColorStop(0, 'rgba(18, 14, 24, 0.22)');
    baseDepth.addColorStop(1, 'rgba(18, 14, 24, 0)');
    ctx.fillStyle = baseDepth;
    ctx.fill(wingPath);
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
    ctx.lineWidth = Math.max(1.0, (species.dorsal.borderWidth || 2.0) * scale * 0.95);
    ctx.globalAlpha = w.isDorsal ? 0.84 : 0.68;
    ctx.stroke(wingPath);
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
      ctx.fill(wingPath);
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
    const pCol = species.dorsal.pearlColor || '#ffffff';
    const pRad = Math.max(0.8, (species.dorsal.pearlRadius || 1.25) * scale);
    for (const pt of tpl.forePearls) {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, false);
      const p = proj.project(lx, ly, lz);
      if (species.dorsal.softPearls) {
        const sr = pRad * 1.65;
        const sg = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, sr);
        sg.addColorStop(0, pCol);
        sg.addColorStop(0.48, pCol);
        sg.addColorStop(1, 'rgba(255, 250, 232, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, sr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pCol;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, pRad, 0, Math.PI * 2);
        ctx.fill();
      }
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

  // Delicate botanical hairline outer rim
  ctx.globalAlpha = 0.62;
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = Math.max(0.45, 0.62 * scale * 0.68);
  ctx.lineJoin = 'round';
  ctx.stroke(wingPath);

  ctx.restore();
}

// ============================================================================
// TRUE GEOMETRY-LEVEL ARTISTIC MEDIUM RENDERERS (Not Post-Filters!)
// Every brushstroke, crayon hatch, ink puddle, watercolor bloom, and cel-band
// is projected in 3D wing-local coordinates so it bends & flaps with the wing.
// ============================================================================

function parseHexRGB(hex, fallback = [60, 120, 210]) {
  if (!hex || typeof hex !== 'string') return fallback;
  const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbStr([r, g, b], a = 1) {
  return `rgba(${Math.max(0, Math.min(255, Math.round(r)))}, ${Math.max(0, Math.min(255, Math.round(g)))}, ${Math.max(0, Math.min(255, Math.round(b)))}, ${a})`;
}

function mixRGB(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function shiftRGB([r, g, b], delta) {
  return [r + delta, g + delta * 0.96, b + delta * 0.88];
}

function sampleWingColorRGB(species, isHind, isDorsal, u) {
  const palette = isDorsal ? species.dorsal : species.ventral;
  const stops = isDorsal
    ? (isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;
  if (Array.isArray(stops) && stops.length >= 2) {
    const cu = Math.max(0, Math.min(1, u));
    for (let i = 0; i < stops.length - 1; i++) {
      const [p0, c0] = stops[i];
      const [p1, c1] = stops[i + 1];
      if (cu <= p1 || i === stops.length - 2) {
        const t = p1 > p0 ? Math.max(0, Math.min(1, (cu - p0) / (p1 - p0))) : 0;
        return mixRGB(parseHexRGB(c0), parseHexRGB(c1), t);
      }
    }
  }
  const cIn = parseHexRGB(palette.inner);
  const cMid = parseHexRGB(palette.mid);
  const cBase = parseHexRGB(palette.base);
  return u < 0.5 ? mixRGB(cIn, cMid, u * 2) : mixRGB(cMid, cBase, (u - 0.5) * 2);
}

/** Shared helper to render species-defining markings adapted to each artistic medium */
function drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, mode, isDark = false) {
  // 0. Botanical stripes/markings (Sunset Moth tiger-stripes, Kallima W-scalloped sash!)
  if (w.isDorsal && tpl.stripes && tpl.stripes.length > 0) {
    for (const st of tpl.stripes) {
      if (st.isHind !== w.isHind || st.pts.length < 3) continue;
      ctx.save();
      const projPts = st.pts.map((pt) => {
        const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
        return proj.project(lx, ly, lz);
      });
      ctx.beginPath();
      const n = projPts.length;
      if (st.crisp) {
        projPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      } else {
        ctx.moveTo((projPts[n - 1].sx + projPts[0].sx) * 0.5, (projPts[n - 1].sy + projPts[0].sy) * 0.5);
        for (let i = 0; i < n; i++) {
          const next = projPts[(i + 1) % n];
          ctx.quadraticCurveTo(projPts[i].sx, projPts[i].sy, (projPts[i].sx + next.sx) * 0.5, (projPts[i].sy + next.sy) * 0.5);
        }
      }
      ctx.closePath();
      if (mode === 'sumie') {
        // Authentic Chinese ink-wash (浓墨 / 石青 / 石绿 / 藤黄) — soft wet-on-wet bleed on Xuan paper
        const sumiePaper = isDark ? [46, 44, 40] : [244, 239, 228];
        const sumieInk = isDark ? [34, 32, 30] : [24, 21, 18];
        const temper = (hex) => {
          const c = parseHexRGB(hex);
          const lum = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
          if (lum < 48) {
            return rgbStr(mixRGB(sumieInk, [52, 48, 44], 0.28), 0.72);
          }
          // Desaturate neon hues into refined mineral pigment (石绿/石青/藤黄)
          const muted = mixRGB(c, [lum, lum, lum], 0.24);
          return rgbStr(mixRGB(muted, sumiePaper, 0.22), 0.78);
        };
        ctx.filter = `blur(${Math.max(1.2, 1.8 * scale).toFixed(1)}px)`;
        if (st.color2) {
          const sg = ctx.createLinearGradient(projPts[0].sx, projPts[0].sy, projPts[Math.floor(n / 2)].sx, projPts[Math.floor(n / 2)].sy);
          sg.addColorStop(0, temper(st.color));
          if (st.colorMid) sg.addColorStop(0.5, temper(st.colorMid));
          sg.addColorStop(1, temper(st.color2));
          ctx.fillStyle = sg;
        } else {
          ctx.fillStyle = temper(st.color);
        }
        ctx.globalAlpha = 0.68;
      } else {
        if (st.soft) {
          ctx.filter = `blur(${Math.max(0.7, 1.05 * scale).toFixed(1)}px)`;
        }
        if (st.color2) {
          const sg = ctx.createLinearGradient(projPts[0].sx, projPts[0].sy, projPts[Math.floor(n / 2)].sx, projPts[Math.floor(n / 2)].sy);
          sg.addColorStop(0, st.color);
          if (st.colorMid) sg.addColorStop(0.5, st.colorMid);
          sg.addColorStop(1, st.color2);
          ctx.fillStyle = sg;
        } else {
          ctx.fillStyle = st.color;
        }
        ctx.globalAlpha = mode === 'watercolor' ? 0.82 : (st.alpha ?? 0.96);
      }
      ctx.fill();

      // In Oil painting mode, paint thick impasto brushstrokes RIGHT INSIDE each stripe/band so it's NEVER a flat block!
      if (mode === 'oil') {
        ctx.clip();
        const art = w.isHind ? tpl.hindArt : tpl.foreArt;
        const baseC = parseHexRGB(st.colorMid || st.color);
        ctx.lineCap = 'round';
        for (const dab of art.oilDabs) {
          const [x0, y0, z0] = transformWingPoint(dab.p0, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
          const [x1, y1, z1] = transformWingPoint(dab.p1, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
          const p0 = proj.project(x0, y0, z0);
          const p1 = proj.project(x1, y1, z1);
          const lw = Math.max(1.6, dab.w * scale * 0.95);
          // Shadow ridge
          ctx.strokeStyle = rgbStr(shiftRGB(baseC, -42), 0.58);
          ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(p0.sx + 0.75, p0.sy + 0.85); ctx.lineTo(p1.sx + 0.75, p1.sy + 0.85); ctx.stroke();
          // Impasto dab
          ctx.strokeStyle = rgbStr(shiftRGB(baseC, dab.tone * 24), 0.88);
          ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.stroke();
          if (dab.hasHi) {
            ctx.strokeStyle = 'rgba(255, 250, 224, 0.36)';
            ctx.lineWidth = Math.max(0.65, lw * 0.28);
            ctx.beginPath(); ctx.moveTo(p0.sx - 0.45, p0.sy - 0.45); ctx.lineTo(p1.sx - 0.45, p1.sy - 0.45); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  // 1. Smoky / dark apex tip (ESSENTIAL for Glasswing Greta oto & Kallima's dark indigo apex!)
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
    if (mode === 'sumie') {
      ctx.fillStyle = '#1f1c18';
      ctx.globalAlpha = 0.72;
    } else if (mode === 'watercolor') {
      ctx.fillStyle = tpl.apexTip.color;
      ctx.globalAlpha = 0.78;
    } else {
      ctx.fillStyle = tpl.apexTip.color;
      ctx.globalAlpha = 0.92;
    }
    ctx.fill();
    ctx.restore();
  }

  // 2. Diagonal band (Kallima orange sash, Birdwing emerald stripe, Glasswing white oblique slash)
  if (w.isDorsal && tpl.dorsalBand && (tpl.dorsalBand.bothWings || !w.isHind)) {
    const bandPts = w.isHind && tpl.dorsalBand.hindPoints ? tpl.dorsalBand.hindPoints : tpl.dorsalBand.pts;
    if (bandPts && bandPts.length > 2) {
      ctx.save();
      const projPts = bandPts.map((pt) => {
        const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
        return proj.project(lx, ly, lz);
      });
      ctx.beginPath();
      const n = projPts.length;
      ctx.moveTo((projPts[n - 1].sx + projPts[0].sx) * 0.5, (projPts[n - 1].sy + projPts[0].sy) * 0.5);
      for (let i = 0; i < n; i++) {
        const next = projPts[(i + 1) % n];
        ctx.quadraticCurveTo(projPts[i].sx, projPts[i].sy, (projPts[i].sx + next.sx) * 0.5, (projPts[i].sy + next.sy) * 0.5);
      }
      ctx.closePath();
      // Smooth organic feathering when dorsalBand.soft is true (so Kallima's marigold sash is NEVER a stiff cutout!)
      const bg = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
      bg.addColorStop(0.0, `${tpl.dorsalBand.color}44`);
      bg.addColorStop(0.28, tpl.dorsalBand.color);
      bg.addColorStop(0.58, tpl.dorsalBand.highlight || tpl.dorsalBand.color);
      bg.addColorStop(0.88, tpl.dorsalBand.color);
      bg.addColorStop(1.0, `${tpl.dorsalBand.color}44`);
      if (tpl.dorsalBand.soft) {
        ctx.filter = `blur(${Math.max(1.2, 2.0 * scale).toFixed(1)}px)`;
      }
      ctx.fillStyle = bg;
      ctx.globalAlpha = mode === 'sumie' ? (tpl.dorsalBand.color === '#ffffff' ? 0.88 : 0.62) : (mode === 'watercolor' ? 0.88 : 0.94);
      ctx.fill();
      ctx.restore();
    }
  }

  // Soft patches (Helena cream-gold wing patches & Sunset Moth emerald/turquoise/gold/crimson scale bands!)
  if (w.isDorsal && tpl.softPatches && tpl.softPatches.length > 0) {
    for (const sp of tpl.softPatches) {
      if (sp.isHind !== w.isHind) continue;
      const [lx, ly, lz] = transformWingPoint(sp.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      const rx = Math.max(1.2, (sp.rx || 3.0) * scale);
      const ry = Math.max(1.2, (sp.ry || 2.2) * scale);
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate((sp.rot || 0) * (w.side < 0 ? -1 : 1));
      ctx.scale(1, ry / rx);
      const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      if (mode === 'sumie') {
        // Keep real mineral hue (emerald/gold/crimson on Sunset Moth, ivory on Helena!)
        const cRGB = parseHexRGB(sp.color || '#fff6cc');
        pg.addColorStop(0, rgbStr(mixRGB(cRGB, [250, 246, 236], 0.25), 0.78));
        pg.addColorStop(0.65, rgbStr(cRGB, 0.45));
        pg.addColorStop(1, rgbStr(cRGB, 0));
      } else {
        pg.addColorStop(0, sp.core || '#ffffff');
        pg.addColorStop(0.55, sp.color || '#fff6cc');
        pg.addColorStop(1, `${sp.color || '#fff6cc'}00`);
        ctx.globalAlpha = mode === 'watercolor' ? 0.82 : (sp.alpha ?? 0.92);
      }
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Hindwing blush (Rose Phantom Pireta)
  if (w.isDorsal && w.isHind && tpl.hindBlush) {
    const hb = tpl.hindBlush;
    const [lx, ly, lz] = transformWingPoint(hb.pt, w.side, w.phase, pose.amp, pose.mid, physics, true);
    const p = proj.project(lx, ly, lz);
    const rad = hb.r * scale;
    ctx.save();
    if (mode === 'manga') {
      ctx.fillStyle = hb.inner || hb.color;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad * 0.78, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bg = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, rad);
      bg.addColorStop(0, hb.inner || hb.color);
      bg.addColorStop(0.55, hb.color);
      bg.addColorStop(1, `${hb.color}00`);
      ctx.globalAlpha = mode === 'sumie' ? 0.56 : 0.82;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Multi-ring peacock eyespots (Aglais io) across all art styles
  if (w.isDorsal && tpl.peacockEyes && tpl.peacockEyes.length > 0) {
    for (const eye of tpl.peacockEyes) {
      if (eye.isFore !== !w.isHind) continue;
      const [lx, ly, lz] = transformWingPoint(eye.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      const radii = [1.0, 0.76, 0.54, 0.34, 0.16];
      ctx.save();
      if (mode === 'sumie') {
        // Ink-wash peacock eye: soft Xuan-paper 飞白 halo -> diffused 焦墨 ink ring -> mineral 花青/石青 wash
        const outerR = Math.max(2.0, eye.r * scale);
        const halo = ctx.createRadialGradient(p.sx, p.sy, outerR * 0.25, p.sx, p.sy, outerR * 1.08);
        halo.addColorStop(0, isDark ? 'rgba(232, 224, 206, 0.58)' : 'rgba(248, 243, 232, 0.84)');
        halo.addColorStop(0.72, isDark ? 'rgba(220, 212, 194, 0.34)' : 'rgba(244, 238, 224, 0.55)');
        halo.addColorStop(1, 'rgba(244, 238, 224, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, outerR * 1.08, 0, Math.PI * 2); ctx.fill();

        const inkRing = ctx.createRadialGradient(p.sx, p.sy, outerR * 0.15, p.sx, p.sy, outerR * 0.78);
        inkRing.addColorStop(0, 'rgba(24, 22, 20, 0.82)');
        inkRing.addColorStop(0.68, 'rgba(38, 34, 32, 0.64)');
        inkRing.addColorStop(1, 'rgba(38, 34, 32, 0)');
        ctx.fillStyle = inkRing;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, outerR * 0.78, 0, Math.PI * 2); ctx.fill();

        const blueWash = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, outerR * 0.48);
        blueWash.addColorStop(0, 'rgba(72, 118, 168, 0.86)');
        blueWash.addColorStop(0.62, 'rgba(54, 92, 138, 0.56)');
        blueWash.addColorStop(1, 'rgba(54, 92, 138, 0)');
        ctx.fillStyle = blueWash;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, outerR * 0.48, 0, Math.PI * 2); ctx.fill();

        const glintR = Math.max(0.5, eye.r * 0.18 * scale);
        ctx.fillStyle = 'rgba(245, 242, 232, 0.72)';
        ctx.beginPath();
        ctx.arc(p.sx - glintR * 0.45 * w.side, p.sy - glintR * 0.35, glintR * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (mode === 'watercolor') {
          ctx.globalAlpha = 0.84;
          ctx.filter = `blur(${Math.max(0.4, 0.65 * scale).toFixed(1)}px)`;
        }
        eye.rings.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, Math.max(0.6, eye.r * (radii[i] ?? 0.16) * scale), 0, Math.PI * 2);
          ctx.fill();
        });
        const glintR = Math.max(0.5, eye.r * 0.22 * scale);
        ctx.fillStyle = 'rgba(215, 240, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(p.sx - glintR * 0.45 * w.side, p.sy - glintR * 0.35, glintR * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Pearls / spots (Euploea stars, Monarch border dots, Birdwing black spots, Kallima white dots)
  if (w.isDorsal && ((!w.isHind && tpl.forePearls.length > 0) || (w.isHind && tpl.hindPearls.length > 0))) {
    const pts = w.isHind ? tpl.hindPearls : tpl.forePearls;
    const col = w.isHind
      ? (species.dorsal.hindPearlColor || species.dorsal.pearlColor || '#ffffff')
      : (species.dorsal.pearlColor || '#ffffff');
    const r = Math.max(0.85, (w.isHind ? (species.dorsal.hindPearlRadius || 1.35) : (species.dorsal.pearlRadius || 1.25)) * scale);
    ctx.save();
    ctx.fillStyle = mode === 'sumie' ? 'rgba(250, 246, 236, 0.85)' : col;
    ctx.globalAlpha = mode === 'watercolor' ? 0.72 : 0.92;
    for (const pt of pts) {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Ocelli (Luna moon spots, Pireta tiny eyespot)
  const oc = w.isDorsal
    ? (w.isHind ? tpl.hindOcellus : (tpl.dorsalOcellus && tpl.dorsalOcellus.isFore ? tpl.dorsalOcellus : null))
    : null;
  if (oc) {
    const [lx, ly, lz] = transformWingPoint(oc.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const p = proj.project(lx, ly, lz);
    ctx.save();
    ctx.fillStyle = mode === 'sumie' ? '#1c1a18' : oc.outer;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, oc.r * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = oc.inner;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, oc.r * 0.48 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Dried-leaf midrib & lateral veins (ventral Kallima when folded, or dorsal for double-sided Autumn Leaf Kallima!)
  const activeMidrib = w.isDorsal ? tpl.dorsalLeafMidrib : tpl.leafMidrib;
  if (activeMidrib) {
    const midLine = w.isHind ? activeMidrib.hind : activeMidrib.fore;
    const laterals = w.isHind ? activeMidrib.lateralHind : activeMidrib.lateralFore;
    ctx.save();
    ctx.strokeStyle = mode === 'sumie' ? 'rgba(24,20,16,0.85)' : 'rgba(54,32,14,0.84)';
    ctx.lineWidth = Math.max(1.1, 1.75 * scale * 0.75);
    ctx.lineCap = 'round';
    ctx.beginPath();
    midLine.forEach((pt, idx) => {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.stroke();

    ctx.strokeStyle = mode === 'sumie' ? 'rgba(32,26,20,0.52)' : 'rgba(56,34,16,0.54)';
    ctx.lineWidth = Math.max(0.6, 0.9 * scale * 0.75);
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
    ctx.restore();
  }
}

// ----------------------------------------------------------------------------
// 1. 中国水墨画 (Chinese Ink Wash / 泼墨留白 + 多色矿彩点染 + 焦墨枯笔运笔)
// ----------------------------------------------------------------------------
function drawSumieWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark) {
  const art = w.isHind ? tpl.hindArt : tpl.foreArt;
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;
  const inkDark = isDark ? [232, 226, 214] : [22, 20, 18];
  const inkMid = isDark ? [156, 150, 140] : [86, 82, 76];
  const paperMist = isDark ? [44, 42, 38] : [250, 246, 236];

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  // Subtle Xuan-paper luminous mist base (飞白留白)
  ctx.fillStyle = rgbStr(paperMist, isGlass ? 0.22 : 0.45);
  ctx.fill(wingPath);

  // Multi-stop mineral ink wash (青绿/朱砂/藤黄点染 — preserves Sunset Moth's rainbow soul!)
  if (!isGlass && Array.isArray(activeStops) && activeStops.length >= 3) {
    const mg = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
    for (const [stopPos, stopCol] of activeStops) {
      const rgb = parseHexRGB(stopCol);
      // Softly harmonize into mineral Chinese painting tones while keeping vivid hue identity
      const lum = (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114);
      const isNearBlack = lum < 45;
      const mineral = isNearBlack
        ? mixRGB(inkDark, inkMid, 0.25)
        : mixRGB(rgb, paperMist, 0.18);
      mg.addColorStop(stopPos, rgbStr(mineral, isNearBlack ? 0.58 : 0.72));
    }
    ctx.fillStyle = mg;
    ctx.fill(wingPath);
  }

  // Organic layered ink-wash puddles (泼墨团块 + 飞白)
  for (const pud of art.inkPuddles) {
    if (isGlass && pud.kind === 'dark') continue;
    const [lx, ly, lz] = transformWingPoint(pud.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const p = proj.project(lx, ly, lz);
    const rad = Math.max(6, pud.r * scale);
    const g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, rad);
    if (pud.kind === 'dark') {
      g.addColorStop(0, rgbStr(inkDark, 0.52));
      g.addColorStop(0.6, rgbStr(inkMid, 0.24));
      g.addColorStop(1, rgbStr(inkMid, 0));
    } else if (pud.kind === 'mid') {
      const colMid = sampleWingColorRGB(species, w.isHind, w.isDorsal, 0.52);
      g.addColorStop(0, rgbStr(mixRGB(colMid, inkMid, 0.3), isGlass ? 0.22 : 0.44));
      g.addColorStop(1, rgbStr(inkMid, 0));
    } else if (pud.kind === 'mineral') {
      const colMin = sampleWingColorRGB(species, w.isHind, w.isDorsal, 0.35);
      g.addColorStop(0, rgbStr(mixRGB(colMin, paperMist, 0.12), isGlass ? 0.28 : 0.48));
      g.addColorStop(1, rgbStr(colMin, 0));
    } else {
      g.addColorStop(0, rgbStr(paperMist, 0.68));
      g.addColorStop(1, rgbStr(paperMist, 0));
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'sumie', isDark);

  // Expressive tapered ink veins (焦墨勾筋)
  ctx.lineCap = 'round';
  for (const vein of w.veins) {
    for (let i = 0; i < vein.length - 1; i++) {
      const [x0, y0, z0] = transformWingPoint(vein[i], w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const [x1, y1, z1] = transformWingPoint(vein[i + 1], w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p0 = proj.project(x0, y0, z0);
      const p1 = proj.project(x1, y1, z1);
      ctx.strokeStyle = rgbStr(inkDark, 0.55 - i * 0.14);
      ctx.lineWidth = Math.max(0.5, (1.25 - i * 0.35) * scale);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
  }

  // Expressive ink splatter dots (点苔飞墨)
  ctx.fillStyle = rgbStr(inkDark, 0.65);
  for (const d of art.inkDots) {
    const [lx, ly, lz] = transformWingPoint(d.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const p = proj.project(lx, ly, lz);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, Math.max(0.6, d.r * scale * 0.72), 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasswing / species border rim inside Sumi-e (preserves Greta oto's copper hind rim!)
  if (isGlass && w.isDorsal) {
    const gRim = (w.isHind && palette.hindBorderBand) ? palette.hindBorderBand : palette.borderBand;
    if (gRim) {
      ctx.strokeStyle = gRim;
      ctx.globalAlpha = 0.82;
      ctx.lineWidth = Math.max(1.5, (species.dorsal.borderWidth || 2.2) * scale * 1.25);
      ctx.stroke(wingPath);
    }
  }

  ctx.restore(); // end clip

  // Calligraphic variable-width dry-brush contour (粗细顿笔 + 枯笔飞白!)
  // On dark mode, use delicate moonlit silver-ink hairlines instead of thick white chalk!
  const n = w.projected.length;
  ctx.lineCap = 'round';
  const strokeRGB = isDark ? [196, 202, 214] : inkDark;
  for (let i = 0; i < n; i++) {
    const frac = i / n;
    if (frac > 0.42 && frac < 0.88 && i % 5 === 2) continue;
    const p0 = w.projected[i];
    const p1 = w.projected[(i + 1) % n];
    const pressure = frac < 0.28 ? (1.0 - frac * 0.6) : (0.42 + 0.28 * Math.sin(frac * Math.PI * 3));
    ctx.strokeStyle = rgbStr(strokeRGB, isDark ? (0.36 + pressure * 0.34) : Math.min(0.94, 0.52 + pressure * 0.44));
    ctx.lineWidth = isDark
      ? Math.max(0.45, (0.38 + pressure * 0.78) * scale)
      : Math.max(0.7, (0.65 + pressure * 1.85) * scale);
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
  }
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 2. 透明水彩画 (Botanical Watercolor / 宣纸亮底 + 清透叠色 + 水痕积色边)
// ----------------------------------------------------------------------------
function drawWatercolorWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark) {
  const art = w.isHind ? tpl.hindArt : tpl.foreArt;
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  // 1. Warm luminous cotton-paper under-wash INSIDE the wing silhouette!
  // Crucial on dark mode so translucent watercolor pigments glow like real paint on white paper!
  ctx.fillStyle = isGlass
    ? (isDark ? 'rgba(250, 248, 244, 0.16)' : 'rgba(255, 253, 248, 0.20)')
    : (isDark ? 'rgba(252, 248, 240, 0.82)' : 'rgba(255, 252, 246, 0.68)');
  ctx.fill(wingPath);

  // 2. Clean translucent watercolor pigment wash (preserves Sunset Moth & Kallima cleanly without mud!)
  if (!isGlass) {
    const wg = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
    if (Array.isArray(activeStops) && activeStops.length >= 2) {
      for (const [stopPos, stopCol] of activeStops) {
        const rgb = parseHexRGB(stopCol);
        wg.addColorStop(stopPos, rgbStr(rgb, 0.76));
      }
    } else {
      wg.addColorStop(0, rgbStr(parseHexRGB(palette.inner), 0.62));
      wg.addColorStop(0.55, rgbStr(parseHexRGB(palette.mid), 0.76));
      wg.addColorStop(1, rgbStr(parseHexRGB(palette.base), 0.84));
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = wg;
    ctx.fill(wingPath);
    ctx.restore();

    // Gentle organic wet-on-wet watercolor blooms (subtle so bright colors NEVER turn muddy!)
    const bloomUs = [0.22, 0.50, 0.78];
    for (let idx = 0; idx < 3; idx++) {
      const b = art.wcBlooms[idx];
      if (!b) continue;
      const [lx, ly, lz] = transformWingPoint(b.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      const rad = Math.max(7, b.r * scale * 0.85);
      const colRGB = sampleWingColorRGB(species, w.isHind, w.isDorsal, bloomUs[idx]);
      const g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, rad);
      g.addColorStop(0, rgbStr(colRGB, 0.22));
      g.addColorStop(0.75, rgbStr(colRGB, 0.14));
      g.addColorStop(1, rgbStr(colRGB, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Glasswing / Pireta: airy wet sky-aqua & pearl watercolor glaze (distinct from Oil!)
    const gWash = ctx.createRadialGradient(w.rootP.sx, w.rootP.sy, 0, w.tipP.sx, w.tipP.sy, 36 * scale);
    gWash.addColorStop(0, isDark ? 'rgba(210, 240, 255, 0.24)' : 'rgba(180, 226, 248, 0.30)');
    gWash.addColorStop(0.65, isDark ? 'rgba(235, 246, 255, 0.14)' : 'rgba(218, 240, 252, 0.16)');
    gWash.addColorStop(1, 'rgba(255, 244, 232, 0.08)');
    ctx.fillStyle = gWash;
    ctx.fill(wingPath);
  }

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'watercolor');

  // Delicate translucent watercolor veins (clearer on glasswing!)
  const rimRGB = parseHexRGB(species.accent || palette.base);
  ctx.strokeStyle = isGlass ? 'rgba(56, 36, 26, 0.56)' : rgbStr(rimRGB, 0.26);
  ctx.lineWidth = Math.max(0.55, (isGlass ? 0.92 : 0.72) * scale);
  ctx.lineCap = 'round';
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

  // Iconic watercolor pigment-pooling wet inner rim (preserves Greta oto's copper & dark border!)
  const poolHex = (w.isDorsal && w.isHind && palette.hindBorderBand)
    ? palette.hindBorderBand
    : (isGlass && palette.borderBand ? palette.borderBand : null);
  const poolCol = poolHex ? parseHexRGB(poolHex) : rimRGB;
  ctx.strokeStyle = rgbStr(poolCol, isGlass ? 0.88 : 0.62);
  ctx.lineWidth = Math.max(1.5, (isGlass ? (species.dorsal.borderWidth || 2.4) * 1.3 : 2.2) * scale);
  ctx.stroke(wingPath);

  ctx.restore(); // end clip

  // Soft watercolor edge bloom
  ctx.strokeStyle = rgbStr(poolCol, isDark ? 0.45 : 0.28);
  ctx.lineWidth = Math.max(0.7, 1.0 * scale);
  ctx.stroke(wingPath);
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 3. 印象派油画 (Impasto Oil Painting / 30+ 真实厚涂立体笔触!)
// ----------------------------------------------------------------------------
function drawOilWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale) {
  const art = w.isHind ? tpl.hindArt : tpl.foreArt;
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  // Warm rich oil underpainting (for Glasswing, a luminous warm cream-celadon oil canvas glaze!)
  const underRGB = isGlass ? [232, 224, 206] : sampleWingColorRGB(species, w.isHind, w.isDorsal, 0.55);
  ctx.fillStyle = rgbStr(shiftRGB(underRGB, -14), isGlass ? 0.52 : 0.94);
  ctx.fill(wingPath);

  // Individual 3D-projected directional Van Gogh impasto brushstrokes!
  ctx.lineCap = 'round';
  for (const dab of art.oilDabs) {
    const [x0, y0, z0] = transformWingPoint(dab.p0, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const [x1, y1, z1] = transformWingPoint(dab.p1, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const p0 = proj.project(x0, y0, z0);
    const p1 = proj.project(x1, y1, z1);

    const baseRGB = isGlass
      ? mixRGB([246, 238, 220], [182, 212, 228], dab.u)
      : sampleWingColorRGB(species, w.isHind, w.isDorsal, dab.u);
    const dabRGB = shiftRGB(baseRGB, dab.tone * 24);
    const lw = Math.max(1.9, dab.w * scale * 1.05);

    // 1. Thick paint shadow ridge underneath for real impasto 3D relief
    ctx.strokeStyle = rgbStr(shiftRGB(dabRGB, -48), isGlass ? 0.42 : 0.68);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(p0.sx + 0.9, p0.sy + 1.0);
    ctx.lineTo(p1.sx + 0.9, p1.sy + 1.0);
    ctx.stroke();

    // 2. Main buttery pigment brushstroke
    ctx.strokeStyle = rgbStr(dabRGB, isGlass ? 0.72 : 0.95);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();

    // 3. Creamy specular highlight ridge along top of brush dab
    if (dab.hasHi) {
      ctx.strokeStyle = 'rgba(255, 250, 226, 0.42)';
      ctx.lineWidth = Math.max(0.75, lw * 0.3);
      ctx.beginPath();
      ctx.moveTo(p0.sx - 0.55, p0.sy - 0.55);
      ctx.lineTo(p1.sx - 0.55, p1.sy - 0.55);
      ctx.stroke();
    }
  }

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'oil');

  // Subtle impasto glaze dabs over markings so Kallima's orange sash feels painted INTO the oil!
  if (w.isDorsal && !w.isHind && tpl.dorsalBand) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < art.oilDabs.length; i += 3) {
      const dab = art.oilDabs[i];
      if (dab.u < 0.35 || dab.u > 0.85) continue;
      const [x0, y0, z0] = transformWingPoint(dab.p0, w.side, w.phase, pose.amp, pose.mid, physics, false);
      const [x1, y1, z1] = transformWingPoint(dab.p1, w.side, w.phase, pose.amp, pose.mid, physics, false);
      const p0 = proj.project(x0, y0, z0);
      const p1 = proj.project(x1, y1, z1);
      ctx.strokeStyle = 'rgba(255, 246, 212, 0.6)';
      ctx.lineWidth = Math.max(1.2, dab.w * scale * 0.55);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Preserve branching veins on Glasswing in Oil painting too!
  if (isGlass) {
    ctx.strokeStyle = 'rgba(42, 28, 20, 0.72)';
    ctx.lineWidth = Math.max(0.85, 1.15 * scale);
    ctx.lineCap = 'round';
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
  }

  // Painterly dark-pigment edge rim
  const edgeCol = (w.isDorsal && w.isHind && palette.hindBorderBand) ? palette.hindBorderBand : (palette.borderBand || palette.edge);
  if (edgeCol) {
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = Math.max(1.8, (species.dorsal.borderWidth || 2.2) * scale * 1.25);
    ctx.globalAlpha = 0.78;
    ctx.stroke(wingPath);
  }

  ctx.restore(); // end clip
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 4. 软萌贴纸风 (Die-Cut Vinyl Sticker / 丝滑自然渐变 + 奶油哑光 + 温柔细可可描边!)
// ----------------------------------------------------------------------------
function drawStickerWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale) {
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;

  // Lift harsh blacks into warm soft cocoa-charcoal & soften tones into creamy matte sticker ink
  function softStickerRGB(hex) {
    const rgb = parseHexRGB(hex);
    const lum = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
    if (lum < 45) return [54, 48, 56];
    return mixRGB(rgb, [255, 250, 244], 0.18);
  }

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  // ALWAYS smooth natural gradient (ZERO stair-step bars!)
  const grad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
  if (Array.isArray(activeStops) && activeStops.length >= 2) {
    for (const [stopPos, stopCol] of activeStops) {
      grad.addColorStop(stopPos, rgbStr(softStickerRGB(stopCol), isGlass ? 0.32 : 1.0));
    }
  } else {
    grad.addColorStop(0, rgbStr(softStickerRGB(palette.inner), isGlass ? 0.28 : 1.0));
    grad.addColorStop(0.52, rgbStr(softStickerRGB(palette.mid), isGlass ? 0.34 : 1.0));
    grad.addColorStop(1, rgbStr(softStickerRGB(palette.base), isGlass ? 0.42 : 1.0));
  }
  ctx.fillStyle = grad;
  ctx.fill(wingPath);

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'sticker');

  // ONLY draw colored accent borderBand (e.g. Birdwing emerald #35c74e, Glasswing copper #b84e14)
  // NEVER draw heavy dark/black borderBand on Sticker so it stays soft & cute!
  const activeRim = (w.isDorsal && w.isHind && palette.hindBorderBand) ? palette.hindBorderBand : palette.borderBand;
  if (activeRim) {
    const rRGB = parseHexRGB(activeRim);
    const lum = rRGB[0] * 0.299 + rRGB[1] * 0.587 + rRGB[2] * 0.114;
    if (lum > 55 || isGlass) {
      ctx.strokeStyle = rgbStr(softStickerRGB(activeRim), 0.94);
      ctx.lineWidth = Math.max(1.6, (species.dorsal.borderWidth || 2.2) * scale * 1.25);
      ctx.stroke(wingPath);
    }
  }

  if (isGlass) {
    ctx.strokeStyle = 'rgba(72, 54, 46, 0.58)';
    ctx.lineWidth = Math.max(0.7, 0.95 * scale);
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
  }

  ctx.restore(); // end clip

  // Gentle, thin, warm cocoa-brown outline (never heavy chunky black!)
  ctx.strokeStyle = '#4a3b36';
  ctx.lineWidth = Math.max(1.05, 1.38 * scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(wingPath);
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 5. 吴冠中 · 点线面写意 (A: 淡彩留白写意 / B: 纯白宣纸 + 蝴蝶特征彩点分布!)
// ----------------------------------------------------------------------------
function drawWuGuanzhongWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark, pureDotsMode = false) {
  const art = w.isHind ? tpl.hindArt : tpl.foreArt;
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;
  const inkCol = isDark ? '#e6dfd0' : '#1b1a18';
  const paperCol = isDark ? '#1c1f29' : '#f9f6ee';
  const spAccent = species.swatch || species.accent || '#2c72d6';
  const wuPalette = [spAccent, '#e23d28', '#f2c629', '#2bb568'];

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  // 1. Generous airy rice-paper white space (大面积留白!)
  ctx.fillStyle = paperCol;
  ctx.globalAlpha = isGlass ? 0.32 : 0.94;
  ctx.fill(wingPath);

  if (!pureDotsMode) {
    // Direction A: Translucent color-field wash preserving butterfly's identity
    if (!isGlass) {
      const washGrad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
      if (Array.isArray(activeStops) && activeStops.length >= 2) {
        washGrad.addColorStop(0.0, rgbStr(parseHexRGB(activeStops[0][1]), 0.08));
        for (const [stopPos, stopCol] of activeStops) {
          washGrad.addColorStop(Math.min(1, Math.max(0.18, stopPos)), rgbStr(parseHexRGB(stopCol), 0.44));
        }
      } else {
        washGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
        washGrad.addColorStop(0.45, rgbStr(parseHexRGB(palette.mid), 0.38));
        washGrad.addColorStop(1.0, rgbStr(parseHexRGB(palette.base), 0.52));
      }
      ctx.fillStyle = washGrad;
      ctx.fill(wingPath);
    }
    drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'watercolor');
  }

  // 2. Fluid, sweeping S-curved dancing ink lines (飘逸柔韧的曲线墨线!)
  ctx.strokeStyle = inkCol;
  ctx.lineCap = 'round';
  for (let vi = 0; vi < w.veins.length; vi++) {
    const pts = w.veins[vi].map((pt) => {
      const [lx, ly, lz] = transformWingPoint(pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      return proj.project(lx, ly, lz);
    });
    if (pts.length < 2) continue;
    ctx.lineWidth = Math.max(0.55, (vi === 0 ? 1.25 : 0.72) * scale);
    ctx.globalAlpha = vi === 0 ? 0.88 : 0.62;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    if (pts.length === 3) {
      const bow = (vi % 2 === 0 ? 1 : -1) * 3.2 * scale * w.side;
      ctx.quadraticCurveTo(pts[1].sx + bow, pts[1].sy - bow * 0.6, pts[2].sx, pts[2].sy);
    } else {
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
    }
    ctx.stroke();
  }

  if (pureDotsMode) {
    // Direction B: Pure airy rice-paper + dancing ink lines + curated species-signature dots!
    // Build a clean, luminous 3-4 color signature palette per species (no muddy gray / invisible black on dark!)
    const sigHexes = [];
    if (Array.isArray(species.pollen) && species.pollen.length > 0) {
      for (const h of species.pollen) {
        if (typeof h === 'string' && h.startsWith('#')) {
          const rgb = parseHexRGB(h);
          const lum = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
          // Skip near-white on light paper or near-black on dark paper so every dot reads cleanly!
          if (!isDark && lum > 240) continue;
          if (isDark && lum < 45) continue;
          sigHexes.push(h);
        }
      }
    }
    if (sigHexes.length === 0) sigHexes.push(spAccent, '#e23d28', '#f2c629');

    // Only 9–11 curated, organically placed dots with varied poetic sizes (never cluttered, never uniform rows!)
    for (let i = 0; i < art.wuPureDots.length; i++) {
      const d = art.wuPureDots[i];
      const [lx, ly, lz] = transformWingPoint(d.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      // Sample species' real local color if vivid; otherwise use curated species signature pigment
      let rgb = sampleWingColorRGB(species, w.isHind, w.isDorsal, d.u);
      const lum = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
      if (isGlass || (isDark && lum < 55) || (!isDark && lum > 225) || i % 3 === 0) {
        rgb = parseHexRGB(sigHexes[i % sigHexes.length]);
      }
      ctx.fillStyle = rgbStr(rgb, 0.90);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(0.85, d.r * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Direction A: Sparing high-saturation dancing accent dots
    for (let i = 0; i < Math.min(8, art.wuDots.length); i++) {
      const d = art.wuDots[i];
      const [lx, ly, lz] = transformWingPoint(d.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
      const p = proj.project(lx, ly, lz);
      ctx.fillStyle = wuPalette[d.colIdx];
      ctx.globalAlpha = 0.90;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(0.85, d.r * scale * 0.88), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore(); // end clip

  // Fluid, expressive thin calligraphic contour with airy breathing gaps
  const n = w.projected.length;
  ctx.strokeStyle = inkCol;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    if (i % 6 === 2) continue;
    const p0 = w.projected[i];
    const p1 = w.projected[(i + 1) % n];
    const wave = 0.5 + 0.5 * Math.sin((i / n) * Math.PI * 3);
    ctx.globalAlpha = 0.48 + wave * 0.45;
    ctx.lineWidth = Math.max(0.45, (0.45 + wave * 0.95) * scale);
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
  }
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 6. 克林姆特 · 黄金装饰派 (丝绒宝石底 + 金箔马赛克与漩涡 + 流动渐变鎏金细边!)
// ----------------------------------------------------------------------------
function drawKlimtWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark) {
  const art = w.isHind ? tpl.hindArt : tpl.foreArt;
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  const grad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
  if (Array.isArray(activeStops) && activeStops.length >= 2) {
    for (const [stopPos, stopCol] of activeStops) {
      grad.addColorStop(stopPos, rgbStr(mixRGB(parseHexRGB(stopCol), [212, 168, 68], 0.14), isGlass ? 0.34 : 0.96));
    }
  } else {
    grad.addColorStop(0, rgbStr(mixRGB(parseHexRGB(palette.inner), [235, 198, 102], 0.18), isGlass ? 0.28 : 0.95));
    grad.addColorStop(0.55, rgbStr(parseHexRGB(palette.mid), isGlass ? 0.34 : 0.96));
    grad.addColorStop(1, rgbStr(parseHexRGB(palette.base), isGlass ? 0.42 : 0.98));
  }
  ctx.fillStyle = grad;
  ctx.fill(wingPath);

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'oil');

  // Iconic Klimt golden mosaic tiles & concentric spirals
  const glint = 0.65 + 0.35 * Math.max(0, Math.cos(w.midTheta - 0.3));
  for (let i = 0; i < art.klimtTiles.length; i++) {
    const t = art.klimtTiles[i];
    const [lx, ly, lz] = transformWingPoint(t.pt, w.side, w.phase, pose.amp, pose.mid, physics, w.isHind);
    const p = proj.project(lx, ly, lz);
    const sz = Math.max(1.2, t.sz * scale);
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(t.rot * w.side);
    if (t.kind === 'spiral') {
      ctx.strokeStyle = `rgba(255, 228, 132, ${(0.88 * glint).toFixed(2)})`;
      ctx.lineWidth = Math.max(0.65, 0.9 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.95, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = i % 2 === 0 ? '#241b12' : '#fff3bd';
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = i % 2 === 0
        ? `rgba(242, 198, 86, ${(0.88 * glint).toFixed(2)})`
        : `rgba(255, 232, 148, ${(0.78 * glint).toFixed(2)})`;
      ctx.fillRect(-sz * 0.65, -sz * 0.45, sz * 1.3, sz * 0.9);
      ctx.strokeStyle = 'rgba(72, 48, 14, 0.45)';
      ctx.lineWidth = Math.max(0.35, 0.48 * scale);
      ctx.strokeRect(-sz * 0.65, -sz * 0.45, sz * 1.3, sz * 0.9);
    }
    ctx.restore();
  }

  ctx.restore(); // end clip

  // Flowing, tapered metallic gold-leaf contour (流动变细鎏金边，不再死板生硬!)
  const goldRim = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
  goldRim.addColorStop(0.0, 'rgba(180, 132, 42, 0.45)');
  goldRim.addColorStop(0.45, isDark ? '#ffe494' : '#e0ad38');
  goldRim.addColorStop(0.85, '#b88622');
  goldRim.addColorStop(1.0, '#fff2bd');
  const n = w.projected.length;
  ctx.strokeStyle = goldRim;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const frac = i / n;
    const p0 = w.projected[i];
    const p1 = w.projected[(i + 1) % n];
    const taper = 0.55 + 0.75 * Math.sin(frac * Math.PI);
    ctx.lineWidth = Math.max(0.55, taper * 1.25 * scale);
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
  }
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 7. 传统木版年画 (杨柳青擦色晕染 + 保留黑漆浓墨与玻璃翅特征 + 朱砂泥金滚边!)
// ----------------------------------------------------------------------------
function drawNianhuaWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark) {
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;

  // Preserve deep lacquer black (for Sunset Moth / Birdwing) while warming mid/bright folk colors!
  function nianhuaRGB(hex) {
    const rgb = parseHexRGB(hex);
    const lum = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
    if (lum < 38) return [28, 22, 20];
    return mixRGB(rgb, [248, 204, 86], 0.12);
  }

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  if (!isGlass) {
    ctx.fillStyle = '#fcf4de';
    ctx.globalAlpha = 0.96;
    ctx.fill(wingPath);

    const grad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
    if (Array.isArray(activeStops) && activeStops.length >= 2) {
      for (const [stopPos, stopCol] of activeStops) {
        grad.addColorStop(stopPos, rgbStr(nianhuaRGB(stopCol), 0.96));
      }
    } else {
      grad.addColorStop(0, '#fff4cf');
      grad.addColorStop(0.45, rgbStr(nianhuaRGB(palette.mid), 0.96));
      grad.addColorStop(1, rgbStr(nianhuaRGB(palette.base), 0.96));
    }
    ctx.fillStyle = grad;
    ctx.fill(wingPath);
  } else {
    // Glasswing / Pireta: translucent warm rice-paper mist so glass panes stay unmistakable!
    ctx.fillStyle = isDark ? 'rgba(252, 244, 222, 0.18)' : 'rgba(252, 244, 222, 0.28)';
    ctx.fill(wingPath);
  }

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'sticker');

  // Preserve Glasswing copper/dark border OR draw classic vermilion-gold trim on opaque wings
  if (isGlass) {
    const gRim = (w.isDorsal && w.isHind && palette.hindBorderBand) ? palette.hindBorderBand : palette.borderBand;
    if (gRim) {
      ctx.strokeStyle = gRim;
      ctx.lineWidth = Math.max(1.8, (species.dorsal.borderWidth || 2.4) * scale * 1.35);
      ctx.stroke(wingPath);
    }
    ctx.strokeStyle = '#f2c64b';
    ctx.lineWidth = Math.max(0.65, 0.9 * scale);
    ctx.setLineDash([2.2 * scale, 2.0 * scale]);
    ctx.stroke(wingPath);
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = '#cf3527';
    ctx.lineWidth = Math.max(1.8, 2.4 * scale);
    ctx.stroke(wingPath);
    ctx.strokeStyle = '#f7cf54';
    ctx.lineWidth = Math.max(0.75, 1.05 * scale);
    ctx.setLineDash([2.4 * scale, 2.1 * scale]);
    ctx.stroke(wingPath);
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = '#1f1612';
  ctx.lineWidth = Math.max(0.85, 1.15 * scale);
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

  ctx.restore(); // end clip

  // Species-harmonized luminous outline in dark mode (instead of hardcoded gold for every butterfly!)
  const darkContour = rgbStr(mixRGB(parseHexRGB(species.swatch || species.accent || '#f2d9a2'), [255, 248, 238], 0.48), 0.85);
  ctx.strokeStyle = isDark ? darkContour : '#1f1612';
  ctx.lineWidth = Math.max(1.15, 1.55 * scale);
  ctx.lineJoin = 'round';
  ctx.stroke(wingPath);
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 8. 上美厂早期动画 (《九色鹿》/《大闹天宫》— 复古暖胶片工笔重彩 + 保留漆黑与玻璃翅!)
// ----------------------------------------------------------------------------
function drawShangmeiWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark) {
  const isGlass = species.dorsal.translucency < 0.35;
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;

  // Classic Shanghai Animation Film Studio warm nostalgic film mineral tones — preserving deep lacquer blacks!
  function shangmeiRGB(hex) {
    const rgb = parseHexRGB(hex);
    const lum = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
    if (lum < 38) return [30, 24, 20];
    return mixRGB(rgb, [224, 190, 132], 0.20);
  }

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  if (!isGlass) {
    const grad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
    if (Array.isArray(activeStops) && activeStops.length >= 2) {
      for (const [stopPos, stopCol] of activeStops) {
        grad.addColorStop(stopPos, rgbStr(shangmeiRGB(stopCol), 0.96));
      }
    } else {
      grad.addColorStop(0, rgbStr(mixRGB(shangmeiRGB(palette.inner), [245, 224, 178], 0.22), 0.95));
      grad.addColorStop(0.55, rgbStr(shangmeiRGB(palette.mid), 0.96));
      grad.addColorStop(1, rgbStr(shangmeiRGB(palette.base), 0.97));
    }
    ctx.fillStyle = grad;
    ctx.fill(wingPath);
  } else {
    ctx.fillStyle = isDark ? 'rgba(245, 234, 208, 0.16)' : 'rgba(245, 234, 208, 0.24)';
    ctx.fill(wingPath);
  }

  drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'watercolor');

  if (isGlass) {
    const gRim = (w.isDorsal && w.isHind && palette.hindBorderBand) ? palette.hindBorderBand : palette.borderBand;
    if (gRim) {
      ctx.strokeStyle = gRim;
      ctx.lineWidth = Math.max(1.6, (species.dorsal.borderWidth || 2.2) * scale * 1.3);
      ctx.stroke(wingPath);
    }
  } else {
    // Exquisite inner antique-gold double-line trim (九色鹿泥金双勾边!)
    ctx.strokeStyle = 'rgba(224, 184, 96, 0.72)';
    ctx.lineWidth = Math.max(1.3, 1.9 * scale);
    ctx.stroke(wingPath);
  }

  // Fine flowing iron-wire / silk-thread ink veins (传统游丝铁线描!)
  ctx.strokeStyle = isGlass ? 'rgba(46, 32, 22, 0.72)' : 'rgba(46, 32, 22, 0.58)';
  ctx.lineWidth = Math.max(0.6, 0.82 * scale);
  ctx.lineCap = 'round';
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

  ctx.restore(); // end clip

  // Species-harmonized silk-thread outline in dark mode (instead of hardcoded gold!)
  const smDarkContour = rgbStr(mixRGB(parseHexRGB(species.swatch || species.accent || '#ebce94'), [250, 244, 232], 0.42), 0.78);
  ctx.strokeStyle = isDark ? smDarkContour : '#2d2016';
  ctx.lineWidth = Math.max(0.85, 1.18 * scale);
  ctx.lineJoin = 'round';
  ctx.stroke(wingPath);
  ctx.restore();
}

// ----------------------------------------------------------------------------
// 9. 未来全息科幻 (Cyber Hologram / 保留每只蝴蝶的多彩霓虹灵魂 + 透明光幕 + 色散!)
// ----------------------------------------------------------------------------
function drawHologramWing(ctx, w, wingPath, tpl, species, proj, pose, physics, scale, isDark, holoGhost) {
  const palette = w.isDorsal ? species.dorsal : species.ventral;
  const activeStops = w.isDorsal
    ? (w.isHind ? palette.hindStops : palette.foreStops) || palette.multiStops
    : null;
  const neonHex = species.swatch || species.accent || '#48d8ff';
  const neonRGB = holoGhost === 'cyan'
    ? [72, 236, 255]
    : holoGhost === 'magenta'
      ? [255, 92, 214]
      : parseHexRGB(neonHex);

  function liftNeon(hex) {
    const rgb = parseHexRGB(hex);
    const lum = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
    if (lum < 45) return mixRGB(neonRGB, [30, 50, 88], 0.55);
    return mixRGB(rgb, [235, 252, 255], 0.25);
  }

  ctx.save();
  ctx.save();
  ctx.clip(wingPath);

  // Preserve the butterfly's REAL multi-color palette lifted into luminous translucent neon!
  const grad = ctx.createLinearGradient(w.rootP.sx, w.rootP.sy, w.tipP.sx, w.tipP.sy);
  if (!holoGhost && Array.isArray(activeStops) && activeStops.length >= 2) {
    for (const [stopPos, stopCol] of activeStops) {
      grad.addColorStop(stopPos, rgbStr(liftNeon(stopCol), isDark ? 0.50 : 0.44));
    }
  } else if (!holoGhost) {
    grad.addColorStop(0, rgbStr(liftNeon(palette.inner), isDark ? 0.55 : 0.46));
    grad.addColorStop(0.55, rgbStr(liftNeon(palette.mid), isDark ? 0.42 : 0.38));
    grad.addColorStop(1, rgbStr(liftNeon(palette.base), isDark ? 0.28 : 0.26));
  } else {
    grad.addColorStop(0, rgbStr(neonRGB, 0.36));
    grad.addColorStop(1, rgbStr(neonRGB, 0.12));
  }
  ctx.fillStyle = grad;
  ctx.fill(wingPath);

  if (!holoGhost) {
    drawMediumMarkings(ctx, w, tpl, species, proj, pose, physics, scale, 'watercolor');

    ctx.strokeStyle = isDark ? 'rgba(235, 252, 255, 0.72)' : rgbStr(neonRGB, 0.68);
    ctx.lineWidth = Math.max(0.7, 0.92 * scale);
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
  }

  ctx.restore(); // end clip

  ctx.shadowColor = rgbStr(neonRGB, isDark ? 0.92 : 0.65);
  ctx.shadowBlur = Math.max(4, 7 * scale);
  ctx.strokeStyle = holoGhost ? rgbStr(neonRGB, 0.72) : (isDark ? '#e8fbff' : rgbStr(neonRGB, 0.95));
  ctx.lineWidth = Math.max(1.0, 1.32 * scale);
  ctx.lineJoin = 'round';
  ctx.stroke(wingPath);
  ctx.restore();
}

function drawBodyAndAntennae(ctx, proj, species, pose, scale, artStyle = 'natural', isDark = false) {
  ctx.save();
  const sway = pose.antennaSway || 0;
  const bodyThorax = artStyle === 'sumie'
    ? (isDark ? '#e6e0d4' : '#181614')
    : (artStyle === 'manga' ? '#100c1c' : species.body.thorax);
  const bodyAbdomen = artStyle === 'sumie'
    ? (isDark ? '#bfb8aa' : '#2e2a26')
    : (artStyle === 'manga' ? '#1e1830' : species.body.abdomen);

  // Hair-thin gracefully arched antennae with delicate teardrop clubs
  for (const side of [-1, 1]) {
    const base = proj.project(side * 0.75, -7.2, 0.8);
    const ctrl = proj.project(side * (3.6 + sway * 5), -13.2, 2.4);
    const tip = proj.project(side * (5.8 + sway * 8), -16.8, 3.2);

    ctx.strokeStyle = bodyThorax;
    ctx.lineWidth = Math.max(0.6, (artStyle === 'manga' ? 1.2 : 0.82) * scale * 0.72);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.sx, base.sy);
    ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, tip.sx, tip.sy);
    ctx.stroke();

    ctx.fillStyle = bodyThorax;
    ctx.beginPath();
    ctx.arc(tip.sx, tip.sy, Math.max(0.85, 1.15 * scale * 0.82), 0, Math.PI * 2);
    ctx.fill();
  }

  // Sleek, slender tapered abdomen & defined thorax
  const segments = [
    { y: 13.5, r: 0.65, col: bodyAbdomen },
    { y: 10.2, r: 1.15, col: bodyAbdomen },
    { y: 6.2, r: 1.45, col: bodyAbdomen },
    { y: 2.0, r: 1.6, col: bodyThorax },
    { y: -2.0, r: 1.95, col: bodyThorax },
    { y: -5.2, r: 1.65, col: bodyThorax },
    { y: -7.5, r: 1.45, col: bodyThorax },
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
