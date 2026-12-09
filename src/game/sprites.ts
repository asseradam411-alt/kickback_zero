import type { EnemyType, WeaponId } from './types.ts';

type PaletteMap = Record<string, string>;

export interface PixelSpriteSheet {
  player: [HTMLCanvasElement, HTMLCanvasElement];
  playerFlash: HTMLCanvasElement;
  guns: Record<WeaponId, HTMLCanvasElement>;
  enemies: Record<EnemyType, [HTMLCanvasElement, HTMLCanvasElement]>;
  enemyFlash: Record<EnemyType, HTMLCanvasElement>;
  medkit: HTMLCanvasElement;
  weaponCrate: HTMLCanvasElement;
}

function buildSprite(rows: string[], palette: PaletteMap, scale = 3, flashWhite = false): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = flashWhite ? '#ffffff' : palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

const PLAYER_PALETTE: PaletteMap = {
  o: '#0f0908',
  h: '#e7dfd7',
  v: '#fbbf24',
  s: '#9c8c80',
  d: '#5c4b41',
  a: '#f97316',
  b: '#2b201b',
};

const PLAYER_F1 = [
  '....oooo....',
  '...ohhhho...',
  '..ohvvvvho..',
  '..ohhhhhho..',
  '...obbbbo...',
  '..osssssso..',
  '.odssaaasso.',
  '.odssssssdo.',
  '..oddddddo..',
  '...ob..bo...',
  '..obb..bbo..',
  '............',
];

const PLAYER_F2 = [
  '............',
  '....oooo....',
  '...ohhhho...',
  '..ohvvvvho..',
  '..ohhhhhho..',
  '...obbbbo...',
  '..osssssso..',
  '.odssaaasso.',
  '.odssssssdo.',
  '..oddddddo..',
  '...obb.bo...',
  '....bo.bb...',
];

const GUN_PALETTE: PaletteMap = {
  o: '#090d12',
  m: '#94a3b8',
  d: '#475569',
  r: '#78716c',
  c: '#38bdf8',
  a: '#f59e0b',
  g: '#34d399',
  p: '#e879f9',
  w: '#e2e8f0',
};

const SCRAP_PISTOL_SPRITE = [
  '............',
  '............',
  '...ooooo....',
  '..orrrrmo...',
  '..oddddo....',
  '...obbo.....',
  '............',
];

const BLASTER_SPRITE = [
  '............',
  '...oooooo...',
  '..ommmmmwo..',
  '.odmccccmmo.',
  '.odddddddo..',
  '..ooobbo....',
  '....obbo....',
];

const SHOTGUN_SPRITE = [
  '............',
  '..oooooooo..',
  '.ommmmaaaao.',
  '.odddmmmaao.',
  '.odddddddo..',
  '..ooobbo....',
  '....obbo....',
];

const SMG_SPRITE = [
  '............',
  '...ooooooo..',
  '..ommmggggo.',
  '.oddddmmmo..',
  '..ooobbooo..',
  '....ob.bo...',
  '....ob......',
];

const RAILGUN_SPRITE = [
  '..ooooooooo.',
  '.ompppppppwo',
  '.odmccccccmo',
  '.odddddmmdo.',
  '..ooobboo...',
  '....obbo....',
  '............',
];

const ZOMBIE_PALETTE: PaletteMap = {
  o: '#0a0e0a',
  g: '#4ade80',
  d: '#166534',
  r: '#ef4444',
  c: '#57534e',
  b: '#292524',
};

const BRUTE_PALETTE: PaletteMap = {
  o: '#090d0b',
  g: '#84cc16',
  d: '#3f6212',
  r: '#f97316',
  c: '#64748b',
  b: '#334155',
};

const ZOMBIE_F1 = [
  '....oooo....',
  '...oggggo...',
  '..ogrrrrgo..',
  '..ogddddgo..',
  '...occcco...',
  '.ooggccggoo.',
  '.oogccccgoo.',
  '...occcco...',
  '...ob..bo...',
  '..obb..bbo..',
  '............',
];

