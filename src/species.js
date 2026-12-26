/**
 * 4 truly distinct, anatomically inspired elegant butterfly species.
 * Each species defines its own unique forewing & hindwing Bézier silhouettes,
 * scalloped margins / swallowtail streamers, discal venation, velvet borders,
 * eyespots/crescents, and dorsal/ventral color harmonies.
 */

export const SPECIES = [
  {
    id: 'morpho',
    name: '月光闪蝶',
    latin: 'Morpho menelaus',
    desc: '宽阔天鹅绒波浪翅缘 · 靛蓝虹彩光泽',
    swatch: '#3a78d8',
    accent: '#3464b8',
    wingScale: 1.04,
    // Broad, regal Morpho silhouette with softly scalloped outer margin
    foreSegments: [
      // Graceful arched leading edge (costal margin)
      [[1.2, -3.6], [10.5, -16.5], [25.5, -24.0], [34.5, -15.5]],
      // Rounded sweeping apex & gently scalloped outer margin
      [[34.5, -15.5], [36.2, -10.0], [33.5, -3.5], [29.8, 0.8]],
      [[29.8, 0.8], [26.8, 4.2], [23.2, 6.6], [18.5, 6.2]],
      // Inner margin returning to thorax
      [[18.5, 6.2], [11.5, 5.8], [5.8, 4.0], [1.4, 1.8]],
      [[1.4, 1.8], [1.1, 0.0], [1.1, -1.8], [1.2, -3.6]],
    ],
    hindSegments: [
      [[1.4, 0.6], [10.0, -0.5], [21.5, 2.8], [24.8, 10.2]],
      // Scalloped rounded outer rim
      [[24.8, 10.2], [25.5, 15.2], [21.8, 19.6], [17.8, 21.8]],
      [[17.8, 21.8], [14.2, 23.6], [10.2, 22.8], [7.8, 20.5]],
      // Clean anal fold hugging abdomen
      [[7.8, 20.5], [5.2, 17.6], [3.2, 12.8], [1.8, 7.2]],
      [[1.8, 7.2], [1.3, 4.2], [1.3, 2.2], [1.4, 0.6]],
    ],
    foreVeins: [
      [[2.0, -2.5], [14.0, -10.5], [31.5, -14.0]],
      [[14.0, -10.5], [23.5, -10.5], [33.2, -9.2]],
      [[14.0, -10.5], [16.5, -4.8], [31.0, -3.2]],
      [[16.5, -4.8], [23.8, -0.4], [28.0, 2.2]],
      [[2.0, -0.8], [12.5, -2.2], [16.5, -4.8]],
      [[2.0, 0.4], [11.8, 2.0], [22.5, 5.2]],
    ],
    hindVeins: [
      [[1.8, 1.8], [11.5, 4.2], [22.8, 9.2]],
      [[1.8, 2.8], [12.0, 8.2], [21.5, 15.5]],
      [[1.8, 3.8], [10.5, 11.8], [16.2, 20.6]],
      [[1.8, 4.8], [7.8, 13.5], [9.2, 20.8]],
    ],
    dorsal: {
      base: '#122866',
      mid: '#2d76e0',
      inner: '#79d0ff',
      borderBand: '#101524',
      borderWidth: 3.4,
      edge: '#0b0e18',
      vein: 'rgba(12, 24, 58, 0.42)',
      shimmer: 'rgba(182, 240, 255, 0.78)',
      pearls: [
        [32.0, -13.0], [32.8, -8.5], [30.6, -3.4], [27.5, 1.2], [23.2, 4.6],
      ],
      pearlColor: 'rgba(240, 248, 255, 0.86)',
      translucency: 0.95,
    },
    ventral: {
      base: '#6b5949',
      mid: '#97826e',
      inner: '#c6b39d',
      borderBand: '#44382d',
      edge: '#332921',
      vein: 'rgba(54, 42, 32, 0.46)',
      eyespots: [
        { x: 15.5, y: 12.2, r: 3.1, rings: ['#28211d', '#d8b778', '#1b1816', '#ffffff'] },
        { x: 11.2, y: 17.5, r: 2.3, rings: ['#28211d', '#d8b778', '#1b1816', '#ffffff'] },
      ],
    },
    body: {
      thorax: '#151a28',
      abdomen: '#222a3d',
      highlight: 'rgba(155, 210, 255, 0.4)',
    },
    pollen: ['#99d8ff', '#dff4ff', '#5fa4ff', '#ffffff'],
  },

  {
    id: 'swallowtail',
    name: '琥珀凤蝶',
    latin: 'Papilio machaon',
    desc: '修长镰刀前翅 · 标志性优雅燕尾飘带',
    swatch: '#dfa23c',
    accent: '#b57418',
    wingScale: 1.04,
    // Sleek, swept-back falcate forewing
    foreSegments: [
      [[1.2, -3.8], [12.0, -18.0], [28.0, -25.8], [37.5, -18.5]],
      // Graceful concave/swept outer edge
      [[37.5, -18.5], [36.2, -12.2], [30.5, -5.2], [25.2, 0.8]],
      [[25.2, 0.8], [21.0, 4.8], [15.8, 5.5], [10.5, 4.2]],
      [[10.5, 4.2], [6.0, 3.4], [3.0, 2.5], [1.4, 1.6]],
      [[1.4, 1.6], [1.1, -0.2], [1.1, -2.0], [1.2, -3.8]],
    ],
    // Classic swallowtail hindwing with distinct slender curving tail streamer!
    hindSegments: [
      [[1.4, 0.6], [9.5, -0.8], [19.2, 2.5], [22.8, 9.6]],
      // Scalloped edge down to tail base
      [[22.8, 9.6], [23.2, 14.5], [19.8, 18.8], [16.8, 20.6]],
      // Slender swallowtail streamer out
      [[16.8, 20.6], [18.8, 25.8], [20.2, 31.2], [19.0, 33.8]],
      // Tail tip returning to inner notch
      [[19.0, 33.8], [17.4, 33.5], [15.4, 27.5], [13.2, 21.8]],
      // Inner rounded lobe & anal fold
      [[13.2, 21.8], [10.0, 23.0], [6.6, 21.2], [4.8, 17.5]],
      [[4.8, 17.5], [3.2, 12.6], [2.0, 7.2], [1.4, 0.6]],
    ],
    foreVeins: [
      [[2.0, -2.5], [15.5, -11.8], [34.8, -17.5]],
      [[15.5, -11.8], [25.5, -11.2], [33.5, -11.0]],
      [[15.5, -11.8], [17.0, -5.5], [29.2, -5.0]],
      [[17.0, -5.5], [22.2, -1.2], [24.2, 0.5]],
      [[2.0, -0.8], [12.2, -2.6], [17.0, -5.5]],
      [[2.0, 0.4], [10.8, 1.6], [18.5, 4.4]],
    ],
    hindVeins: [
      [[1.8, 1.8], [10.5, 4.0], [21.0, 8.8]],
      [[1.8, 2.8], [11.2, 8.2], [20.5, 14.8]],
      [[1.8, 3.8], [10.6, 12.0], [18.2, 31.0]],
      [[1.8, 4.8], [7.2, 13.8], [7.4, 20.2]],
    ],
    dorsal: {
      base: '#d48b24',
      mid: '#f2c562',
      inner: '#fdf0be',
      borderBand: '#1d1612',
      borderWidth: 3.6,
      edge: '#140f0c',
      vein: 'rgba(28, 20, 14, 0.65)',
      shimmer: 'rgba(255, 244, 198, 0.58)',
      pearls: [
        [33.8, -16.2], [32.2, -11.5], [28.6, -6.5], [24.6, -1.8],
      ],
      pearlColor: 'rgba(255, 232, 165, 0.9)',
      dorsalOcellus: { x: 8.8, y: 19.2, r: 2.3, outer: '#3b6cb5', inner: '#c9443e' },
      translucency: 0.94,
    },
    ventral: {
      base: '#b3894b',
      mid: '#d9b97b',
      inner: '#efe0b8',
      borderBand: '#33271c',
      edge: '#261d15',
      vein: 'rgba(42, 30, 20, 0.55)',
      eyespots: [
        { x: 8.8, y: 19.2, r: 2.3, rings: ['#28201a', '#d46652', '#1d1814'] },
      ],
    },
    body: {
      thorax: '#1f1812',
      abdomen: '#33281d',
      highlight: 'rgba(255, 224, 148, 0.36)',
    },
    pollen: ['#ffe69e', '#f5bb54', '#fff7dc', '#e59238'],
  },

  {
    id: 'luna',
    name: '月神丝尾',
    latin: 'Actias luna',
    desc: '玉色半透轻纱翅 · 飘逸双长尾与弦月眼纹',
    swatch: '#9fd9c4',
    accent: '#4a967e',
    wingScale: 1.05,
    // Ethereal softly curved forewing with rose-gold costal edge
    foreSegments: [
      [[1.2, -3.5], [11.5, -15.5], [26.0, -21.2], [35.5, -16.8]],
      // Gentle falcate curve
      [[35.5, -16.8], [33.8, -9.8], [29.5, -2.5], [23.8, 3.5]],
      [[23.8, 3.5], [16.5, 6.8], [8.5, 5.2], [1.4, 2.0]],
      [[1.4, 2.0], [1.1, 0.0], [1.1, -1.8], [1.2, -3.5]],
    ],
    // Dreamy elongated ribbon tail curving gently outward
    hindSegments: [
      [[1.4, 0.8], [9.8, 0.2], [19.0, 3.2], [21.8, 10.5]],
      [[21.8, 10.5], [21.5, 16.5], [16.8, 21.5], [13.8, 24.8]],
      // Long graceful silk ribbon tail
      [[13.8, 24.8], [12.5, 30.8], [14.5, 37.2], [16.8, 41.2]],
      [[16.8, 41.2], [14.6, 41.8], [11.0, 36.2], [9.2, 26.8]],
      // Inner curve back to body
      [[9.2, 26.8], [7.2, 22.8], [4.5, 17.2], [2.4, 10.2]],
      [[2.4, 10.2], [1.6, 5.8], [1.4, 3.0], [1.4, 0.8]],
    ],
    foreVeins: [
      [[2.0, -2.2], [15.0, -10.0], [32.8, -15.2]],
      [[15.0, -10.0], [23.5, -8.5], [31.5, -8.2]],
      [[15.0, -10.0], [16.8, -4.0], [27.5, -1.8]],
      [[2.0, 0.2], [11.5, 1.5], [21.0, 3.5]],
    ],
    hindVeins: [
      [[1.8, 2.0], [10.5, 4.8], [19.8, 10.0]],
      [[1.8, 3.2], [10.2, 9.5], [16.8, 17.5]],
      [[1.8, 4.4], [9.4, 15.0], [14.2, 37.5]],
    ],
    dorsal: {
      base: '#7cc7ae',
      mid: '#b8ead6',
      inner: '#ebf9f3',
      borderBand: '#c48d88', // Delicate rose-mauve leading/outer trim
      borderWidth: 1.8,
      edge: '#588274',
      vein: 'rgba(74, 128, 110, 0.3)',
      shimmer: 'rgba(232, 255, 248, 0.72)',
      pearls: [],
      dorsalOcellus: { x: 18.2, y: -7.5, r: 2.5, outer: '#9b7b86', inner: '#f7f2d4' },
      hindOcellus: { x: 11.8, y: 11.2, r: 2.1, outer: '#9b7b86', inner: '#f7f2d4' },
      translucency: 0.88,
    },
    ventral: {
      base: '#8ec2b0',
      mid: '#c0e2d5',
      inner: '#e5f5ee',
      borderBand: '#9f7c78',
      edge: '#5a7e72',
      vein: 'rgba(72, 115, 100, 0.28)',
      eyespots: [
        { x: 11.8, y: 11.2, r: 2.0, rings: ['#8a6e76', '#f2edd0'] },
      ],
    },
    body: {
      thorax: '#edeae0',
      abdomen: '#dcd8cc',
      highlight: 'rgba(255, 255, 255, 0.7)',
    },
    pollen: ['#c9f5e6', '#ffffff', '#f5d2d8', '#9be2cc'],
  },

  {
    id: 'sakura',
    name: '绯樱琉璃',
    latin: 'Greta sakura',
    desc: '轻透杏仁琉璃翅 · 绯红淡紫水彩晕染',
    swatch: '#e89eb3',
    accent: '#c0627e',
    wingScale: 1.02,
    // Delicate elongated almond-shaped glasswing silhouette
    foreSegments: [
      [[1.2, -3.2], [11.0, -13.5], [24.0, -18.0], [33.0, -12.5]],
      // Smooth rounded almond tip
      [[33.0, -12.5], [35.2, -8.2], [31.5, -1.2], [24.2, 3.6]],
      [[24.2, 3.6], [16.5, 6.2], [8.5, 4.5], [1.4, 1.6]],
      [[1.4, 1.6], [1.1, -0.2], [1.1, -1.6], [1.2, -3.2]],
    ],
    // Soft petal-like rounded hindwing
    hindSegments: [
      [[1.4, 0.6], [9.5, 0.2], [18.2, 2.8], [21.0, 9.2]],
      [[21.0, 9.2], [21.2, 15.2], [16.2, 19.6], [10.5, 19.5]],
      [[10.5, 19.5], [6.2, 18.8], [3.5, 14.0], [1.8, 7.2]],
      [[1.8, 7.2], [1.4, 4.0], [1.4, 2.0], [1.4, 0.6]],
    ],
    foreVeins: [
      [[2.0, -2.0], [14.5, -8.8], [30.5, -11.5]],
      [[14.5, -8.8], [23.0, -7.2], [31.8, -6.5]],
      [[14.5, -8.8], [16.5, -3.5], [28.0, -1.0]],
      [[2.0, 0.0], [12.0, 1.4], [21.8, 3.4]],
    ],
    hindVeins: [
      [[1.8, 1.8], [10.0, 4.2], [19.2, 8.8]],
      [[1.8, 3.0], [10.2, 8.5], [17.8, 14.8]],
      [[1.8, 4.2], [8.2, 11.8], [10.5, 18.2]],
    ],
    dorsal: {
      base: '#d97b98',
      mid: '#f4c0d1',
      inner: '#fff2f6',
      borderBand: '#7a3f56',
      borderWidth: 2.0,
      edge: '#5c2d40',
      vein: 'rgba(130, 62, 88, 0.34)',
      shimmer: 'rgba(255, 240, 248, 0.78)',
      pearls: [
        [30.5, -10.5], [30.8, -6.2], [27.8, -1.8],
      ],
      pearlColor: 'rgba(255, 250, 252, 0.92)',
      translucency: 0.78, // True delicate glasswing translucency!
    },
    ventral: {
      base: '#bf8c9b',
      mid: '#dfbcc7',
      inner: '#f6e4ea',
      borderBand: '#6e4252',
      edge: '#54323f',
      vein: 'rgba(105, 62, 78, 0.34)',
      eyespots: [
        { x: 12.2, y: 11.2, r: 2.0, rings: ['#7a4558', '#fceaf0'] },
      ],
    },
    body: {
      thorax: '#3d222d',
      abdomen: '#593444',
      highlight: 'rgba(255, 222, 236, 0.45)',
    },
    pollen: ['#ffd4e2', '#f29eb8', '#ffffff', '#e6c6ff'],
  },

  {
    id: 'kallima',
    name: '枯叶蝶',
    latin: 'Kallima inachus',
    desc: '叶形尖翅 · 展翅宝蓝鎏金斜带 · 合翅逼真秋日枯叶',
    swatch: '#d97a26',
    accent: '#c46c1f',
    wingScale: 1.08,
    foreSegments: [
      [[1.2, -3.8], [11.0, -16.8], [26.5, -24.5], [38.2, -23.2]],
      [[38.2, -23.2], [36.2, -16.5], [33.0, -6.5], [27.8, 3.2]],
      [[27.8, 3.2], [21.5, 6.8], [12.5, 6.2], [1.4, 2.0]],
      [[1.4, 2.0], [1.1, 0.0], [1.1, -2.0], [1.2, -3.8]],
    ],
    hindSegments: [
      [[1.4, 0.8], [10.5, 0.2], [21.5, 3.6], [24.8, 10.5]],
      [[24.8, 10.5], [23.8, 17.0], [17.8, 22.8], [11.8, 26.8]],
      [[11.8, 26.8], [10.6, 30.8], [9.5, 34.8], [8.0, 35.8]],
      [[8.0, 35.8], [7.0, 34.6], [6.8, 29.8], [6.2, 24.4]],
      [[6.2, 24.4], [4.2, 20.0], [2.6, 13.8], [1.6, 7.2]],
      [[1.6, 7.2], [1.3, 4.0], [1.3, 2.2], [1.4, 0.8]],
    ],
    foreVeins: [
      [[2.0, -2.5], [15.0, -11.2], [35.5, -21.8]],
      [[15.0, -11.2], [24.8, -11.2], [34.2, -12.5]],
      [[15.0, -11.2], [17.5, -4.8], [30.2, -2.8]],
      [[2.0, 0.4], [12.0, 2.2], [24.2, 4.4]],
    ],
    hindVeins: [
      [[1.8, 1.8], [11.2, 4.8], [22.5, 10.2]],
      [[1.8, 3.0], [11.5, 9.8], [19.8, 17.2]],
      [[1.8, 4.2], [8.2, 15.8], [8.4, 33.5]],
    ],
    dorsal: {
      base: '#171826',
      mid: '#274799',
      inner: '#3f6ed6',
      diagonalBand: {
        color: '#ef952e',
        highlight: '#ffd070',
        points: [[12.5, -18.5], [27.5, -23.0], [32.5, -5.0], [21.5, 5.8], [12.0, 4.5], [18.5, -7.0]],
      },
      apexTip: {
        color: '#14141e',
        points: [[24.5, -24.5], [39.0, -24.0], [36.0, -8.5], [27.5, -14.5]],
      },
      borderBand: '#151621',
      borderWidth: 2.4,
      edge: '#0e1018',
      vein: 'rgba(18, 20, 36, 0.42)',
      shimmer: 'rgba(130, 175, 255, 0.55)',
      pearls: [[30.2, -17.2], [25.0, -10.8]],
      pearlColor: 'rgba(255, 252, 245, 0.94)',
      translucency: 0.97,
    },
    ventral: {
      base: '#66482c',
      mid: '#8c6742',
      inner: '#b28c62',
      borderBand: '#4d341e',
      edge: '#3a2614',
      vein: 'rgba(56, 36, 18, 0.52)',
      leafMidrib: {
        fore: [[36.5, -21.8], [22.0, -8.5], [10.5, 4.8]],
        hind: [[10.5, 2.2], [9.5, 16.5], [8.2, 34.0]],
        lateralFore: [
          [[26.5, -12.5], [32.5, -11.0]],
          [[20.5, -7.0], [28.5, -2.5]],
          [[15.0, -1.0], [22.5, 3.8]],
          [[22.0, -8.5], [13.5, -13.5]],
        ],
        lateralHind: [
          [[10.2, 8.2], [21.2, 9.8]],
          [[9.8, 14.5], [19.6, 16.8]],
          [[9.2, 20.5], [14.8, 22.8]],
          [[9.6, 12.2], [3.5, 14.2]],
        ],
        speckles: [[24.5, -14.5], [18.2, -2.5], [16.5, 11.2], [13.8, 19.5], [6.2, 11.0]],
      },
      eyespots: [],
    },
    body: {
      thorax: '#2e2219',
      abdomen: '#423124',
      highlight: 'rgba(215, 180, 130, 0.35)',
    },
    pollen: ['#f5a63d', '#6e98f0', '#ffe099', '#b37c46'],
  },
];

