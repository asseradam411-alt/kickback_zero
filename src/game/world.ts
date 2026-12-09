import type { WeaponCrateSpec, WeaponId } from './types.ts';

export const TILE_SIZE = 64;
export const MAP_COLS = 60;
export const MAP_ROWS = 45;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE; // 3840
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 2880

export interface SectorRoom {
  id: string;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tier: number;
}

export const SECTOR_ROOMS: SectorRoom[] = [
  { id: 'hangar', name: 'Dawn Crater Pad', x1: 3, y1: 18, x2: 12, y2: 26, tier: 1 },
  { id: 'north_med', name: 'Shadow Ice Trench', x1: 5, y1: 5, x2: 14, y2: 13, tier: 1 },
  { id: 'north_vault', name: 'Basalt Armory', x1: 19, y1: 4, x2: 28, y2: 11, tier: 2 },
  { id: 'south_bay', name: 'Sulfur Fissures', x1: 6, y1: 31, x2: 16, y2: 40, tier: 1 },
  { id: 'south_armory', name: 'Caloris Foundry', x1: 21, y1: 32, x2: 31, y2: 41, tier: 2 },
  { id: 'central_hub', name: 'Terminator Crossing', x1: 21, y1: 17, x2: 32, y2: 27, tier: 2 },
  { id: 'ne_reactor', name: 'Solar Array', x1: 37, y1: 4, x2: 49, y2: 14, tier: 3 },
  { id: 'se_forge', name: 'Magma Rift', x1: 38, y1: 30, x2: 50, y2: 41, tier: 3 },
  { id: 'core', name: 'Caloris Core', x1: 44, y1: 17, x2: 56, y2: 27, tier: 4 },
];

function carveRect(grid: Uint8Array, x1: number, y1: number, x2: number, y2: number) {
  const minX = Math.max(1, x1);
  const maxX = Math.min(MAP_COLS - 2, x2);
  const minY = Math.max(1, y1);
  const maxY = Math.min(MAP_ROWS - 2, y2);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      grid[y * MAP_COLS + x] = 0;
    }
  }
}

function addPillar(grid: Uint8Array, x1: number, y1: number, x2: number, y2: number) {
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      if (x > 1 && x < MAP_COLS - 2 && y > 1 && y < MAP_ROWS - 2) {
        grid[y * MAP_COLS + x] = 1;
      }
    }
  }
}

export function buildSectorGrid(): Uint8Array {
  // 1 = solid wall, 0 = walkable floor
  const grid = new Uint8Array(MAP_COLS * MAP_ROWS);
  grid.fill(1);

  // Carve all primary rooms
  for (const room of SECTOR_ROOMS) {
    carveRect(grid, room.x1, room.y1, room.x2, room.y2);
  }

  // Branching corridors from Launch Hangar (3 choices: North, East, South!)
  carveRect(grid, 6, 13, 9, 18); // North corridor to Cryo Junction
  carveRect(grid, 12, 20, 21, 23); // East spine to Crossroads Hub
  carveRect(grid, 7, 26, 10, 31); // South corridor to Lower Conduits

  // Upper loop corridors (many turns and forks)
  carveRect(grid, 14, 7, 19, 9); // Cryo Junction -> Blaster Armory
  carveRect(grid, 23, 11, 26, 17); // Blaster Armory -> Crossroads Hub (north-south link)
  carveRect(grid, 28, 6, 37, 8); // Blaster Armory -> North Reactor
  carveRect(grid, 28, 12, 34, 14); // Mid-upper bypass
  carveRect(grid, 32, 12, 34, 19); // Bypass connects down to Crossroads east

  // Lower loop corridors
  carveRect(grid, 16, 35, 21, 37); // Lower Conduits -> Flak Foundry
  carveRect(grid, 24, 27, 27, 32); // Crossroads Hub -> Flak Foundry
  carveRect(grid, 31, 35, 38, 37); // Flak Foundry -> Thermal Forge
  carveRect(grid, 15, 23, 17, 31); // Shortcut corridor between East Spine & Lower Conduits

  // Deep East Wing corridors (Crossroads -> Overlord Core & Reactor/Forge forks)
  carveRect(grid, 32, 21, 44, 23); // Main East Bridge to Overlord Core
  carveRect(grid, 40, 14, 43, 19); // North Reactor -> East Bridge fork
  carveRect(grid, 40, 25, 43, 30); // Thermal Forge -> East Bridge fork
  carveRect(grid, 48, 14, 51, 17); // North Reactor -> Overlord Core flank
  carveRect(grid, 48, 27, 51, 30); // Thermal Forge -> Overlord Core flank
  carveRect(grid, 53, 8, 56, 17); // Far-East outer corridor North
  carveRect(grid, 49, 8, 56, 10); // Connects NE Reactor to Far-East outer corridor
  carveRect(grid, 53, 27, 56, 37); // Far-East outer corridor South
  carveRect(grid, 50, 35, 56, 37); // Connects Thermal Forge to Far-East outer corridor

  // Interior tactical cover pillars inside larger rooms (never blocking doorways)
  addPillar(grid, 24, 20, 24, 20);
  addPillar(grid, 29, 20, 29, 20);
  addPillar(grid, 24, 24, 24, 24);
  addPillar(grid, 29, 24, 29, 24);

  addPillar(grid, 41, 8, 42, 9);
  addPillar(grid, 42, 34, 43, 35);
  addPillar(grid, 48, 20, 49, 21);
  addPillar(grid, 52, 23, 52, 24);
  addPillar(grid, 10, 35, 11, 36);

  return grid;
}

