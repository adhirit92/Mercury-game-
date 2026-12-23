import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MERCURY_SOLAR_DAY_DAYS,
  MERCURY_YEAR_DAYS,
  TEMP_MAX_DAY_C,
  TEMP_MIN_NIGHT_C,
  computeAmbientTempC,
  createCraterAround,
  evaluateShadow,
  getOrbitalState,
  getShieldDeflection,
  sampleSurfaceY,
  scarpLiftAt,
  stepThermalState,
} from './mercuryMath';
import type { ScarpCliff } from './types';

test('orbital state obeys Mercury 88-day year and 176-day solar day resonance', () => {
  const start = getOrbitalState(0, 0);
  assert.equal(start.solarDay, 0);
  assert.equal(start.yearDay, 0);
  assert.equal(start.sunAngleRad, 0);

  // Half a solar day (88 Earth days = 1 full Mercury year!)
  const oneYear = getOrbitalState(MERCURY_YEAR_DAYS, 0);
  assert.equal(oneYear.solarDay, 88);
  assert.equal(oneYear.orbitCount, 1);
  assert.ok(Math.abs(oneYear.solarDayProgress - 0.5) < 0.001);

  // Full solar day (176 Earth days = 2 full Mercury years!)
  const fullSolarDay = getOrbitalState(MERCURY_SOLAR_DAY_DAYS, 0);
  assert.equal(fullSolarDay.solarDay, 176);
  assert.equal(fullSolarDay.orbitCount, 2);
  assert.ok(Math.abs(fullSolarDay.solarDayProgress) < 0.001);
});

test('temperature swings between ~430°C midday and -180°C deep night or polar crater', () => {
  const noon = getOrbitalState(44, 0); // sunAngleRad = π/2
  const noonTemp = computeAmbientTempC(noon, false, 'none');
  assert.ok(noonTemp >= 380 && noonTemp <= TEMP_MAX_DAY_C, `Expected hot noon temp, got ${noonTemp}`);

  const midnight = getOrbitalState(132, 0); // sunAngleRad = 3π/2
  const nightTemp = computeAmbientTempC(midnight, true, 'none');
  assert.ok(nightTemp <= -165 && nightTemp >= TEMP_MIN_NIGHT_C, `Expected frigid night temp, got ${nightTemp}`);

  // Even at blistering noon, permanent polar crater shadow stays locked at -180°C
  const craterTemp = computeAmbientTempC(noon, true, 'crater');
  assert.equal(craterTemp, TEMP_MIN_NIGHT_C);
});

test('spawn area is smooth and flat while scarps rise sharply and polar craters dip', () => {
  const crater = createCraterAround(0); // around x = 480
  const scarp: ScarpCliff = {
    id: 1,
    x: 1100,
    width: 240,
    height: 90,
    targetHeight: 90,
    rising: false,
    facing: 1,
    age: 5,
    quakeWarn: 0,
  };

  const spawnCenter = sampleSurfaceY(0, [crater], [scarp]);
  const spawnOffset = sampleSurfaceY(120, [crater], [scarp]);
  assert.ok(Math.abs(spawnCenter - spawnOffset) < 2, 'Spawn plain should remain flat and safe');

  const craterFloorY = sampleSurfaceY(crater.x, [crater], [scarp]);
  assert.ok(craterFloorY > 50, 'Crater floor should dip downward (positive canvas Y)');

  const scarpLift = scarpLiftAt(scarp.x + 65, scarp);
  assert.ok(scarpLift > 65, 'Scarp crest should lift terrain sharply');
});

test('shadow evaluation detects permanent polar crater shadow and scarp lee shadow', () => {
  const noon = getOrbitalState(44, 0);
  const crater = createCraterAround(0);
  const dawn = getOrbitalState(18, 0);
  const scarp: ScarpCliff = {
    id: 2,
    x: 200,
    width: 220,
    height: 85,
    targetHeight: 85,
    rising: false,
    facing: 1,
    age: 4,
    quakeWarn: 0,
  };

  const inCrater = evaluateShadow(crater.x, noon, [crater], [scarp]);
  assert.equal(inCrater.inShadow, true);
  assert.equal(inCrater.kind, 'crater');

  // With Sun in the east (cos > 0), shadow falls to the west (x < scarp.x)
  const inScarpShadow = evaluateShadow(scarp.x - 50, dawn, [crater], [scarp]);
  assert.equal(inScarpShadow.inShadow, true);
  assert.equal(inScarpShadow.kind, 'scarp');
});

test('weak magnetic field offers modest passive deflection vs boosted shield or crater cover', () => {
  const passive = getShieldDeflection(false, false, 'none');
  const boosted = getShieldDeflection(true, false, 'none');
  const craterShelter = getShieldDeflection(false, true, 'crater');

  assert.ok(passive <= 0.25, 'Mercury passive 1% magnetic field should be weak');
  assert.ok(boosted >= 0.8, 'Active Mag-Shield boost should strongly deflect solar wind');
  assert.ok(craterShelter >= 0.85, 'Crater shadow should shelter from solar wind');
});

test('thermal step charges power in sun, cools with polar ice, and flags extreme temperatures', () => {
  const hotResult = stepThermalState({
    suitTempC: 190,
    ambientTempC: 420,
    power: 40,
    ice: 50,
    dt: 0.1,
    cryoBurstActive: false,
    shieldBoostActive: false,
    inShadow: false,
    solarIntensity: 1,
  });
  assert.equal(hotResult.solarCharging, true);
  assert.ok(hotResult.power > 40, 'Solar panels should charge in sunlight');
  assert.ok(hotResult.ice < 50, 'Coolant ice should expend to shed extreme heat');

  const frozenResult = stepThermalState({
    suitTempC: -150,
    ambientTempC: -180,
    power: 0,
    ice: 0,
    dt: 0.1,
    cryoBurstActive: false,
    shieldBoostActive: false,
    inShadow: true,
    solarIntensity: 0,
  });
  assert.equal(frozenResult.solarCharging, false);
  assert.equal(frozenResult.thermalState, 'critical_cold');
  assert.ok(frozenResult.thermalDamagePerSec > 0);
});
