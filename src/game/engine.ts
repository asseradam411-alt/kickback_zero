import { retroAudio } from './audio.ts';
import {
  MAX_PLAYER_HP,
  PLAYER_DAMPING,
  PLAYER_RADIUS,
  WEAPONS,
  applyPlayerDamage,
  applyVelocityAndDamping,
  clampDt,
  computeAimAngle,
  computeEnemyVelocity,
  computeKillScore,
  computeRecoilImpulse,
  computeWaveEncounterConfig,
  getWaveKillQuota,
} from './physics.ts';
import { getPixelSpriteSheet, type PixelSpriteSheet } from './sprites.ts';
import type {
  EnemyState,
  EnemyType,
  FloatingTextSlot,
  GamePhase,
  HudSnapshot,
  ParticleSlot,
  PickupState,
  PlayerState,
  ProjectileState,
  WeaponCrateSpec,
  WeaponId,
} from './types.ts';
import {
  MAP_COLS,
  MAP_ROWS,
  SECTOR_GRID,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  buildFlowDistanceField,
  computeZoneTierAt,
  createInitialWeaponCrates,
  findSpawnSpotAroundPlayer,
  getPlayerSpawnPoint,
  getRoomForPoint,
  isWeaponUnlocked,
  pointHitsGridWall,
  resolveCircleGridWalls,
} from './world.ts';

const PARTICLE_CAP = 320;
const PROJECTILE_CAP = 200;
const PICKUP_CAP = 24;
const TEXT_CAP = 32;
const VIEW_WORLD_HEIGHT = 820;

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
  onHealthRefUpdate?: (hp: number, maxHp: number) => void;
  onGameOver?: (finalSnapshot: HudSnapshot) => void;
}