export const SECTOR_GRID = buildSectorGrid();

export function createInitialWeaponCrates(): WeaponCrateSpec[] {
  return [
    {
      id: 'crate_blaster_north',
      weaponId: 'blaster',
      x: 23.5 * TILE_SIZE,
      y: 7.5 * TILE_SIZE,
      collected: false,
      zoneName: 'Basalt Armory',
    },
    {
      id: 'crate_blaster_west',
      weaponId: 'blaster',
      x: 9.5 * TILE_SIZE,
      y: 9 * TILE_SIZE,
      collected: false,
      zoneName: 'Shadow Ice Trench',
    },
    {
      id: 'crate_shotgun_south',
      weaponId: 'shotgun',
      x: 26 * TILE_SIZE,
      y: 36.5 * TILE_SIZE,
      collected: false,
      zoneName: 'Caloris Foundry',
    },
    {
      id: 'crate_shotgun_hub',
      weaponId: 'shotgun',
      x: 13.5 * TILE_SIZE,
      y: 35.5 * TILE_SIZE,
      collected: false,
      zoneName: 'Sulfur Fissures',
    },
    {
      id: 'crate_smg_ne',
      weaponId: 'smg',
      x: 45 * TILE_SIZE,
      y: 9 * TILE_SIZE,
      collected: false,
      zoneName: 'Solar Array',
    },
    {
      id: 'crate_smg_se',
      weaponId: 'smg',
      x: 45 * TILE_SIZE,
      y: 35.5 * TILE_SIZE,
      collected: false,
      zoneName: 'Magma Rift',
    },
    {
      id: 'crate_railgun_core',
      weaponId: 'railgun',
      x: 53.5 * TILE_SIZE,
      y: 22 * TILE_SIZE,
      collected: false,
      zoneName: 'Caloris Core',
    },
  ];
}

export function isWallTile(grid: Uint8Array, col: number, row: number): boolean {
  if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) return true;
  return grid[row * MAP_COLS + col] === 1;
}

export function getPlayerSpawnPoint(): { x: number; y: number } {
  return {
    x: 7.5 * TILE_SIZE,
    y: 22 * TILE_SIZE,
  };
}

export function getRoomForPoint(x: number, y: number): SectorRoom {
  const col = x / TILE_SIZE;
  const row = y / TILE_SIZE;
  for (const room of SECTOR_ROOMS) {
    if (col >= room.x1 && col <= room.x2 + 1 && row >= room.y1 && row <= room.y2 + 1) {
      return room;
    }
  }
  const distRatio = x / WORLD_WIDTH;
  const tier = distRatio < 0.28 ? 1 : distRatio < 0.56 ? 2 : distRatio < 0.78 ? 3 : 4;
  return {
    id: 'corridor',
    name: tier === 1 ? 'Regolith Pass' : tier === 2 ? 'Terminator Trench' : tier === 3 ? 'Solar Conduit' : 'Caloris Approach',
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    tier,
  };
}

