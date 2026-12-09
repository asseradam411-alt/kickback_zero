import type { EnemyState, EnemyType, WeaponId, WeaponSpec } from './types.ts';
import { hasLineOfSight, sampleFlowDirection, SECTOR_GRID } from './world.ts';

export const PLAYER_RADIUS = 16;
export const MAX_PLAYER_HP = 100;
export const MAX_PLAYER_SPEED = 680;
export const PLAYER_DAMPING = 3.0;

export const WEAPON_ORDER: WeaponId[] = ['scrap_pistol', 'blaster', 'shotgun', 'smg', 'railgun'];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  scrap_pistol: {
    id: 'scrap_pistol',
    name: 'Scrap Pistol',
    role: 'Weak Starter',
    keyHint: '1',
    fireInterval: 0.3,
    recoilImpulse: 205,
    bulletSpeed: 650,
    pellets: 1,
    spreadRad: 0.05,
    damage: 16,
    bulletRadius: 4,
    piercing: false,
    color: '#cbd5e1',
    muzzleColor: '#f1f5f9',
  },
  blaster: {
    id: 'blaster',
    name: 'Pulse Blaster',
    role: 'Balanced Plasma',
    keyHint: '2',
    fireInterval: 0.2,
    recoilImpulse: 255,
    bulletSpeed: 790,
    pellets: 1,
    spreadRad: 0.03,
    damage: 28,
    bulletRadius: 5,
    piercing: false,
    color: '#38bdf8',
    muzzleColor: '#bae6fd',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Flak Cannon',
    role: 'Heavy Kick Dash',
    keyHint: '3',
    fireInterval: 0.54,
    recoilImpulse: 455,
    bulletSpeed: 710,
    pellets: 5,
    spreadRad: 0.35,
    damage: 20,
    bulletRadius: 4,
    piercing: false,
    color: '#f59e0b',
    muzzleColor: '#fde68a',
  },
  smg: {
    id: 'smg',
    name: 'Thruster SMG',
    role: 'Corridor Glide',
    keyHint: '4',
    fireInterval: 0.095,
    recoilImpulse: 148,
    bulletSpeed: 840,
    pellets: 1,
    spreadRad: 0.1,
    damage: 16,
    bulletRadius: 4,
    piercing: false,
    color: '#34d399',
    muzzleColor: '#a7f3d0',
  },
  railgun: {
    id: 'railgun',
    name: 'Plasma Railgun',
    role: 'Piercing Mega Kick',
    keyHint: '5',
    fireInterval: 0.62,
    recoilImpulse: 520,
    bulletSpeed: 1080,
    pellets: 1,
    spreadRad: 0.005,
    damage: 78,
    bulletRadius: 6,
    piercing: true,
    color: '#e879f9',
    muzzleColor: '#fae8ff',
  },
};

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt < 0) return 0;
  return Math.min(rawDt, 0.05);
}

export function computeAimAngle(fromX: number, fromY: number, toX: number, toY: number): number {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (dx === 0 && dy === 0) return 0;
  return Math.atan2(dy, dx);
}

export function computeRecoilImpulse(aimAngle: number, recoilStrength: number): { dvx: number; dvy: number } {
  return {
    dvx: -Math.cos(aimAngle) * recoilStrength,
    dvy: -Math.sin(aimAngle) * recoilStrength,
  };
}

export function applyVelocityAndDamping(
  vx: number,
  vy: number,
  damping: number,
  dt: number,
  maxSpeed = MAX_PLAYER_SPEED
): { vx: number; vy: number } {
  const decay = Math.exp(-damping * dt);
  let nx = vx * decay;
  let ny = vy * decay;
  const speed = Math.hypot(nx, ny);
  if (speed > maxSpeed && speed > 0) {
    const scale = maxSpeed / speed;
    nx *= scale;
    ny *= scale;
  }
  if (Math.abs(nx) < 1.5) nx = 0;
  if (Math.abs(ny) < 1.5) ny = 0;
  return { vx: nx, vy: ny };
}