const ZOMBIE_F2 = [
  '............',
  '....oooo....',
  '...oggggo...',
  '..ogrrrrgo..',
  '..ogddddgo..',
  '.ooggccggoo.',
  '..ogccccgo..',
  '...occcco...',
  '...obb.bo...',
  '....bo.bb...',
  '............',
];

const ALIEN_PALETTE: PaletteMap = {
  o: '#110a1a',
  p: '#a855f7',
  d: '#6b21a8',
  l: '#a3e635',
  y: '#fef08a',
};

const STALKER_PALETTE: PaletteMap = {
  o: '#140614',
  p: '#ec4899',
  d: '#831843',
  l: '#22d3ee',
  y: '#ffffff',
};

const ALIEN_F1 = [
  '..oo....oo..',
  '...ol..lo...',
  '...oppppo...',
  '..oplyylpo..',
  '..oppppppo..',
  '...oddddo...',
  '.oopddddpoo.',
  '.opddddddpo.',
  '..od.dd.do..',
  '.oo..oo..oo.',
  '............',
];

const ALIEN_F2 = [
  '.oo......oo.',
  '..ol....lo..',
  '...oppppo...',
  '..oplyylpo..',
  '..oppppppo..',
  '.oopddddpoo.',
  '..opddddpo..',
  '...oddddo...',
  '..oo.dd.oo..',
  '....oooo....',
  '............',
];

const ROBOT_PALETTE: PaletteMap = {
  o: '#0b1017',
  m: '#cbd5e1',
  s: '#64748b',
  c: '#06b6d4',
  r: '#f43f5e',
  f: '#f59e0b',
};

const MECHBOT_PALETTE: PaletteMap = {
  o: '#090d14',
  m: '#f59e0b',
  s: '#475569',
  c: '#ef4444',
  r: '#fef08a',
  f: '#fb7185',
};

const ROBOT_F1 = [
  '.....oo.....',
  '....occo....',
  '..oommmmoo..',
  '.omrrrrrrmo.',
  '.omssssssmo.',
  'oomccccccmoo',
  'omssssssssmo',
  '.oossssssoo.',
  '..of....fo..',
  '..o......o..',
  '............',
];

const ROBOT_F2 = [
  '.....oo.....',
  '....occo....',
  '..oommmmoo..',
  '.omrrrrrrmo.',
  '.omssssssmo.',
  'oomccccccmoo',
  'omssssssssmo',
  '.oossssssoo.',
  '..off..ffo..',
  '...f....f...',
  '............',
];

const DRONE_PALETTE: PaletteMap = {
  o: '#120b0b',
  d: '#475569',
  r: '#dc2626',
  a: '#fb923c',
  y: '#fef08a',
  m: '#94a3b8',
};

const INFERNO_PALETTE: PaletteMap = {
  o: '#160505',
  d: '#7f1d1d',
  r: '#ef4444',
  a: '#facc15',
  y: '#ffffff',
  m: '#f97316',
};

const DRONE_F1 = [
  '.ooo....ooo.',
  'omddo..oddm.',
  '.o.oddddo.o.',
  '..odrrrrdo..',
  '.odraaaardo.',
  '.odrayyardo.',
  '.odraaaardo.',
  '..odrrrrdo..',
  '.o..oddo..o.',
  '............',
];

const DRONE_F2 = [
  'ommo....ommo',
  '.o.do..od.o.',
  '...oddddo...',
  '..odrrrrdo..',
  '.odraaaardo.',
  '.odrayyardo.',
  '.odraaaardo.',
  '..odrrrrdo..',
  '....oddo....',
  '............',
];

const MEDKIT_PALETTE: PaletteMap = {
  o: '#0b1310',
  w: '#f8fafc',
  g: '#22c55e',
  d: '#15803d',
};

const MEDKIT_SPRITE = [
  '.oooooooo.',
  'owwwwwwwwo',
  'owwggggwwo',
  'owggggggwo',
  'owwggggwwo',
  'owwwwwwwwo',
  'oddddddddo',
  '.oooooooo.',
];

const CRATE_PALETTE: PaletteMap = {
  o: '#120a08',
  b: '#2b1c17',
  m: '#6e493a',
  a: '#f59e0b',
  y: '#fde047',
  c: '#fb923c',
};

