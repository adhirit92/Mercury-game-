import {
  CraterZone,
  OrbitalState,
  ScarpCliff,
  ThermalStepInput,
  ThermalStepOutput,
} from './types';

export const MERCURY_YEAR_DAYS = 88;
export const MERCURY_SOLAR_DAY_DAYS = 176;
export const SOLAR_DAY_REAL_SECONDS = 180; // 3 real minutes for a full 176-day solar day

export const TEMP_MIN_NIGHT_C = -180;
export const TEMP_MAX_DAY_C = 430;
export const SUIT_SAFE_MIN_C = -45;
export const SUIT_SAFE_MAX_C = 110;
export const SUIT_CRITICAL_MIN_C = -135;
export const SUIT_CRITICAL_MAX_C = 260;

export const MAX_HULL = 5;
export const MAX_ICE = 100;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic hash in [0, 1) for repeatable terrain placement.
 */
export function hash1D(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Computes Mercury's 1:2 spin-orbit resonance state.
 * Mercury orbits the Sun in 88 Earth days, yet one solar day lasts 176 Earth days.
 * Starting offset shifts the run into dramatic Dawn Terminator lighting.
 */
export function getOrbitalState(
  elapsedSolarDays: number,
  startOffsetDays = 10
): OrbitalState {
  const totalDays = Math.max(0, elapsedSolarDays);
  const solarDay = Math.floor(totalDays);
  const cycleDay = (totalDays + startOffsetDays) % MERCURY_SOLAR_DAY_DAYS;
  const solarDayProgress = cycleDay / MERCURY_SOLAR_DAY_DAYS;

  // Sun sweeps full 2π across a 176-day solar day:
  // 0 = sunrise (east), π/2 = noon zenith, π = sunset (west), 3π/2 = midnight
  const sunAngleRad = solarDayProgress * Math.PI * 2;
  const sinElev = Math.sin(sunAngleRad);
  const isDaylight = sinElev > 0.015;

  // Two 88-day orbital years pass inside one 176-day solar day.
  // Eccentricity makes perihelion visibly brighter/hotter than aphelion.
  const yearFloat = (totalDays + startOffsetDays * 0.5) / MERCURY_YEAR_DAYS;
  const yearDay = (totalDays + startOffsetDays * 0.5) % MERCURY_YEAR_DAYS;
  const orbitalRadiusFactor = 0.5 + 0.5 * Math.sin(yearFloat * Math.PI * 2);

  const solarIntensity = isDaylight
    ? clamp(Math.pow(Math.max(0, sinElev), 0.55) * (0.85 + 0.2 * orbitalRadiusFactor), 0, 1)
    : 0;

  let phaseLabel: OrbitalState['phaseLabel'];
  if (sunAngleRad >= 0.35 && sunAngleRad <= Math.PI - 0.35) {
    phaseLabel = 'Perihelion Noon';
  } else if (sunAngleRad > Math.PI - 0.35 && sunAngleRad <= Math.PI + 0.35) {
    phaseLabel = 'Dusk Terminator';
  } else if (sunAngleRad > Math.PI + 0.35 && sunAngleRad < Math.PI * 2 - 0.35) {
    phaseLabel = 'Deep Night';
  } else {
    phaseLabel = 'Dawn Terminator';
  }

  return {
    solarDay,
    yearDay,
    orbitCount: Math.floor(totalDays / MERCURY_YEAR_DAYS),
    solarDayProgress,
    sunAngleRad,
    isDaylight,
    solarIntensity,
    orbitalRadiusFactor,
    phaseLabel,
  };
}

/**
 * Generates deterministic base terrain elevation around a flat spawn plain (|x| < 260).
 * Lower y means higher altitude on screen (canvas coordinates).
 */
export function sampleBaseElevation(x: number): number {
  const plainBlend = clamp((Math.abs(x) - 210) / 180, 0, 1);
  const smooth = plainBlend * plainBlend * (3 - 2 * plainBlend);

  const wave1 = Math.sin(x * 0.0022) * 34;
  const wave2 = Math.sin(x * 0.0061 + 1.4) * 14;
  const wave3 = Math.cos(x * 0.0155 + 0.3) * 5;
  return (wave1 + wave2 + wave3) * smooth;
}

/**
 * Computes surface offset (positive = downward depression) from a crater bowl.
 */
export function craterDepressionAt(x: number, crater: CraterZone): number {
  const dx = Math.abs(x - crater.x);
  if (dx >= crater.radius * 1.28) return 0;

  if (dx <= crater.radius) {
    // Concave bowl with flatter icy floor
    const u = dx / crater.radius;
    return crater.depth * (1 - Math.pow(u, 2.35));
  }
  // Raised ejecta rim just outside crater edge
  const rimT = (dx - crater.radius) / (crater.radius * 0.28);
  return -crater.depth * 0.22 * Math.sin((1 - rimT) * Math.PI);
}

/**
 * Computes upward elevation offset (positive = taller cliff) from a lobate scarp.
 * One side is a steep thrust-fault face; the opposite side is a sloped ramp.
 */
export function scarpLiftAt(x: number, scarp: ScarpCliff): number {
  if (scarp.height <= 0.1) return 0;
  const local = x - scarp.x;
  const half = scarp.width * 0.5;
  if (local < -half || local > half) return 0;

  // Normalize position along facing direction:
  // u = 0 at back ramp base, u = 0.78 at cliff crest, u = 1 at steep fault toe
  const u = scarp.facing === 1 ? (local + half) / scarp.width : (half - local) / scarp.width;
  if (u <= 0.78) {
    const t = u / 0.78;
    return scarp.height * Math.pow(t, 0.85);
  }
  const t = (1 - u) / 0.22;
  return scarp.height * (t * t * (3 - 2 * t));
}

/**
 * Full surface height in canvas Y (where baseline is 0, positive is DOWN into crater, negative is UP onto scarp).
 */
export function sampleSurfaceY(
  x: number,
  craters: readonly CraterZone[],
  scarps: readonly ScarpCliff[]
): number {
  let y = sampleBaseElevation(x);
  for (let i = 0; i < craters.length; i++) {
    y += craterDepressionAt(x, craters[i]);
  }
  for (let i = 0; i < scarps.length; i++) {
    y -= scarpLiftAt(x, scarps[i]);
  }
  return y;
}

/**
 * Evaluates whether position x sits in permanent crater shadow or temporary scarp lee shadow.
 */
export function evaluateShadow(
  x: number,
  orbital: OrbitalState,
  craters: readonly CraterZone[],
  scarps: readonly ScarpCliff[]
): { inShadow: boolean; kind: 'none' | 'crater' | 'scarp'; activeCrater: CraterZone | null } {
  // Deep polar craters hold permanently shadowed floors regardless of Sun angle!
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    if (Math.abs(x - c.x) <= c.radius * 0.68) {
      return { inShadow: true, kind: 'crater', activeCrater: c };
    }
  }

  // At night everything is in shadow
  if (!orbital.isDaylight) {
    return { inShadow: true, kind: 'none', activeCrater: null };
  }

  // Lee shadow behind tall lobate scarps when the Sun is angled
  const cosSun = Math.cos(orbital.sunAngleRad);
  const sinSun = Math.max(0.18, Math.sin(orbital.sunAngleRad));
  const shadowDir = -Math.sign(cosSun || 1);
  for (let i = 0; i < scarps.length; i++) {
    const s = scarps[i];
    if (s.height < 28) continue;
    const shadowLength = clamp((s.height * 1.45) / sinSun, 55, 290);
    const dx = (x - s.x) * shadowDir;
    if (dx > 6 && dx < shadowLength + s.width * 0.25) {
      return { inShadow: true, kind: 'scarp', activeCrater: null };
    }
  }

  return { inShadow: false, kind: 'none', activeCrater: null };
}

