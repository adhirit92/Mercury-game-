import test from 'node:test';
import assert from 'node:assert/strict';
import { getOrbitalState } from './mercuryMath';
import {
  computeRelativeBearing,
  evaluateShadow3D,
  sampleNormal3D,
  sampleTerrain3D,
} from './mercury3dMath';
import { CRATERS_3D, SCARPS_3D, STORY_BEACONS, WORLD_RADIUS, getActiveBeacon } from './story';

test('3D Mercury terrain is smooth at spawn, dips inside polar craters, and rises at scarps and rim', () => {
  const spawnY = sampleTerrain3D(0, 0);
  const nearbyY = sampleTerrain3D(2, -2);
  assert.ok(Math.abs(spawnY - nearbyY) < 0.8, 'Spawn plain should be gently navigable');

  const shiva = CRATERS_3D[0];
  const craterFloor = sampleTerrain3D(shiva.x, shiva.z);
  assert.ok(craterFloor < -3.0, `Expected deep polar crater bowl, got ${craterFloor}`);

  const scarp = SCARPS_3D[0];
  const scarpPeak = sampleTerrain3D(scarp.x, scarp.z);
  assert.ok(scarpPeak > 1.5, `Expected raised lobate scarp ridge, got ${scarpPeak}`);

  const outerRim = sampleTerrain3D(WORLD_RADIUS + 18, 0);
  assert.ok(outerRim > 4.0, `Expected natural horizon mountain rim beyond playable zone, got ${outerRim}`);
});

test('terrain surface normal points generally upward and has unit length', () => {
  const n = sampleNormal3D(0, 0);
  const len = Math.hypot(n.nx, n.ny, n.nz);
  assert.ok(Math.abs(len - 1) < 0.001);
  assert.ok(n.ny > 0.9, 'Flat spawn area normal should point straight up');
});

test('permanently shadowed 3D polar crater blocks sunlight even at perihelion noon', () => {
  const noon = getOrbitalState(44, 0);
  const shiva = CRATERS_3D[0];
  const shadow = evaluateShadow3D(shiva.x, shiva.z, noon);
  assert.equal(shadow.inShadow, true);
  assert.equal(shadow.kind, 'crater');
  assert.equal(shadow.crater?.name, 'Shiva Polar Bowl');

  const sunlit = evaluateShadow3D(0, 0, noon);
  assert.equal(sunlit.inShadow, false);
});

test('story beacons progress cleanly from Act I to Extraction Pad completion', () => {
  assert.equal(getActiveBeacon(0)?.code, 'Relay 01');
  assert.equal(getActiveBeacon(1)?.code, 'Relay 02');
  assert.equal(getActiveBeacon(2)?.code, 'Relay 03');
  assert.equal(getActiveBeacon(3)?.code, 'Relay 04');
  assert.equal(getActiveBeacon(4)?.code, 'Relay 05');
  assert.equal(getActiveBeacon(5)?.isExtraction, true);
  assert.equal(getActiveBeacon(STORY_BEACONS.length), null);
});

test('compass relative bearing points straight ahead toward -Z target at yaw 0', () => {
  const forward = computeRelativeBearing(0, 0, 0, 0, -20);
  assert.equal(forward.distance, 20);
  assert.ok(Math.abs(forward.relativeRad) < 0.001);

  const rightTurn = computeRelativeBearing(0, 0, 0, 20, 0);
  assert.ok(rightTurn.relativeRad < -1.4, 'Target to +X should read as right bearing (negative yaw)');
});