const CRATE_SPRITE = [
  '.oooooooooo.',
  'oaaaaaaaaaao',
  'oammmmmmmmao',
  'oambccccbmao',
  'oambcyycbmao',
  'oambccccbmao',
  'oammmmmmmmao',
  'oabbbbbbbbao',
  'oaaaaaaaaaao',
  '.oooooooooo.',
];

let cachedSheet: PixelSpriteSheet | null = null;

export function getPixelSpriteSheet(): PixelSpriteSheet {
  if (cachedSheet) return cachedSheet;

  cachedSheet = {
    player: [
      buildSprite(PLAYER_F1, PLAYER_PALETTE, 3),
      buildSprite(PLAYER_F2, PLAYER_PALETTE, 3),
    ],
    playerFlash: buildSprite(PLAYER_F1, PLAYER_PALETTE, 3, true),
    guns: {
      scrap_pistol: buildSprite(SCRAP_PISTOL_SPRITE, GUN_PALETTE, 2.4),
      blaster: buildSprite(BLASTER_SPRITE, GUN_PALETTE, 2.5),
      shotgun: buildSprite(SHOTGUN_SPRITE, GUN_PALETTE, 2.5),
      smg: buildSprite(SMG_SPRITE, GUN_PALETTE, 2.5),
      railgun: buildSprite(RAILGUN_SPRITE, GUN_PALETTE, 2.6),
    },
    enemies: {
      zombie: [
        buildSprite(ZOMBIE_F1, ZOMBIE_PALETTE, 3),
        buildSprite(ZOMBIE_F2, ZOMBIE_PALETTE, 3),
      ],
      brute: [
        buildSprite(ZOMBIE_F1, BRUTE_PALETTE, 4),
        buildSprite(ZOMBIE_F2, BRUTE_PALETTE, 4),
      ],
      alien: [
        buildSprite(ALIEN_F1, ALIEN_PALETTE, 3),
        buildSprite(ALIEN_F2, ALIEN_PALETTE, 3),
      ],
      stalker: [
        buildSprite(ALIEN_F1, STALKER_PALETTE, 3.5),
        buildSprite(ALIEN_F2, STALKER_PALETTE, 3.5),
      ],
      robot: [
        buildSprite(ROBOT_F1, ROBOT_PALETTE, 3),
        buildSprite(ROBOT_F2, ROBOT_PALETTE, 3),
      ],
      mechbot: [
        buildSprite(ROBOT_F1, MECHBOT_PALETTE, 4),
        buildSprite(ROBOT_F2, MECHBOT_PALETTE, 4),
      ],
      drone: [
        buildSprite(DRONE_F1, DRONE_PALETTE, 3),
        buildSprite(DRONE_F2, DRONE_PALETTE, 3),
      ],
      inferno: [
        buildSprite(DRONE_F1, INFERNO_PALETTE, 3.7),
        buildSprite(DRONE_F2, INFERNO_PALETTE, 3.7),
      ],
    },
    enemyFlash: {
      zombie: buildSprite(ZOMBIE_F1, ZOMBIE_PALETTE, 3, true),
      brute: buildSprite(ZOMBIE_F1, BRUTE_PALETTE, 4, true),
      alien: buildSprite(ALIEN_F1, ALIEN_PALETTE, 3, true),
      stalker: buildSprite(ALIEN_F1, STALKER_PALETTE, 3.5, true),
      robot: buildSprite(ROBOT_F1, ROBOT_PALETTE, 3, true),
      mechbot: buildSprite(ROBOT_F1, MECHBOT_PALETTE, 4, true),
      drone: buildSprite(DRONE_F1, DRONE_PALETTE, 3, true),
      inferno: buildSprite(DRONE_F1, INFERNO_PALETTE, 3.7, true),
    },
    medkit: buildSprite(MEDKIT_SPRITE, MEDKIT_PALETTE, 2.5),
    weaponCrate: buildSprite(CRATE_SPRITE, CRATE_PALETTE, 3),
  };

  return cachedSheet;
}