export function getSpeciesById(id) {
  return SPECIES.find((s) => s.id === id) || SPECIES[0];
}

/**
 * Dynamically register or replace species definitions (used by macOS/Windows desktop
 * shells when scanning user-added JSON files in the `species/` folder).
 */
export function registerSpeciesList(list) {
  if (!Array.isArray(list) || list.length === 0) return SPECIES;
  SPECIES.length = 0;
  for (const sp of list) {
    if (sp && sp.id && sp.foreSegments && sp.hindSegments) {
      SPECIES.push(sp);
    }
  }
  return SPECIES;
}

/**
 * Load species from `./species/manifest.json` in browser/HTTP environments,
 * falling back cleanly to the built-in definitions if offline or file://.
 */
export async function loadSpeciesFromManifest(baseUrl = './species/') {
  try {
    const dir = baseUrl.endsWith('manifest.json')
      ? baseUrl.slice(0, -'manifest.json'.length)
      : (baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
    const res = await fetch(`${dir}manifest.json`, { cache: 'no-store' });
    if (!res.ok) return SPECIES;
    const manifest = await res.json();
    const files = Array.isArray(manifest.species) ? manifest.species : [];
    const loaded = [];
    for (const file of files) {
      const r = await fetch(`${dir}${file}`, { cache: 'no-store' });
      if (r.ok) loaded.push(await r.json());
    }
    if (loaded.length > 0) {
      registerSpeciesList(loaded);
    }
  } catch {
    // Graceful fallback to built-in SPECIES
  }
  return SPECIES;
}