export function computeZoneTierAt(x: number, y: number, elapsedSec: number): number {
  const room = getRoomForPoint(x, y);
  const distFromStart = Math.hypot(x - 7.5 * TILE_SIZE, y - 22 * TILE_SIZE);
  const distTier = distFromStart > 2200 ? 4 : distFromStart > 1450 ? 3 : distFromStart > 700 ? 2 : 1;
  const timeBoost = elapsedSec > 130 ? 1 : 0;
  return Math.min(5, Math.max(room.tier, distTier) + timeBoost);
}

export function resolveCircleGridWalls(
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  grid: Uint8Array,
  bounce = 0.35
): { x: number; y: number; vx: number; vy: number; hitWall: boolean } {
  let rx = x;
  let ry = y;
  let rvx = vx;
  let rvy = vy;
  let hitWall = false;

  const minCol = Math.max(0, Math.floor((rx - radius) / TILE_SIZE) - 1);
  const maxCol = Math.min(MAP_COLS - 1, Math.floor((rx + radius) / TILE_SIZE) + 1);
  const minRow = Math.max(0, Math.floor((ry - radius) / TILE_SIZE) - 1);
  const maxRow = Math.min(MAP_ROWS - 1, Math.floor((ry + radius) / TILE_SIZE) + 1);

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (grid[row * MAP_COLS + col] !== 1) continue;
      const bx = col * TILE_SIZE;
      const by = row * TILE_SIZE;
      const closestX = Math.max(bx, Math.min(rx, bx + TILE_SIZE));
      const closestY = Math.max(by, Math.min(ry, by + TILE_SIZE));
      const dx = rx - closestX;
      const dy = ry - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < radius * radius) {
        hitWall = true;
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = radius - dist;
          rx += nx * overlap;
          ry += ny * overlap;
          const dot = rvx * nx + rvy * ny;
          if (dot < 0) {
            rvx -= (1 + bounce) * dot * nx;
            rvy -= (1 + bounce) * dot * ny;
          }
        } else {
          const leftPen = rx - bx;
          const rightPen = bx + TILE_SIZE - rx;
          const topPen = ry - by;
          const botPen = by + TILE_SIZE - ry;
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) {
            rx = bx - radius;
            rvx = -Math.abs(rvx) * bounce;
          } else if (minPen === rightPen) {
            rx = bx + TILE_SIZE + radius;
            rvx = Math.abs(rvx) * bounce;
          } else if (minPen === topPen) {
            ry = by - radius;
            rvy = -Math.abs(rvy) * bounce;
          } else {
            ry = by + TILE_SIZE + radius;
            rvy = Math.abs(rvy) * bounce;
          }
        }
      }
    }
  }

  return { x: rx, y: ry, vx: rvx, vy: rvy, hitWall };
}

export function pointHitsGridWall(
  px: number,
  py: number,
  radius: number,
  grid: Uint8Array
): boolean {
  const minCol = Math.floor((px - radius) / TILE_SIZE);
  const maxCol = Math.floor((px + radius) / TILE_SIZE);
  const minRow = Math.floor((py - radius) / TILE_SIZE);
  const maxRow = Math.floor((py + radius) / TILE_SIZE);

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (isWallTile(grid, col, row)) {
        const bx = col * TILE_SIZE;
        const by = row * TILE_SIZE;
        const cx = Math.max(bx, Math.min(px, bx + TILE_SIZE));
        const cy = Math.max(by, Math.min(py, by + TILE_SIZE));
        const dx = px - cx;
        const dy = py - cy;
        if (dx * dx + dy * dy <= radius * radius) {
          return true;
        }
      }
    }
  }
  return false;
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  grid: Uint8Array
): boolean {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.ceil(dist / 24));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = x1 + (x2 - x1) * t;
    const sy = y1 + (y2 - y1) * t;
    const col = Math.floor(sx / TILE_SIZE);
    const row = Math.floor(sy / TILE_SIZE);
    if (isWallTile(grid, col, row)) return false;
  }
  return true;
}