/**
 * Computes ambient regolith temperature in °C based on orbital solar angle and local shadow.
 * Ranges from -180°C (night / permanent polar crater) up to +430°C (perihelion noon).
 */
export function computeAmbientTempC(
  orbital: OrbitalState,
  inShadow: boolean,
  shadowKind: 'none' | 'crater' | 'scarp'
): number {
  if (shadowKind === 'crater') {
    return TEMP_MIN_NIGHT_C;
  }
  if (!orbital.isDaylight) {
    // Cooling curve drops swiftly after sunset toward -180°C
    const nightProgress = (orbital.sunAngleRad - Math.PI) / Math.PI; // 0..1
    const chill = Math.sin(clamp(nightProgress, 0, 1) * Math.PI);
    return Math.round(lerp(-125, TEMP_MIN_NIGHT_C, Math.pow(chill, 0.45)));
  }

  const litTemp = lerp(
    -70,
    TEMP_MAX_DAY_C,
    clamp(orbital.solarIntensity * 1.04, 0, 1)
  );
  if (shadowKind === 'scarp' && inShadow) {
    // Scarp shadows substantially reduce radiative load even during peak day
    return Math.round(lerp(litTemp, -55, 0.68));
  }
  return Math.round(litTemp);
}

/**
 * Calculates how much solar wind radiation/heat is deflected by:
 * - Mercury's weak ~1% Earth-strength passive magnetic field (0.20)
 * - Active rover Mag-Shield capacitor boost (up to 0.86)
 * - Natural shadow shelter behind crater rim / scarp cliff (0.72)
 */
