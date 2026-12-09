import test from 'node:test';
import assert from 'node:assert/strict';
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
  getPlayerSpawnPoint,
  pointHitsGridWall,
  resolveCircleGridWalls,
  sampleFlowDirection,
} from './world';
import {
  WEAPONS,
  applyPlayerDamage,
  computeAimAngle,
  computeEnemyVelocity,
  computeKillScore,
  computeRecoilImpulse,
  computeWaveEncounterConfig,
  computeZoneEncounterConfig,
  getWaveKillQuota,
} from './physics';

test('huge branching map has valid world dimensions, open spawn, and multiple weapon crates on floor tiles', () => {
  assert.equal(WORLD_WIDTH, 3840);
  assert.equal(WORLD_HEIGHT, 2880);

  const spawn = getPlayerSpawnPoint();
  assert.equal(pointHitsGridWall(spawn.x, spawn.y, 16, SECTOR_GRID), false);

  const crates = createInitialWeaponCrates();
  assert.ok(crates.length >= 6);
  for (const crate of crates) {
    assert.equal(pointHitsGridWall(crate.x, crate.y, 14, SECTOR_GRID), false);
    assert.notEqual(crate.weaponId, 'scrap_pistol');
  }
});

test('grid wall collision stops circle from entering wall tiles and bounces cleanly', () => {
  // Launch Hangar floor begins at col 3 (x = 3 * TILE_SIZE), so col 2 is solid wall
  const hit = resolveCircleGridWalls(3 * TILE_SIZE + 8, 22 * TILE_SIZE, -200, 0, 16, SECTOR_GRID);
  assert.equal(hit.hitWall, true);
  assert.ok(hit.x >= 3 * TILE_SIZE + 16);
  assert.ok(hit.vx > 0);
});

test('BFS flow field guides enemies around sector walls through doorways toward player', () => {
  const flowDist = new Int16Array(MAP_COLS * MAP_ROWS);
  const queue = new Int32Array(MAP_COLS * MAP_ROWS);
  const spawn = getPlayerSpawnPoint();
  buildFlowDistanceField(spawn.x, spawn.y, SECTOR_GRID, flowDist, queue);

  // Enemy inside Cryo Junction (north of Launch Hangar) should navigate down through corridor
  const enemyX = 8 * TILE_SIZE;
  const enemyY = 10 * TILE_SIZE;
  const dir = sampleFlowDirection(enemyX, enemyY, flowDist);
  assert.equal(dir.reachable, true);
  assert.ok(Math.hypot(dir.fx, dir.fy) > 0.9);
});

test('starter gun is weaker than found guns and recoil always pushes opposite aim', () => {
  assert.ok(WEAPONS.blaster.damage > WEAPONS.scrap_pistol.damage);
  assert.ok(WEAPONS.shotgun.recoilImpulse > WEAPONS.scrap_pistol.recoilImpulse);
  assert.ok(WEAPONS.railgun.piercing === true);

  const aim = computeAimAngle(100, 100, 200, 100);
  const recoil = computeRecoilImpulse(aim, WEAPONS.scrap_pistol.recoilImpulse);
  assert.ok(recoil.dvx < -180 && Math.abs(recoil.dvy) < 1e-6);
});

test('deeper sector zones spawn stronger alien/robot/drone tiers and more enemies', () => {
  const nearTier = computeZoneTierAt(7.5 * TILE_SIZE, 22 * TILE_SIZE, 5);
  const coreTier = computeZoneTierAt(50 * TILE_SIZE, 22 * TILE_SIZE, 5);
  assert.equal(nearTier, 1);
  assert.ok(coreTier >= 4);

  const nearEnc = computeZoneEncounterConfig(nearTier, 0);
  const coreEnc = computeZoneEncounterConfig(coreTier, 3);
  assert.ok(coreEnc.maxActiveEnemies > nearEnc.maxActiveEnemies);
  assert.ok(coreEnc.hpMultiplier > nearEnc.hpMultiplier);
  assert.ok(coreEnc.pool.includes('stalker'));
  assert.ok(coreEnc.pool.includes('mechbot'));

  assert.ok(computeKillScore('mechbot', 1) > computeKillScore('zombie', 1));
  assert.equal(applyPlayerDamage(10, 25), 0);

  const flowDist = new Int16Array(MAP_COLS * MAP_ROWS);
  const stalkerVel = computeEnemyVelocity(
    {
      type: 'stalker',
      x: 500,
      y: 500,
      speed: 150,
      orbitSign: 1,
      phaseOffset: 0,
      telegraphTimer: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
    },
    650,
    500,
    0,
    0,
    flowDist,
    1.2
  );
  assert.ok(Math.hypot(stalkerVel.vx, stalkerVel.vy) > 140);
});

test('every wave scales harder across active enemies, spawn rate, HP, speed, damage, and fireballs', () => {
  assert.ok(getWaveKillQuota(2) > getWaveKillQuota(1));
  assert.ok(getWaveKillQuota(3) > getWaveKillQuota(2));

  const w1 = computeWaveEncounterConfig(1, 1, 0);
  const w2 = computeWaveEncounterConfig(2, 1, 0);
  const w3 = computeWaveEncounterConfig(3, 1, 0);
  const w5 = computeWaveEncounterConfig(5, 2, 1);

  assert.ok(w1.maxActiveEnemies <= 6);
  assert.ok(w2.maxActiveEnemies > w1.maxActiveEnemies);
  assert.ok(w3.maxActiveEnemies > w2.maxActiveEnemies);
  assert.ok(w5.maxActiveEnemies > w3.maxActiveEnemies);

  assert.ok(w2.spawnInterval < w1.spawnInterval);
  assert.ok(w3.spawnInterval < w2.spawnInterval);
  assert.ok(w5.spawnInterval < w3.spawnInterval);

  assert.ok(w2.hpMultiplier > w1.hpMultiplier);
  assert.ok(w3.hpMultiplier > w2.hpMultiplier);
  assert.ok(w5.hpMultiplier > w3.hpMultiplier);

  assert.ok(w2.speedMultiplier > w1.speedMultiplier);
  assert.ok(w3.speedMultiplier > w2.speedMultiplier);
  assert.ok(w5.speedMultiplier > w3.speedMultiplier);

  assert.ok(w2.damageMultiplier > w1.damageMultiplier);
  assert.ok(w3.damageMultiplier > w2.damageMultiplier);
  assert.ok(w5.damageMultiplier > w3.damageMultiplier);

  assert.ok(w3.maxActiveFireballs > w1.maxActiveFireballs);
  assert.ok(w5.pool.includes('mechbot'));
  assert.ok(w5.pool.includes('inferno'));
});