export function buildFlowDistanceField(
  targetX: number,
  targetY: number,
  grid: Uint8Array,
  outDist: Int16Array,
  queue: Int32Array
) {
  outDist.fill(-1);
  const startCol = Math.max(1, Math.min(MAP_COLS - 2, Math.floor(targetX / TILE_SIZE)));
  const startRow = Math.max(1, Math.min(MAP_ROWS - 2, Math.floor(targetY / TILE_SIZE)));
  const startIdx = startRow * MAP_COLS + startCol;
  if (grid[startIdx] === 1) return;

  let head = 0;
  let tail = 0;
  outDist[startIdx] = 0;
  queue[tail++] = startIdx;

  while (head < tail) {
    const idx = queue[head++];
    const d = outDist[idx];
    if (d >= 36) continue;
    const col = idx % MAP_COLS;
    const row = (idx - col) / MAP_COLS;

    const neighbors = [
      col > 0 ? idx - 1 : -1,
      col < MAP_COLS - 1 ? idx + 1 : -1,
      row > 0 ? idx - MAP_COLS : -1,
      row < MAP_ROWS - 1 ? idx + MAP_COLS : -1,
    ];
    for (let i = 0; i < 4; i++) {
      const nIdx = neighbors[i];
      if (nIdx >= 0 && grid[nIdx] === 0 && outDist[nIdx] === -1) {
        outDist[nIdx] = d + 1;
        queue[tail++] = nIdx;
      }
    }
  }
}

export function sampleFlowDirection(
  x: number,
  y: number,
  flowDist: Int16Array
): { fx: number; fy: number; reachable: boolean } {
  const col = Math.max(1, Math.min(MAP_COLS - 2, Math.floor(x / TILE_SIZE)));
  const row = Math.max(1, Math.min(MAP_ROWS - 2, Math.floor(y / TILE_SIZE)));
  const centerIdx = row * MAP_COLS + col;
  const centerD = flowDist[centerIdx];
  if (centerD <= 0) {
    return { fx: 0, fy: 0, reachable: centerD === 0 };
  }

  let bestCol = col;
  let bestRow = row;
  let bestD = centerD;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nc = col + dx;
      const nr = row + dy;
      if (nc < 0 || nc >= MAP_COLS || nr < 0 || nr >= MAP_ROWS) continue;
      // Prevent diagonal corner cutting through solid wall corners
      if (dx !== 0 && dy !== 0) {
        if (flowDist[row * MAP_COLS + nc] === -1 || flowDist[nr * MAP_COLS + col] === -1) {
          continue;
        }
      }
      const nd = flowDist[nr * MAP_COLS + nc];
      if (nd >= 0 && nd < bestD) {
        bestD = nd;
        bestCol = nc;
        bestRow = nr;
      }
    }
  }

  if (bestCol === col && bestRow === row) {
    return { fx: 0, fy: 0, reachable: false };
  }

  const targetCenterX = (bestCol + 0.5) * TILE_SIZE;
  const targetCenterY = (bestRow + 0.5) * TILE_SIZE;
  const vx = targetCenterX - x;
  const vy = targetCenterY - y;
  const len = Math.hypot(vx, vy) || 1;
  return { fx: vx / len, fy: vy / len, reachable: true };
}

export function findSpawnSpotAroundPlayer(
  playerX: number,
  playerY: number,
  grid: Uint8Array,
  minDist = 360,
  maxDist = 820
): { x: number; y: number } | null {
  for (let attempt = 0; attempt < 36; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * (maxDist - minDist);
    const cx = playerX + Math.cos(angle) * dist;
    const cy = playerY + Math.sin(angle) * dist;
    const col = Math.floor(cx / TILE_SIZE);
    const row = Math.floor(cy / TILE_SIZE);
    if (col < 1 || col >= MAP_COLS - 1 || row < 1 || row >= MAP_ROWS - 1) continue;
    if (grid[row * MAP_COLS + col] !== 0) continue;
    // Keep away from hugging wall corners
    const tx = (col + 0.5) * TILE_SIZE;
    const ty = (row + 0.5) * TILE_SIZE;
    if (!pointHitsGridWall(tx, ty, 18, grid)) {
      return { x: tx, y: ty };
    }
  }
  return null;
}

export function isWeaponUnlocked(unlocked: readonly WeaponId[], id: WeaponId): boolean {
  return unlocked.includes(id);
}