export function getShieldDeflection(
  shieldBoostActive: boolean,
  inShadow: boolean,
  shadowKind: 'none' | 'crater' | 'scarp'
): number {
  let deflection = 0.2; // Weak intrinsic 1% magnetosphere
  if (shadowKind === 'crater') {
    deflection = Math.max(deflection, 0.88);
  } else if (shadowKind === 'scarp' && inShadow) {
    deflection = Math.max(deflection, 0.72);
  }
  if (shieldBoostActive) {
    deflection = Math.max(deflection, 0.86);
  }
  return deflection;
}

/**
 * Advances rover internal thermal regulation, solar charging, and ice coolant consumption.
 * Daylight charges solar panels fast but spikes temperature toward +430°C.
 * Shadow cools the rover and yields polar ice, but disables solar charging and plunges to -180°C.
 */
export function stepThermalState(input: ThermalStepInput): ThermalStepOutput {
  const dt = Math.max(0, Math.min(input.dt, 0.1));
  let { suitTempC, power, ice } = input;

  // Solar charging only works in sunlight
  const solarCharging = !input.inShadow && input.solarIntensity > 0.1;
  if (solarCharging) {
    power = clamp(power + (16 + 22 * input.solarIntensity) * dt, 0, 100);
  } else {
    // Passive systems drain gently in darkness
    power = clamp(power - 3.6 * dt, 0, 100);
  }

  // Passive heat transfer toward ambient Mercury temperature
  const conductionRate = input.inShadow ? 0.14 : 0.17;
  suitTempC += (input.ambientTempC - suitTempC) * conductionRate * dt;

  // Active coolant regulation when overheating (uses polar water ice)
  if (suitTempC > 72 && ice > 0) {
    const iceRate = suitTempC > 160 ? 5.2 : 2.6;
    const spent = Math.min(ice, iceRate * dt);
    ice -= spent;
    suitTempC -= spent * 12.5;
  }

  // Manual cryo-vent burst for rapid emergency cooling
  if (input.cryoBurstActive) {
    suitTempC -= 140 * dt;
  }

  // Active electrical heater when freezing (uses solar power, or emergency ice fuel)
  if (suitTempC < -18 && power > 0) {
    const heatRate = suitTempC < -85 ? 11 : 6.2;
    const spent = Math.min(power, heatRate * dt);
    power -= spent;
    suitTempC += spent * 6.5;
  }

  // Mag-shield overcharge draws power directly
  if (input.shieldBoostActive && power > 0) {
    power = clamp(power - 16 * dt, 0, 100);
  }

  suitTempC = clamp(suitTempC, TEMP_MIN_NIGHT_C, TEMP_MAX_DAY_C);
  power = clamp(power, 0, 100);
  ice = clamp(ice, 0, MAX_ICE);

  let thermalState: ThermalStepOutput['thermalState'] = 'optimal';
  let thermalDamagePerSec = 0;

  if (suitTempC >= SUIT_CRITICAL_MAX_C) {
    thermalState = 'critical_hot';
    thermalDamagePerSec = 0.65;
  } else if (suitTempC > SUIT_SAFE_MAX_C) {
    thermalState = 'hot';
    thermalDamagePerSec = 0.08;
  } else if (suitTempC <= SUIT_CRITICAL_MIN_C) {
    thermalState = 'critical_cold';
    thermalDamagePerSec = 0.55;
  } else if (suitTempC < SUIT_SAFE_MIN_C) {
    thermalState = 'cold';
    thermalDamagePerSec = 0.06;
  }

  return {
    suitTempC,
    power,
    ice,
    thermalDamagePerSec,
    thermalState,
    solarCharging,
  };
}

/**
 * Generates deterministic initial polar craters flanking the open spawn plain.
 */
export function createCraterAround(index: number): CraterZone {
  // Crater 0 is positioned just to the right so players discover polar ice fast!
  const spacing = 1040;
  const jitter = (hash1D(index * 17.3 + 4.1) - 0.5) * 160;
  const baseX = index === 0 ? 460 : index === -1 ? -580 : index * spacing + jitter;
  const radius = 140 + hash1D(index * 9.7) * 50;
  const depth = 64 + hash1D(index * 23.1) * 24;
  const maxIce = 100;
  return {
    id: index,
    x: baseX,
    radius,
    depth,
    iceAmount: maxIce,
    maxIce,
    regenTimer: 0,
  };
}