export function computeEnemyVelocity(
  enemy: Pick<
    EnemyState,
    'type' | 'x' | 'y' | 'speed' | 'orbitSign' | 'phaseOffset' | 'telegraphTimer' | 'dashTimer' | 'dashDirX' | 'dashDirY'
  >,
  playerX: number,
  playerY: number,
  playerVx: number,
  playerVy: number,
  flowDist: Int16Array,
  timeSec: number,
  grid: Uint8Array = SECTOR_GRID
): { vx: number; vy: number } {
  const dx = playerX - enemy.x;
  const dy = playerY - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const dirX = dx / dist;
  const dirY = dy / dist;
  const perpX = -dirY * enemy.orbitSign;
  const perpY = dirX * enemy.orbitSign;

  const canSee = dist < 680 && hasLineOfSight(enemy.x, enemy.y, playerX, playerY, grid);

  // When blocked by sector walls/corners, follow the BFS corridor flow field
  if (!canSee && enemy.dashTimer <= 0 && enemy.telegraphTimer <= 0) {
    const flow = sampleFlowDirection(enemy.x, enemy.y, flowDist);
    if (flow.reachable && (flow.fx !== 0 || flow.fy !== 0)) {
      const weave = enemy.type === 'alien' || enemy.type === 'stalker'
        ? Math.sin(timeSec * 4.5 + enemy.phaseOffset) * 0.2
        : 0;
      const sx = flow.fx + (-flow.fy * enemy.orbitSign) * weave;
      const sy = flow.fy + (flow.fx * enemy.orbitSign) * weave;
      const sLen = Math.hypot(sx, sy) || 1;
      return { vx: (sx / sLen) * enemy.speed, vy: (sy / sLen) * enemy.speed };
    }
  }

  if (enemy.type === 'drone' || enemy.type === 'inferno') {
    if (enemy.telegraphTimer > 0) {
      return { vx: perpX * enemy.speed * 0.25, vy: perpY * enemy.speed * 0.25 };
    }
    let radial = 0;
    const preferredMax = enemy.type === 'inferno' ? 340 : 300;
    const preferredMin = enemy.type === 'inferno' ? 210 : 175;
    if (dist > preferredMax) radial = 1;
    else if (dist < preferredMin) radial = -0.9;
    const sx = dirX * radial + perpX * 0.85;
    const sy = dirY * radial + perpY * 0.85;
    const sLen = Math.hypot(sx, sy) || 1;
    return { vx: (sx / sLen) * enemy.speed, vy: (sy / sLen) * enemy.speed };
  }

  if (enemy.type === 'robot' || enemy.type === 'mechbot') {
    if (enemy.dashTimer > 0) {
      return {
        vx: enemy.dashDirX * enemy.speed * 2.2,
        vy: enemy.dashDirY * enemy.speed * 2.2,
      };
    }
    if (enemy.telegraphTimer > 0) {
      return { vx: 0, vy: 0 };
    }
    const leadTime = Math.min(0.45, dist / 500);
    const targetX = playerX + playerVx * leadTime;
    const targetY = playerY + playerVy * leadTime;
    const ldx = targetX - enemy.x;
    const ldy = targetY - enemy.y;
    const ldist = Math.hypot(ldx, ldy) || 1;
    const hoverWave = Math.sin(timeSec * 4.5 + enemy.phaseOffset) * 0.26;
    const sx = ldx / ldist + perpX * hoverWave;
    const sy = ldy / ldist + perpY * hoverWave;
    const sLen = Math.hypot(sx, sy) || 1;
    return { vx: (sx / sLen) * enemy.speed, vy: (sy / sLen) * enemy.speed };
  }

  if (enemy.type === 'alien' || enemy.type === 'stalker') {
    const freq = enemy.type === 'stalker' ? 6.4 : 5.0;
    const weave = Math.sin(timeSec * freq + enemy.phaseOffset) * 0.85;
    const flankBias = dist > 140 ? 0.5 : 0.15;
    const sx = dirX + perpX * (weave + flankBias);
    const sy = dirY + perpY * (weave + flankBias);
    const sLen = Math.hypot(sx, sy) || 1;
    return { vx: (sx / sLen) * enemy.speed, vy: (sy / sLen) * enemy.speed };
  }

  // Zombie & Armored Brute: steady pursuit with close-range lunge
  const lunge = dist < 90 ? 1.25 : 1;
  return {
    vx: dirX * enemy.speed * lunge,
    vy: dirY * enemy.speed * lunge,
  };
}

export interface ZoneEncounterConfig {
  maxActiveEnemies: number;
  spawnInterval: number;
  speedMultiplier: number;
  hpMultiplier: number;
  damageMultiplier: number;
  maxActiveFireballs: number;
  pool: EnemyType[];
}

export function getWaveKillQuota(wave: number): number {
  const w = Math.max(1, Math.floor(wave));
  return 4 + w * 2;
}

export function computeWaveEncounterConfig(
  wave: number,
  zoneTier: number,
  cratesCollected: number
): ZoneEncounterConfig {
  const w = Math.max(1, Math.floor(wave));
  const z = Math.max(1, Math.min(5, Math.floor(zoneTier)));
  const zoneBonus = Math.max(0, z - 1);

  const maxActiveEnemies = Math.min(30, 3 + w * 2 + zoneBonus + cratesCollected);
  const spawnInterval = Math.max(0.28, 1.9 - (w - 1) * 0.18 - zoneBonus * 0.08);
  const speedMultiplier = Math.min(1.9, 0.84 + (w - 1) * 0.09 + zoneBonus * 0.04);
  const hpMultiplier = 0.78 + (w - 1) * 0.24 + zoneBonus * 0.12 + cratesCollected * 0.05;
  const damageMultiplier = 0.8 + (w - 1) * 0.14 + zoneBonus * 0.07;
  const maxActiveFireballs = Math.min(12, 1 + w + Math.floor(zoneBonus / 2));

  const threat = Math.max(w, z);
  const pool: EnemyType[] = ['zombie', 'zombie', 'alien', 'drone'];
  if (threat >= 2) pool.push('robot', 'brute', 'alien', 'drone');
  if (threat >= 3) pool.push('stalker', 'inferno', 'robot', 'brute');
  if (threat >= 4) pool.push('mechbot', 'inferno', 'stalker', 'mechbot');
  if (w >= 5) pool.push('stalker', 'inferno', 'mechbot', 'brute');

  return {
    maxActiveEnemies,
    spawnInterval,
    speedMultiplier,
    hpMultiplier,
    damageMultiplier,
    maxActiveFireballs,
    pool,
  };
}

export function computeZoneEncounterConfig(zoneTier: number, cratesCollected: number): ZoneEncounterConfig {
  return computeWaveEncounterConfig(zoneTier, zoneTier, cratesCollected);
}

export function applyPlayerDamage(currentHp: number, damage: number): number {
  return Math.max(0, Math.round(currentHp - Math.max(0, damage)));
}

export function computeKillScore(type: EnemyType, combo: number): number {
  const baseByType: Record<EnemyType, number> = {
    zombie: 90,
    alien: 130,
    drone: 150,
    robot: 180,
    brute: 220,
    stalker: 260,
    inferno: 280,
    mechbot: 340,
  };
  const multiplier = Math.min(5, 1 + Math.max(0, combo - 1) * 0.25);
  return Math.round(baseByType[type] * multiplier);
}