export class RecoilGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapBaseCanvas: HTMLCanvasElement | null = null;
  private worldBaseCanvas: HTMLCanvasElement | null = null;
  private sprites: PixelSpriteSheet;
  private callbacks: EngineCallbacks;

  private phase: GamePhase = 'title';
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedSimSec = 0;
  private elapsedRunSec = 0;

  private canvasRect: DOMRect | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private camX = 0;
  private camY = 0;
  private pointerClientX = 0;
  private pointerClientY = 0;
  private hasPointerMoved = false;
  private pointerWorldX = 0;
  private pointerWorldY = 0;
  private mouseDown = false;
  private shootBuffered = 0;

  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private muzzleFlashTimer = 0;
  private damageFlashTimer = 0;
  private gameOverPendingTimer = 0;
  private bannerTimer = 0;
  private bannerText = '';

  private player: PlayerState;
  private weaponCrates: WeaponCrateSpec[] = createInitialWeaponCrates();
  private cratesCollected = 0;
  private enemies: EnemyState[] = [];
  private nextEnemyId = 1;
  private projectiles: ProjectileState[] = [];
  private pickups: PickupState[] = [];
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private floatingTexts: FloatingTextSlot[] = [];
  private textCursor = 0;

  private flowDist = new Int16Array(MAP_COLS * MAP_ROWS);
  private flowQueue = new Int32Array(MAP_COLS * MAP_ROWS);
  private flowTimer = 0;

  private score = 0;
  private bestLocalScore = 0;
  private wave = 1;
  private waveKills = 0;
  private zoneTier = 1;
  private lastZoneName = 'Dawn Crater Pad';
  private kills = 0;
  private combo = 0;
  private comboTimer = 0;
  private shotsFired = 0;
  private spawnTimer = 0.8;

  private lastPublishedSig = '';
  private ambientActors: Array<{ type: EnemyType; x: number; y: number; vx: number; vy: number; phase: number }> = [];

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks, bestLocalScore = 0) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D rendering context.');
    }
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    this.sprites = getPixelSpriteSheet();
    this.callbacks = callbacks;
    this.bestLocalScore = bestLocalScore;

    for (let i = 0; i < PARTICLE_CAP; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 1,
        color: '#ffffff',
        gravity: 0,
      });
    }

    for (let i = 0; i < PROJECTILE_CAP; i++) {
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 4,
        damage: 10,
        life: 0,
        color: '#cbd5e1',
        isFireball: false,
        piercing: false,
        hitIds: [],
      });
    }

    for (let i = 0; i < PICKUP_CAP; i++) {
      this.pickups.push({
        active: false,
        x: 0,
        y: 0,
        radius: 14,
        healAmount: 20,
        life: 0,
        bobPhase: 0,
      });
    }

    for (let i = 0; i < TEXT_CAP; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -30,
        text: '',
        color: '#ffffff',
        life: 0,
        maxLife: 0.7,
      });
    }

    this.player = this.createFreshPlayer();
    this.pointerWorldX = this.player.x + 220;
    this.pointerWorldY = this.player.y;
    this.centerCameraOn(this.player.x, this.player.y);
    this.seedAmbientActors();
    this.syncBodyState();
    this.bindEvents();
    this.updateCanvasResolution();
    this.publishHud(true);
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null) {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  private createFreshPlayer(): PlayerState {
    const spawn = getPlayerSpawnPoint();
    return {
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      radius: PLAYER_RADIUS,
      hp: MAX_PLAYER_HP,
      maxHp: MAX_PLAYER_HP,
      aimAngle: 0,
      weaponId: 'scrap_pistol',
      unlockedWeapons: ['scrap_pistol'],
      fireCooldown: 0,
      invulnTimer: 0,
      hitFlashTimer: 0,
      gunKickOffset: 0,
      squashX: 1,
      squashY: 1,
      distanceMoved: 0,
    };
  }

  private seedAmbientActors() {
    const spawn = getPlayerSpawnPoint();
    this.ambientActors = [
      { type: 'drone', x: spawn.x + 240, y: spawn.y - 120, vx: -40, vy: 28, phase: 0.4 },
      { type: 'inferno', x: spawn.x + 310, y: spawn.y + 110, vx: 32, vy: -26, phase: 1.9 },
      { type: 'robot', x: spawn.x + 360, y: spawn.y - 20, vx: -48, vy: -22, phase: 2.7 },
      { type: 'stalker', x: spawn.x + 220, y: spawn.y + 140, vx: 42, vy: 32, phase: 1.1 },
      { type: 'brute', x: spawn.x + 270, y: spawn.y + 180, vx: -26, vy: -18, phase: 3.3 },
    ];
  }

  private updateCanvasResolution() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvasRect = rect;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(320, Math.round(rect.width * dpr));
    const targetH = Math.max(200, Math.round(rect.height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  private getCameraScale(): number {
    const h = this.canvas.height || 900;
    return h / VIEW_WORLD_HEIGHT;
  }

  private centerCameraOn(wx: number, wy: number) {
    const scale = this.getCameraScale();
    const viewW = (this.canvas.width || 1440) / scale;
    const viewH = (this.canvas.height || 900) / scale;
    this.camX = Math.max(0, Math.min(WORLD_WIDTH - viewW, wx - viewW / 2));
    this.camY = Math.max(0, Math.min(WORLD_HEIGHT - viewH, wy - viewH / 2));
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvasRect || this.canvas.getBoundingClientRect();
    const dpr = (this.canvas.width || 1) / Math.max(1, rect.width);
    const canvasX = (clientX - rect.left) * dpr;
    const canvasY = (clientY - rect.top) * dpr;
    const scale = this.getCameraScale();
    return {
      x: this.camX + canvasX / scale,
      y: this.camY + canvasY / scale,
    };
  }

  private onMouseMove = (e: MouseEvent) => {
    this.hasPointerMoved = true;
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorldX = world.x;
    this.pointerWorldY = world.y;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (this.phase !== 'playing') return;
    this.hasPointerMoved = true;
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorldX = world.x;
    this.pointerWorldY = world.y;
    this.mouseDown = true;
    this.shootBuffered = 0.12;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  };

  private onWindowBlur = () => {
    this.mouseDown = false;
    this.shootBuffered = 0;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.mouseDown = false;
      this.shootBuffered = 0;
    }
  };

  private bindEvents() {
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.updateCanvasResolution();
      });
      this.resizeObserver.observe(this.canvas);
    }
  }

  public destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
  }

  public startLoop() {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = clampDt(rawDt);
      this.update(dt);
      this.render();
      this.renderMinimap();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private syncBodyState() {
    document.body.dataset.state = this.phase;
  }

  public setBestLocalScore(score: number) {
    if (score > this.bestLocalScore) {
      this.bestLocalScore = score;
      this.publishHud(true);
    }
  }

  public setWeapon(weaponId: WeaponId) {
    if (!isWeaponUnlocked(this.player.unlockedWeapons, weaponId)) return;
    if (this.player.weaponId === weaponId) return;
    this.player.weaponId = weaponId;
    this.publishHud(true);
  }

  public toggleMute(): boolean {
    const next = !retroAudio.isMuted();
    retroAudio.setMuted(next);
    this.publishHud(true);
    return next;
  }

  public startGame() {
    this.player = this.createFreshPlayer();
    this.weaponCrates = createInitialWeaponCrates();
    this.cratesCollected = 0;
    this.enemies = [];
    this.projectiles.forEach((p) => {
      p.active = false;
    });
    this.pickups.forEach((p) => {
      p.active = false;
    });
    this.particles.forEach((p) => {
      p.active = false;
    });
    this.floatingTexts.forEach((t) => {
      t.active = false;
    });

    this.score = 0;
    this.wave = 1;
    this.waveKills = 0;
    this.zoneTier = 1;
    this.lastZoneName = 'Dawn Crater Pad';
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.shotsFired = 0;
    this.elapsedRunSec = 0;
    this.spawnTimer = 1.1;
    this.flowTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.muzzleFlashTimer = 0;
    this.damageFlashTimer = 0;
    this.gameOverPendingTimer = 0;
    this.bannerText = 'WAVE 1 · DAWN CRATER PAD';
    this.bannerTimer = 2.6;
    this.mouseDown = false;
    this.shootBuffered = 0;

    this.centerCameraOn(this.player.x, this.player.y);
    if (!this.hasPointerMoved) {
      this.pointerWorldX = this.player.x + 220;
      this.pointerWorldY = this.player.y;
    }

    buildFlowDistanceField(this.player.x, this.player.y, SECTOR_GRID, this.flowDist, this.flowQueue);

    // Spawn 2 approachable Wave 1 opening enemies in adjacent corridors
    this.spawnEnemyInWorld(1, 1);
    this.spawnEnemyInWorld(1, 1);

    this.phase = 'playing';
    this.syncBodyState();
    this.callbacks.onHealthRefUpdate?.(this.player.hp, this.player.maxHp);
    this.publishHud(true);
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.mouseDown = false;
    this.shootBuffered = 0;
    this.syncBodyState();
    this.publishHud(true);
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.mouseDown = false;
    this.shootBuffered = 0;
    this.syncBodyState();
    this.publishHud(true);
  }

  public returnToTitle() {
    this.phase = 'title';
    this.mouseDown = false;
    this.shootBuffered = 0;
    this.player = this.createFreshPlayer();
    this.centerCameraOn(this.player.x, this.player.y);
    this.seedAmbientActors();
    this.syncBodyState();
    this.publishHud(true);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private spawnEnemyInWorld(wave: number, tier: number) {
    const spot = findSpawnSpotAroundPlayer(this.player.x, this.player.y, SECTOR_GRID, 360, 820);
    if (!spot) return;

    const cfg = computeWaveEncounterConfig(wave, tier, this.cratesCollected);
    const type = cfg.pool[Math.floor(Math.random() * cfg.pool.length)];

    const stats: Record<EnemyType, { hp: number; speed: number; radius: number; damage: number }> = {
      zombie: { hp: 36, speed: 84, radius: 15, damage: 12 },
      brute: { hp: 108, speed: 74, radius: 20, damage: 20 },
      alien: { hp: 40, speed: 124, radius: 14, damage: 13 },
      stalker: { hp: 96, speed: 148, radius: 16, damage: 22 },
      drone: { hp: 38, speed: 96, radius: 15, damage: 14 },
      inferno: { hp: 92, speed: 108, radius: 18, damage: 18 },
      robot: { hp: 56, speed: 112, radius: 16, damage: 18 },
      mechbot: { hp: 136, speed: 122, radius: 20, damage: 24 },
    };
    const st = stats[type];

    this.enemies.push({
      id: this.nextEnemyId++,
      type,
      x: spot.x,
      y: spot.y,
      vx: 0,
      vy: 0,
      radius: st.radius,
      hp: Math.round(st.hp * cfg.hpMultiplier),
      maxHp: Math.round(st.hp * cfg.hpMultiplier),
      speed: st.speed * cfg.speedMultiplier,
      damage: Math.max(6, Math.round(st.damage * cfg.damageMultiplier)),
      hitFlashTimer: 0,
      attackCooldown: 1.2 + Math.random() * 1.4,
      telegraphTimer: 0,
      telegraphDuration: type === 'drone' || type === 'inferno' ? 0.55 : 0.45,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
      orbitSign: Math.random() < 0.5 ? 1 : -1,
      phaseOffset: Math.random() * Math.PI * 2,
      distanceMoved: 0,
      koTimer: 0,
      koDuration: 0.28,
      koVx: 0,
      koVy: 0,
      dead: false,
    });
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    life: number,
    color: string,
    gravity = 0
  ) {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.life = life;
    slot.maxLife = life;
    slot.color = color;
    slot.gravity = gravity;
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speedMin: number, speedMax: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.spawnParticle(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        2 + Math.floor(Math.random() * 3),
        0.24 + Math.random() * 0.24,
        color
      );
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string) {
    const slot = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % TEXT_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -34;
    slot.text = text;
    slot.color = color;
    slot.life = 0.85;
    slot.maxLife = 0.85;
  }

  private spawnProjectile(
    fromPlayer: boolean,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    damage: number,
    color: string,
    isFireball = false,
    piercing = false
  ) {
    for (let i = 0; i < PROJECTILE_CAP; i++) {
      const p = this.projectiles[i];
      if (!p.active) {
        p.active = true;
        p.fromPlayer = fromPlayer;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.radius = radius;
        p.damage = damage;
        p.life = fromPlayer ? 1.45 : 3.2;
        p.color = color;
        p.isFireball = isFireball;
        p.piercing = piercing;
        p.hitIds.length = 0;
        return;
      }
    }
  }

  private spawnPickup(x: number, y: number) {
    for (let i = 0; i < PICKUP_CAP; i++) {
      const pk = this.pickups[i];
      if (!pk.active) {
        pk.active = true;
        pk.x = x;
        pk.y = y;
        pk.radius = 14;
        pk.healAmount = 20;
        pk.life = 16;
        pk.bobPhase = Math.random() * Math.PI * 2;
        return;
      }
    }
  }

  private firePlayerGun() {
    const spec = WEAPONS[this.player.weaponId];
    const angle = this.player.aimAngle;
    const muzzleDist = 24;
    const mx = this.player.x + Math.cos(angle) * muzzleDist;
    const my = this.player.y + Math.sin(angle) * muzzleDist;

    for (let i = 0; i < spec.pellets; i++) {
      const offset =
        spec.pellets === 1
          ? (Math.random() - 0.5) * spec.spreadRad
          : (i / (spec.pellets - 1) - 0.5) * spec.spreadRad + (Math.random() - 0.5) * 0.04;
      const shotAngle = angle + offset;
      this.spawnProjectile(
        true,
        mx,
        my,
        Math.cos(shotAngle) * spec.bulletSpeed,
        Math.sin(shotAngle) * spec.bulletSpeed,
        spec.bulletRadius,
        spec.damage,
        spec.color,
        false,
        spec.piercing
      );
    }

    // Recoil propulsion in the exact opposite direction
    const recoil = computeRecoilImpulse(angle, spec.recoilImpulse);
    this.player.vx += recoil.dvx;
    this.player.vy += recoil.dvy;
    const capped = applyVelocityAndDamping(this.player.vx, this.player.vy, 0, 0);
    this.player.vx = capped.vx;
    this.player.vy = capped.vy;

    this.player.fireCooldown = spec.fireInterval;
    this.player.gunKickOffset = 6;
    this.player.squashX = 1.18;
    this.player.squashY = 0.84;
    this.muzzleFlashTimer = 0.055;
    this.shakeTrauma = Math.min(
      1,
      this.shakeTrauma + (spec.id === 'shotgun' || spec.id === 'railgun' ? 0.34 : 0.12)
    );
    this.shotsFired++;

    for (let i = 0; i < 4; i++) {
      const a = angle + (Math.random() - 0.5) * 0.65;
      const spd = 120 + Math.random() * 140;
      this.spawnParticle(mx, my, Math.cos(a) * spd, Math.sin(a) * spd, 3, 0.16, spec.muzzleColor);
    }
    const backAngle = angle + Math.PI;
    for (let i = 0; i < 4; i++) {
      const a = backAngle + (Math.random() - 0.5) * 0.7;
      const spd = 60 + Math.random() * 90;
      this.spawnParticle(
        this.player.x + Math.cos(backAngle) * 10,
        this.player.y + Math.sin(backAngle) * 10,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        3,
        0.25,
        Math.random() < 0.5 ? '#c2845e' : '#fb923c'
      );
    }

    retroAudio.playShoot(spec.id);
  }

  private damagePlayer(amount: number, knockX: number, knockY: number) {
    if (this.player.invulnTimer > 0 || this.gameOverPendingTimer > 0) return;
    this.player.hp = applyPlayerDamage(this.player.hp, amount);
    this.player.invulnTimer = 0.75;
    this.player.hitFlashTimer = 0.12;
    this.damageFlashTimer = 0.25;
    this.hitstopTimer = 0.05;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
    this.player.vx += knockX;
    this.player.vy += knockY;
    this.combo = 0;

    this.spawnBurst(this.player.x, this.player.y, 14, '#ef4444', 70, 220);
    this.spawnFloatingText(this.player.x, this.player.y - 24, `-${amount}`, '#f87171');
    retroAudio.playPlayerHurt();

    this.callbacks.onHealthRefUpdate?.(this.player.hp, this.player.maxHp);

    if (this.player.hp <= 0) {
      this.gameOverPendingTimer = 0.45;
    }
    this.publishHud(true);
  }

  private update(dt: number) {
    this.elapsedSimSec += dt;

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.bannerTimer <= 0 && this.bannerText) {
      this.bannerText = '';
    }

    if (this.phase === 'title') {
      const spawn = getPlayerSpawnPoint();
      this.player.x = spawn.x + 80;
      this.player.y = spawn.y + Math.sin(this.elapsedSimSec * 1.8) * 6;
      this.centerCameraOn(this.player.x + 120, this.player.y);

      if (this.hasPointerMoved) {
        const world = this.screenToWorld(this.pointerClientX, this.pointerClientY);
        this.pointerWorldX = world.x;
        this.pointerWorldY = world.y;
      } else {
        this.pointerWorldX = this.player.x + 240;
        this.pointerWorldY = this.player.y - 20;
      }
      this.player.aimAngle = computeAimAngle(this.player.x, this.player.y, this.pointerWorldX, this.pointerWorldY);
      for (const actor of this.ambientActors) {
        actor.x += actor.vx * dt;
        actor.y += actor.vy * dt;
        if (actor.x < spawn.x + 160 || actor.x > spawn.x + 420) actor.vx *= -1;
        if (actor.y < spawn.y - 190 || actor.y > spawn.y + 190) actor.vy *= -1;
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.gameOverPendingTimer > 0) {
      this.gameOverPendingTimer -= dt;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (this.gameOverPendingTimer <= 0) {
        this.phase = 'gameover';
        this.mouseDown = false;
        this.syncBodyState();
        if (this.score > this.bestLocalScore) {
          this.bestLocalScore = this.score;
        }
        const snap = this.buildSnapshot();
        this.publishHud(true);
        this.callbacks.onGameOver?.(snap);
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsedRunSec += dt;

    if (this.hasPointerMoved) {
      const world = this.screenToWorld(this.pointerClientX, this.pointerClientY);
      if (Number.isFinite(world.x) && Number.isFinite(world.y)) {
        this.pointerWorldX = world.x;
        this.pointerWorldY = world.y;
      }
    }
    this.player.aimAngle = computeAimAngle(this.player.x, this.player.y, this.pointerWorldX, this.pointerWorldY);

    this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    this.player.gunKickOffset = Math.max(0, this.player.gunKickOffset - dt * 38);
    this.player.squashX += (1 - this.player.squashX) * Math.min(1, dt * 14);
    this.player.squashY += (1 - this.player.squashY) * Math.min(1, dt * 14);
    this.shootBuffered = Math.max(0, this.shootBuffered - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    if ((this.mouseDown || this.shootBuffered > 0) && this.player.fireCooldown <= 0) {
      this.firePlayerGun();
      this.shootBuffered = 0;
    }

    const damped = applyVelocityAndDamping(this.player.vx, this.player.vy, PLAYER_DAMPING, dt);
    this.player.vx = damped.vx;
    this.player.vy = damped.vy;
    const prevX = this.player.x;
    const prevY = this.player.y;
    const nextPos = resolveCircleGridWalls(
      this.player.x + this.player.vx * dt,
      this.player.y + this.player.vy * dt,
      this.player.vx,
      this.player.vy,
      this.player.radius,
      SECTOR_GRID,
      0.42
    );
    this.player.x = nextPos.x;
    this.player.y = nextPos.y;
    this.player.vx = nextPos.vx;
    this.player.vy = nextPos.vy;
    this.player.distanceMoved += Math.hypot(this.player.x - prevX, this.player.y - prevY);

    // Smooth camera tracking with subtle mouse lookahead
    const scale = this.getCameraScale();
    const viewW = (this.canvas.width || 1440) / scale;
    const viewH = (this.canvas.height || 900) / scale;
    const lookX = Math.max(-90, Math.min(90, (this.pointerWorldX - this.player.x) * 0.16));
    const lookY = Math.max(-70, Math.min(70, (this.pointerWorldY - this.player.y) * 0.16));
    const targetCamX = Math.max(0, Math.min(WORLD_WIDTH - viewW, this.player.x + lookX - viewW / 2));
    const targetCamY = Math.max(0, Math.min(WORLD_HEIGHT - viewH, this.player.y + lookY - viewH / 2));
    const camLerp = Math.min(1, dt * 8.5);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    // Zone detection & escalation
    const currentRoom = getRoomForPoint(this.player.x, this.player.y);
    const nextTier = computeZoneTierAt(this.player.x, this.player.y, this.elapsedRunSec);
    if (currentRoom.name !== this.lastZoneName && currentRoom.id !== 'corridor') {
      this.lastZoneName = currentRoom.name;
      this.bannerText = `${currentRoom.name.toUpperCase()} · WAVE ${this.wave}`;
      this.bannerTimer = 2.2;
    }
    this.zoneTier = nextTier;

    // Weapon Crate Collection
    for (const crate of this.weaponCrates) {
      if (crate.collected) continue;
      const dist = Math.hypot(crate.x - this.player.x, crate.y - this.player.y);
      if (dist <= this.player.radius + 20) {
        crate.collected = true;
        this.cratesCollected++;
        const spec = WEAPONS[crate.weaponId];
        if (!isWeaponUnlocked(this.player.unlockedWeapons, crate.weaponId)) {
          this.player.unlockedWeapons = [...this.player.unlockedWeapons, crate.weaponId];
          this.player.weaponId = crate.weaponId;
          this.bannerText = `ACQUIRED ${spec.name.toUpperCase()} [${spec.keyHint}]`;
          this.bannerTimer = 2.4;
          this.spawnFloatingText(crate.x, crate.y - 20, `+ ${spec.name}`, '#fde047');
        } else {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
          this.score += 250;
          this.spawnFloatingText(crate.x, crate.y - 20, '+25 HP · +250', '#4ade80');
          this.callbacks.onHealthRefUpdate?.(this.player.hp, this.player.maxHp);
        }
        this.spawnBurst(crate.x, crate.y, 20, spec.color, 70, 240);
        retroAudio.playWeaponUnlock();
        this.publishHud(true);
      }
    }

    // Refresh corridor BFS flow field every 0.22s
    this.flowTimer -= dt;
    if (this.flowTimer <= 0) {
      this.flowTimer = 0.22;
      buildFlowDistanceField(this.player.x, this.player.y, SECTOR_GRID, this.flowDist, this.flowQueue);
    }

    // Dynamic enemy spawning around player's region, scaling every wave and deeper Mercury zone
    const encCfg = computeWaveEncounterConfig(this.wave, this.zoneTier, this.cratesCollected);
    // Despawn enemies that fell way too far behind (> 1450px) so active fights stay dense around the player
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.dead && Math.hypot(e.x - this.player.x, e.y - this.player.y) > 1450) {
        this.enemies.splice(i, 1);
      }
    }

    if (this.enemies.length < encCfg.maxActiveEnemies) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemyInWorld(this.wave, this.zoneTier);
        this.spawnTimer = encCfg.spawnInterval;
      }
    }

    let activeFireballs = 0;
    for (const p of this.projectiles) {
      if (p.active && p.isFireball) activeFireballs++;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        e.koTimer -= dt;
        e.x += e.koVx * dt;
        e.y += e.koVy * dt;
        e.koVx *= Math.exp(-5 * dt);
        e.koVy *= Math.exp(-5 * dt);
        if (e.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);

      // Fire Drone & Inferno Drone ranged fireball attacks
      if (e.type === 'drone' || e.type === 'inferno') {
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            const aim = computeAimAngle(e.x, e.y, this.player.x, this.player.y);
            const fireSpeed = (e.type === 'inferno' ? 305 : 260) + (this.wave - 1) * 18;
            if (e.type === 'inferno') {
              for (const offset of [-0.22, 0, 0.22]) {
                this.spawnProjectile(
                  false,
                  e.x + Math.cos(aim + offset) * 18,
                  e.y + Math.sin(aim + offset) * 18,
                  Math.cos(aim + offset) * fireSpeed,
                  Math.sin(aim + offset) * fireSpeed,
                  7,
                  e.damage,
                  '#fb923c',
                  true
                );
              }
            } else {
              this.spawnProjectile(
                false,
                e.x + Math.cos(aim) * 18,
                e.y + Math.sin(aim) * 18,
                Math.cos(aim) * fireSpeed,
                Math.sin(aim) * fireSpeed,
                7,
                e.damage,
                '#fb923c',
                true
              );
            }
            retroAudio.playFireball();
            this.spawnBurst(e.x, e.y, 7, '#fb923c', 40, 130);
            e.attackCooldown = Math.max(0.85, 2.5 - (this.wave - 1) * 0.16);
          }
        } else {
          e.attackCooldown -= dt;
          const distToP = Math.hypot(this.player.x - e.x, this.player.y - e.y);
          if (e.attackCooldown <= 0 && distToP < 540 && activeFireballs < encCfg.maxActiveFireballs) {
            e.telegraphTimer = e.telegraphDuration;
            retroAudio.playTelegraph();
            activeFireballs++;
          }
        }
      }

      // Flying Robot & Heavy Mechbot telegraph lock & boost dash
      if (e.type === 'robot' || e.type === 'mechbot') {
        if (e.dashTimer > 0) {
          e.dashTimer -= dt;
        } else if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            e.dashTimer = e.type === 'mechbot' ? 0.42 : 0.35;
            e.attackCooldown = Math.max(1.4, (e.type === 'mechbot' ? 2.5 : 3.0) - (this.wave - 1) * 0.12);
          }
        } else {
          e.attackCooldown -= dt;
          const distToPlayer = Math.hypot(this.player.x - e.x, this.player.y - e.y);
          if (e.attackCooldown <= 0 && distToPlayer < 420 && distToPlayer > 110) {
            const aim = computeAimAngle(e.x, e.y, this.player.x, this.player.y);
            e.dashDirX = Math.cos(aim);
            e.dashDirY = Math.sin(aim);
            e.telegraphTimer = e.telegraphDuration;
            retroAudio.playTelegraph();
          }
        }
      }

      const vel = computeEnemyVelocity(
        e,
        this.player.x,
        this.player.y,
        this.player.vx,
        this.player.vy,
        this.flowDist,
        this.elapsedSimSec,
        SECTOR_GRID
      );
      e.vx = vel.vx;
      e.vy = vel.vy;

      const moved = resolveCircleGridWalls(
        e.x + e.vx * dt,
        e.y + e.vy * dt,
        e.vx,
        e.vy,
        e.radius,
        SECTOR_GRID,
        0.15
      );
      e.distanceMoved += Math.hypot(moved.x - e.x, moved.y - e.y);
      e.x = moved.x;
      e.y = moved.y;

      const dxP = this.player.x - e.x;
      const dyP = this.player.y - e.y;
      const distP = Math.hypot(dxP, dyP);
      if (distP < this.player.radius + e.radius - 2) {
        const nx = (dxP / (distP || 1)) * 280;
        const ny = (dyP / (distP || 1)) * 280;
        this.damagePlayer(e.damage, nx, ny);
      }
    }

    // Update projectiles
    for (let i = 0; i < PROJECTILE_CAP; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.isFireball && Math.random() < 0.65) {
        this.spawnParticle(
          p.x,
          p.y,
          (Math.random() - 0.5) * 40,
          (Math.random() - 0.5) * 40,
          3,
          0.2,
          Math.random() < 0.5 ? '#fb923c' : '#fde047'
        );
      }

      if (pointHitsGridWall(p.x, p.y, p.radius, SECTOR_GRID)) {
        this.spawnBurst(p.x, p.y, 4, p.color, 40, 120);
        p.active = false;
        continue;
      }

      if (p.fromPlayer) {
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.dead) continue;
          if (p.piercing && p.hitIds.includes(e.id)) continue;
          const dist = Math.hypot(p.x - e.x, p.y - e.y);
          if (dist <= p.radius + e.radius) {
            if (p.piercing) {
              p.hitIds.push(e.id);
            } else {
              p.active = false;
            }
            e.hp -= p.damage;
            e.hitFlashTimer = 0.06;
            const kAngle = Math.atan2(p.vy, p.vx);
            e.x += Math.cos(kAngle) * 5;
            e.y += Math.sin(kAngle) * 5;
            this.spawnBurst(p.x, p.y, 5, '#fef08a', 60, 150);

            if (e.hp <= 0) {
              e.dead = true;
              e.koTimer = e.koDuration;
              e.koVx = Math.cos(kAngle) * 165;
              e.koVy = Math.sin(kAngle) * 165;
              this.kills++;
              this.waveKills++;
              this.combo = Math.min(16, this.combo + 1);
              this.comboTimer = 3.2;
              const pts = computeKillScore(e.type, this.combo);
              this.score += pts;
              if (this.score > this.bestLocalScore) {
                this.bestLocalScore = this.score;
              }
              this.hitstopTimer = 0.032;
              this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
              const burstColor =
                e.type === 'zombie' || e.type === 'brute'
                  ? '#4ade80'
                  : e.type === 'alien' || e.type === 'stalker'
                    ? '#a855f7'
                    : e.type === 'robot' || e.type === 'mechbot'
                      ? '#38bdf8'
                      : '#fb923c';
              this.spawnBurst(e.x, e.y, 16, burstColor, 70, 240);
              this.spawnFloatingText(e.x, e.y - 16, `+${pts}`, '#fde047');
              retroAudio.playEnemyKill();

              if (Math.random() < 0.24) {
                this.spawnPickup(e.x, e.y);
              }

              if (this.waveKills >= getWaveKillQuota(this.wave)) {
                this.wave++;
                this.waveKills = 0;
                this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
                this.callbacks.onHealthRefUpdate?.(this.player.hp, this.player.maxHp);
                this.bannerText = `WAVE ${this.wave} · HOSTILES & HEAT RISING`;
                this.bannerTimer = 2.6;
                this.spawnFloatingText(this.player.x, this.player.y - 26, `WAVE ${this.wave}! +15 HP`, '#fbbf24');
                retroAudio.playWaveUp();
              }
            } else {
              retroAudio.playEnemyHit();
            }
            if (!p.active) break;
          }
        }
      } else {
        const distP = Math.hypot(p.x - this.player.x, p.y - this.player.y);
        if (distP <= p.radius + this.player.radius - 2) {
          p.active = false;
          const kAngle = Math.atan2(p.vy, p.vx);
          this.damagePlayer(p.damage, Math.cos(kAngle) * 220, Math.sin(kAngle) * 220);
        }
      }
    }

    // Update medkit pickups
    for (let i = 0; i < PICKUP_CAP; i++) {
      const pk = this.pickups[i];
      if (!pk.active) continue;
      pk.life -= dt;
      pk.bobPhase += dt * 4;
      if (pk.life <= 0) {
        pk.active = false;
        continue;
      }
      const dist = Math.hypot(pk.x - this.player.x, pk.y - this.player.y);
      if (dist <= pk.radius + this.player.radius + 4) {
        pk.active = false;
        const before = this.player.hp;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + pk.healAmount);
        const healed = this.player.hp - before;
        this.spawnBurst(pk.x, pk.y, 10, '#4ade80', 50, 150);
        this.spawnFloatingText(
          pk.x,
          pk.y - 14,
          healed > 0 ? `+${healed} HP` : '+100 BONUS',
          '#4ade80'
        );
        if (healed === 0) this.score += 100;
        retroAudio.playPickup();
        this.callbacks.onHealthRefUpdate?.(this.player.hp, this.player.maxHp);
      }
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.publishHud(false);
  }

  private updateParticles(dt: number) {
    for (let i = 0; i < PARTICLE_CAP; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.vx *= Math.exp(-3.5 * dt);
      pt.vy *= Math.exp(-3.5 * dt);
    }
  }

  private updateFloatingTexts(dt: number) {
    for (let i = 0; i < TEXT_CAP; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private buildSnapshot(): HudSnapshot {
    const aliveEnemies = this.enemies.reduce((acc, e) => acc + (e.dead ? 0 : 1), 0);
    return {
      phase: this.phase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      score: this.score,
      bestLocalScore: this.bestLocalScore,
      wave: this.wave,
      zoneName: this.lastZoneName,
      kills: this.kills,
      combo: this.combo,
      shotsFired: this.shotsFired,
      durationSeconds: Math.floor(this.elapsedRunSec),
      weaponId: this.player.weaponId,
      unlockedWeapons: this.player.unlockedWeapons,
      totalWeaponCrates: this.weaponCrates.length,
      cratesCollected: this.cratesCollected,
      muted: retroAudio.isMuted(),
      enemiesRemaining: aliveEnemies,
      bannerText: this.bannerTimer > 0 ? this.bannerText : '',
    };
  }

  private publishHud(force: boolean) {
    const snap = this.buildSnapshot();
    const sig = `${snap.phase}|${snap.hp}|${snap.score}|${snap.bestLocalScore}|${snap.wave}|${snap.zoneName}|${snap.kills}|${snap.combo}|${snap.weaponId}|${snap.unlockedWeapons.join(',')}|${snap.cratesCollected}|${snap.muted}|${snap.bannerText}`;
    if (force || sig !== this.lastPublishedSig) {
      this.lastPublishedSig = sig;
      this.callbacks.onHudChange(snap);
    }
  }

  private buildWorldBaseCanvas(): HTMLCanvasElement {
    const base = document.createElement('canvas');
    base.width = WORLD_WIDTH;
    base.height = WORLD_HEIGHT;
    const ctx = base.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const hash = (c: number, r: number) => {
      const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453;
      return n - Math.floor(n);
    };

    // Deep scorched basalt rock base
    ctx.fillStyle = '#110a08';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Draw Mercury cratered regolith floors
    for (let row = 0; row < MAP_ROWS; row++) {
      for (let col = 0; col < MAP_COLS; col++) {
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        if (SECTOR_GRID[row * MAP_COLS + col] !== 0) continue;

        const h = hash(col, row);
        const h2 = hash(col + 19, row + 47);
        const isCryoShadow = col <= 15 && row <= 14;
        const isSolarEast = col >= 36;
        const isTerminator = col >= 18 && col < 36;

        // Planetary thermal biome tinting across Mercury
        if (isCryoShadow) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#181417' : '#1b171b';
        } else if (isSolarEast) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#241612' : '#291914';
        } else if (isTerminator) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#1e1512' : '#221714';
        } else {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#1a1311' : '#1e1613';
        }
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Subtle dusty regolith grain & strata
        ctx.fillStyle = isCryoShadow ? '#25212a' : isSolarEast ? '#362119' : '#2c1e18';
        if (h > 0.45) {
          ctx.fillRect(x + Math.floor(h2 * 36) + 4, y + Math.floor(h * 38) + 6, 12, 4);
        }

        // Pixel impact craters
        if (h < 0.24) {
          const cx = x + 16 + Math.floor(h2 * 28);
          const cy = y + 16 + Math.floor(h * 28);
          const cr = h < 0.09 ? 14 : 9;
          // Sunlit rim highlight
          ctx.fillStyle = isCryoShadow ? '#3b3744' : isSolarEast ? '#784730' : '#57392b';
          ctx.fillRect(cx - cr + 2, cy - cr + 2, cr * 2 - 2, cr * 2 - 2);
          // Crater rim top-left shadow
          ctx.fillStyle = '#120b09';
          ctx.fillRect(cx - cr, cy - cr, cr * 2 - 3, cr * 2 - 3);
          // Recessed crater pit
          ctx.fillStyle = isCryoShadow ? '#151218' : '#170f0d';
          ctx.fillRect(cx - cr + 3, cy - cr + 3, cr * 2 - 6, cr * 2 - 6);
        }

        // Permanently shadowed polar frost shards in Shadow Ice Trench
        if (isCryoShadow && h > 0.78) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 22, y + 24, 4, 4);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(x + 24, y + 22, 2, 2);
        }

        // Molten magma fissures in scorching east solar/caloris zones
        if (isSolarEast && h > 0.82) {
          const fx = x + 12 + Math.floor(h2 * 20);
          const fy = y + 14 + Math.floor(h * 18);
          ctx.fillStyle = '#9a3412';
          ctx.fillRect(fx - 2, fy - 2, 22, 7);
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(fx, fy, 18, 3);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(fx + 4, fy + 1, 8, 2);
        } else if (h > 0.62 && h <= 0.76) {
          // Small surface basalt pebbles
          ctx.fillStyle = '#473026';
          ctx.fillRect(x + Math.floor(h2 * 44) + 6, y + Math.floor(h * 44) + 6, 4, 4);
          ctx.fillStyle = '#6b4735';
          ctx.fillRect(x + Math.floor(h2 * 44) + 6, y + Math.floor(h * 44) + 6, 2, 2);
        }
      }
    }

    // Draw sculpted Mercury basalt cliffs & volcanic caldera ridges
    for (let row = 0; row < MAP_ROWS; row++) {
      for (let col = 0; col < MAP_COLS; col++) {
        if (SECTOR_GRID[row * MAP_COLS + col] !== 1) continue;
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        const h = hash(col + 7, row + 13);
        const floorBelow = row < MAP_ROWS - 1 && SECTOR_GRID[(row + 1) * MAP_COLS + col] === 0;
        const floorAbove = row > 0 && SECTOR_GRID[(row - 1) * MAP_COLS + col] === 0;
        const floorLeft = col > 0 && SECTOR_GRID[row * MAP_COLS + col - 1] === 0;
        const floorRight = col < MAP_COLS - 1 && SECTOR_GRID[row * MAP_COLS + col + 1] === 0;

        if (!floorBelow && !floorAbove && !floorLeft && !floorRight) {
          ctx.fillStyle = '#120b09';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          // Occasional dormant/glowing lava pockets inside deep crater walls
          if (h > 0.87) {
            ctx.fillStyle = '#7c2d12';
            ctx.fillRect(x + 14, y + 18, 34, 24);
            ctx.fillStyle = '#ea580c';
            ctx.fillRect(x + 18, y + 22, 24, 14);
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(x + 24, y + 26, 10, 6);
          } else if (h < 0.25) {
            ctx.fillStyle = '#1d1310';
            ctx.fillRect(x + 10, y + 14, 28, 18);
          }
          continue;
        }

        // Cliff ridge body
        ctx.fillStyle = '#3b261d';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Sun-baked ochre upper rock strata
        ctx.fillStyle = '#6c4634';
        ctx.fillRect(x, y, TILE_SIZE, 10);
        ctx.fillStyle = '#8b5a42';
        ctx.fillRect(x + 4, y + 2, TILE_SIZE - 8, 4);

        // Jagged rock texture blocks
        if (h > 0.35) {
          ctx.fillStyle = '#4e3327';
          ctx.fillRect(x + 8, y + 18, 22, 16);
          ctx.fillStyle = '#2d1c15';
          ctx.fillRect(x + 34, y + 26, 20, 14);
        }

        if (floorBelow) {
          ctx.fillStyle = '#22140f';
          ctx.fillRect(x, y + TILE_SIZE - 12, TILE_SIZE, 12);
          ctx.fillStyle = col >= 34 ? '#f97316' : '#d97706';
          ctx.fillRect(x + 10, y + TILE_SIZE - 7, 12, 3);
          ctx.fillRect(x + TILE_SIZE - 24, y + TILE_SIZE - 7, 10, 3);
        }
      }
    }

    return base;
  }

  private render() {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#110a08';
    ctx.fillRect(0, 0, cw, ch);

    if (!this.worldBaseCanvas) {
      this.worldBaseCanvas = this.buildWorldBaseCanvas();
    }

    const scale = this.getCameraScale();
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 12;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-this.camX + shakeX, -this.camY + shakeY);

    const viewW = cw / scale;
    const viewH = ch / scale;
    const sx = Math.max(0, Math.floor(this.camX - 20));
    const sy = Math.max(0, Math.floor(this.camY - 20));
    const sw = Math.min(WORLD_WIDTH - sx, Math.ceil(viewW + 40));
    const sh = Math.min(WORLD_HEIGHT - sy, Math.ceil(viewH + 40));

    ctx.drawImage(this.worldBaseCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

    if (this.phase === 'title') {
      this.renderTitleWorld(ctx);
    } else {
      this.renderGameplayWorld(ctx);
    }

    ctx.restore();

    // Mercury blazing sun-side atmospheric corona & drifting solar embers
    const eastFactor = Math.max(0.06, Math.min(0.22, 0.07 + (this.player.x / WORLD_WIDTH) * 0.16));
    const sunGrad = ctx.createRadialGradient(cw * 0.96, ch * 0.06, cw * 0.02, cw * 0.96, ch * 0.06, cw * 0.85);
    sunGrad.addColorStop(0, `rgba(251, 146, 60, ${eastFactor})`);
    sunGrad.addColorStop(0.45, `rgba(234, 88, 12, ${eastFactor * 0.35})`);
    sunGrad.addColorStop(1, 'rgba(17, 10, 8, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle drifting solar embers & regolith dust motes
    for (let i = 0; i < 26; i++) {
      const speed = 18 + (i % 5) * 9;
      const ex = ((i * 193 - this.elapsedSimSec * speed) % cw + cw) % cw;
      const ey = ((i * 107 + Math.sin(this.elapsedSimSec * 0.9 + i) * 28 + this.elapsedSimSec * 6) % ch + ch) % ch;
      ctx.globalAlpha = 0.25 + (i % 4) * 0.12;
      ctx.fillStyle = i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#fb923c' : '#a8765c';
      const sz = i % 4 === 0 ? 3 : 2;
      ctx.fillRect(Math.round(ex), Math.round(ey), sz, sz);
    }
    ctx.globalAlpha = 1;

    if (this.phase === 'playing' && (this.player.hp <= 30 || this.damageFlashTimer > 0)) {
      const intensity = this.damageFlashTimer > 0 ? 0.34 : 0.22;
      const grad = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.26, cw / 2, ch / 2, cw * 0.72);
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
    }
  }

  private renderPlayerAndGun(ctx: CanvasRenderingContext2D) {
    const p = this.player;
    const frame = Math.floor(p.distanceMoved / 22) % 2;
    const sprite = p.hitFlashTimer > 0 ? this.sprites.playerFlash : this.sprites.player[frame];

    if (p.invulnTimer > 0 && Math.floor(this.elapsedSimSec * 20) % 2 === 0 && this.phase === 'playing') {
      ctx.globalAlpha = 0.45;
    }

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(Math.round(p.x - 12), Math.round(p.y + 12), 24, 6);

    const recoilAngle = p.aimAngle + Math.PI;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(recoilAngle) * 20, p.y + Math.sin(recoilAngle) * 20);
    ctx.lineTo(p.x + Math.cos(recoilAngle) * 34, p.y + Math.sin(recoilAngle) * 34);
    ctx.stroke();

    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y));
    ctx.scale(p.squashX, p.squashY);
    if (Math.cos(p.aimAngle) < 0) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    ctx.restore();

    const gunSprite = this.sprites.guns[p.weaponId];
    const orbitR = 14 - p.gunKickOffset;
    const gx = p.x + Math.cos(p.aimAngle) * orbitR;
    const gy = p.y + Math.sin(p.aimAngle) * orbitR + 2;

    ctx.save();
    ctx.translate(Math.round(gx), Math.round(gy));
    ctx.rotate(p.aimAngle);
    if (Math.cos(p.aimAngle) < 0) {
      ctx.scale(1, -1);
    }
    ctx.drawImage(gunSprite, -6, -gunSprite.height / 2);

    if (this.muzzleFlashTimer > 0) {
      ctx.fillStyle = WEAPONS[p.weaponId].muzzleColor;
      ctx.fillRect(gunSprite.width - 8, -5, 10, 10);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private renderTitleWorld(ctx: CanvasRenderingContext2D) {
    for (const actor of this.ambientActors) {
      const frame = Math.floor(this.elapsedSimSec * 4 + actor.phase) % 2;
      const sprite = this.sprites.enemies[actor.type][frame];
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(Math.round(actor.x - 12), Math.round(actor.y + 12), 24, 6);
      ctx.save();
      ctx.translate(Math.round(actor.x), Math.round(actor.y));
      if (actor.vx < 0) ctx.scale(-1, 1);
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
      ctx.restore();
    }
    this.renderPlayerAndGun(ctx);
  }

  private renderGameplayWorld(ctx: CanvasRenderingContext2D) {
    // Render Weapon Crates in the sector
    for (const crate of this.weaponCrates) {
      if (crate.collected) continue;
      const pulse = 18 + Math.sin(this.elapsedSimSec * 5) * 4;
      const spec = WEAPONS[crate.weaponId];
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(crate.x, crate.y, pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.drawImage(
        this.sprites.weaponCrate,
        Math.round(crate.x - this.sprites.weaponCrate.width / 2),
        Math.round(crate.y - this.sprites.weaponCrate.height / 2)
      );

      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d12';
      ctx.fillText(spec.name, Math.round(crate.x + 1), Math.round(crate.y - 21));
      ctx.fillStyle = spec.color;
      ctx.fillText(spec.name, Math.round(crate.x), Math.round(crate.y - 22));
    }

    // Medkit pickups
    for (let i = 0; i < PICKUP_CAP; i++) {
      const pk = this.pickups[i];
      if (!pk.active) continue;
      const bob = Math.sin(pk.bobPhase) * 3;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.2)';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(
        this.sprites.medkit,
        Math.round(pk.x - this.sprites.medkit.width / 2),
        Math.round(pk.y + bob - this.sprites.medkit.height / 2)
      );
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.dead) {
        const t = Math.max(0, e.koTimer / e.koDuration);
        ctx.save();
        ctx.globalAlpha = t;
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate((1 - t) * 0.9 * e.orbitSign);
        const sp = this.sprites.enemyFlash[e.type];
        ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
        ctx.restore();
        continue;
      }

      if ((e.type === 'drone' || e.type === 'inferno') && e.telegraphTimer > 0) {
        const progress = 1 - e.telegraphTimer / e.telegraphDuration;
        ctx.strokeStyle = e.type === 'inferno' ? '#facc15' : '#fb923c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 18 + (1 - progress) * 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      if ((e.type === 'robot' || e.type === 'mechbot') && e.telegraphTimer > 0) {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.dashDirX * 240, e.y + e.dashDirY * 240);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const hoverOffset =
        e.type === 'drone' || e.type === 'inferno' || e.type === 'robot' || e.type === 'mechbot'
          ? Math.sin(this.elapsedSimSec * 6 + e.phaseOffset) * 3
          : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(Math.round(e.x - 11), Math.round(e.y + 13), 22, 5);

      const frame =
        e.type === 'drone' || e.type === 'inferno' || e.type === 'robot' || e.type === 'mechbot'
          ? Math.floor(this.elapsedSimSec * 9 + e.phaseOffset) % 2
          : Math.floor(e.distanceMoved / 18) % 2;
      const sp = e.hitFlashTimer > 0 ? this.sprites.enemyFlash[e.type] : this.sprites.enemies[e.type][frame];

      ctx.save();
      ctx.translate(Math.round(e.x), Math.round(e.y + hoverOffset));
      if (e.vx < -4) ctx.scale(-1, 1);
      ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
      ctx.restore();

      if (e.hp < e.maxHp) {
        const barW = e.radius * 1.8;
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = '#0b0f14';
        ctx.fillRect(Math.round(e.x - barW / 2), Math.round(e.y - e.radius - 10), barW, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(
          Math.round(e.x - barW / 2 + 1),
          Math.round(e.y - e.radius - 9),
          Math.round((barW - 2) * ratio),
          2
        );
      }
    }

    this.renderPlayerAndGun(ctx);

    // Projectiles
    for (let i = 0; i < PROJECTILE_CAP; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      if (p.isFireball) {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(Math.round(p.x - 7), Math.round(p.y - 7), 14, 14);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 5), 10, 10);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - p.radius), Math.round(p.y - p.radius), p.radius * 2, p.radius * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(p.x - 1.5), Math.round(p.y - 1.5), 3, 3);
      }
    }

    // Particles
    for (let i = 0; i < PARTICLE_CAP; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Floating texts
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < TEXT_CAP; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = '#090d12';
      ctx.fillText(ft.text, Math.round(ft.x + 1), Math.round(ft.y + 1));
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    ctx.globalAlpha = 1;

    // Nearest uncollected weapon crate subtle directional compass ring around player
    let nearestCrate: WeaponCrateSpec | null = null;
    let nearestDist = Infinity;
    for (const c of this.weaponCrates) {
      if (c.collected) continue;
      const d = Math.hypot(c.x - this.player.x, c.y - this.player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestCrate = c;
      }
    }
    if (nearestCrate && nearestDist > 180) {
      const ca = Math.atan2(nearestCrate.y - this.player.y, nearestCrate.x - this.player.x);
      const ax = this.player.x + Math.cos(ca) * 44;
      const ay = this.player.y + Math.sin(ca) * 44;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ca);
      ctx.fillStyle = WEAPONS[nearestCrate.weaponId].color;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Crisp pixel crosshair
    if (this.phase === 'playing') {
      const cx = Math.round(this.pointerWorldX);
      const cy = Math.round(this.pointerWorldY);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(this.player.x, this.player.y);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy);
      ctx.lineTo(cx - 4, cy);
      ctx.moveTo(cx + 4, cy);
      ctx.lineTo(cx + 10, cy);
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx, cy - 4);
      ctx.moveTo(cx, cy + 4);
      ctx.lineTo(cx, cy + 10);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
    }
  }

  private renderMinimap() {
    if (this.phase !== 'playing' || !this.minimapCanvas || !this.minimapCtx) return;

    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const mctx = this.minimapCtx;
    mctx.imageSmoothingEnabled = false;

    if (!this.minimapBaseCanvas) {
      const base = document.createElement('canvas');
      base.width = mw;
      base.height = mh;
      const bctx = base.getContext('2d')!;
      bctx.fillStyle = '#110a08';
      bctx.fillRect(0, 0, mw, mh);
      const cellW = mw / MAP_COLS;
      const cellH = mh / MAP_ROWS;
      for (let r = 0; r < MAP_ROWS; r++) {
        for (let c = 0; c < MAP_COLS; c++) {
          if (SECTOR_GRID[r * MAP_COLS + c] === 0) {
            bctx.fillStyle = c >= 36 ? '#542c1d' : '#3d2820';
            bctx.fillRect(Math.floor(c * cellW), Math.floor(r * cellH), Math.ceil(cellW), Math.ceil(cellH));
          }
        }
      }
      this.minimapBaseCanvas = base;
    }

    mctx.drawImage(this.minimapBaseCanvas, 0, 0);

    const sx = mw / WORLD_WIDTH;
    const sy = mh / WORLD_HEIGHT;

    // Weapon crates on minimap
    for (const crate of this.weaponCrates) {
      if (crate.collected) continue;
      mctx.fillStyle = '#f59e0b';
      mctx.fillRect(Math.round(crate.x * sx - 2), Math.round(crate.y * sy - 2), 4, 4);
    }

    // Active enemies near player
    mctx.fillStyle = '#ef4444';
    for (const e of this.enemies) {
      if (e.dead) continue;
      mctx.fillRect(Math.round(e.x * sx - 1), Math.round(e.y * sy - 1), 2, 2);
    }

    // Player dot
    mctx.fillStyle = '#38bdf8';
    mctx.fillRect(Math.round(this.player.x * sx - 2.5), Math.round(this.player.y * sy - 2.5), 5, 5);
  }
}
