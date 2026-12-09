export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type WeaponId = 'scrap_pistol' | 'blaster' | 'shotgun' | 'smg' | 'railgun';

export type EnemyType =
  | 'zombie'
  | 'brute'
  | 'alien'
  | 'stalker'
  | 'drone'
  | 'inferno'
  | 'robot'
  | 'mechbot';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  role: string;
  keyHint: string;
  fireInterval: number;
  recoilImpulse: number;
  bulletSpeed: number;
  pellets: number;
  spreadRad: number;
  damage: number;
  bulletRadius: number;
  piercing: boolean;
  color: string;
  muzzleColor: string;
}

export interface ObstacleBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WeaponCrateSpec {
  id: string;
  weaponId: WeaponId;
  x: number;
  y: number;
  collected: boolean;
  zoneName: string;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  aimAngle: number;
  weaponId: WeaponId;
  unlockedWeapons: WeaponId[];
  fireCooldown: number;
  invulnTimer: number;
  hitFlashTimer: number;
  gunKickOffset: number;
  squashX: number;
  squashY: number;
  distanceMoved: number;
}

export interface EnemyState {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  hitFlashTimer: number;
  attackCooldown: number;
  telegraphTimer: number;
  telegraphDuration: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  orbitSign: number;
  phaseOffset: number;
  distanceMoved: number;
  koTimer: number;
  koDuration: number;
  koVx: number;
  koVy: number;
  dead: boolean;
}

export interface ProjectileState {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  isFireball: boolean;
  piercing: boolean;
  hitIds: number[];
}

export interface PickupState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  healAmount: number;
  life: number;
  bobPhase: number;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

export interface FloatingTextSlot {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  score: number;
  bestLocalScore: number;
  wave: number;
  zoneName: string;
  kills: number;
  combo: number;
  shotsFired: number;
  durationSeconds: number;
  weaponId: WeaponId;
  unlockedWeapons: WeaponId[];
  totalWeaponCrates: number;
  cratesCollected: number;
  muted: boolean;
  enemiesRemaining: number;
  bannerText: string;
}
