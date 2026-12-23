export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';

export type EndReason = 'victory' | 'hull' | 'overheat' | 'freeze';

export interface CraterZone {
  id: number;
  x: number;
  radius: number;
  depth: number;
  iceAmount: number;
  maxIce: number;
  regenTimer: number;
}

export interface ScarpCliff {
  id: number;
  x: number;
  width: number;
  height: number;
  targetHeight: number;
  rising: boolean;
  /** Direction the steep fault face points: +1 faces right, -1 faces left */
  facing: 1 | -1;
  age: number;
  quakeWarn: number;
}

export interface Meteoroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  targetX: number;
  targetY: number;
  warningTime: number;
  maxWarning: number;
  active: boolean;
}

export interface PickupOrb {
  id: number;
  x: number;
  y: number;
  kind: 'ice' | 'iron' | 'sodium';
  value: number;
  age: number;
  bobSeed: number;
}

export interface OrbitalState {
  solarDay: number; // 0..176 (cycles in endless)
  yearDay: number; // 0..88
  orbitCount: number; // integer completed 88-day orbits
  solarDayProgress: number; // 0..1 within current solar day
  sunAngleRad: number; // 0 = east horizon, PI/2 = zenith, PI = west horizon, >PI = below horizon
  isDaylight: boolean;
  solarIntensity: number; // 0..1 (stronger near perihelion!)
  orbitalRadiusFactor: number; // 0 (aphelion) .. 1 (perihelion)
  phaseLabel: 'Dawn Terminator' | 'Perihelion Noon' | 'Dusk Terminator' | 'Deep Night';
}

export interface ThermalStepInput {
  suitTempC: number;
  ambientTempC: number;
  power: number;
  ice: number;
  dt: number;
  cryoBurstActive: boolean;
  shieldBoostActive: boolean;
  inShadow: boolean;
  solarIntensity: number;
}

export interface ThermalStepOutput {
  suitTempC: number;
  power: number;
  ice: number;
  thermalDamagePerSec: number;
  thermalState: 'optimal' | 'hot' | 'critical_hot' | 'cold' | 'critical_cold';
  solarCharging: boolean;
}

export interface SolarStormState {
  active: boolean;
  warning: boolean;
  timer: number;
  intensity: number; // 0..1
  nextIn: number;
  direction: 1 | -1; // direction wind blows from Sun
}

export interface HudSnapshot {
  mode: GameMode;
  endReason: EndReason | null;
  solarDay: number;
  yearDay: number;
  orbitNumber: number;
  targetSolarDays: number;
  endless: boolean;
  phaseLabel: OrbitalState['phaseLabel'];
  ambientTempC: number;
  suitTempC: number;
  thermalState: ThermalStepOutput['thermalState'];
  hull: number;
  maxHull: number;
  power: number;
  ice: number;
  maxIce: number;
  shieldCharge: number; // 0..100 capacitor
  shieldActive: boolean;
  inShadow: boolean;
  shadowKind: 'none' | 'crater' | 'scarp';
  stormWarning: boolean;
  stormActive: boolean;
  solarCharging: boolean;
  harvestingIce: boolean;
  cryoCooldown: number;
  distanceM: number;
  iceCollected: number;
  scarpsCrossed: number;
  score: number;
  bestDay: number;
  bestScore: number;
  muted: boolean;
  eventBanner: string | null;
  eventTone: 'amber' | 'cyan' | 'red' | 'slate';
  beaconsActivated: number;
  totalBeacons: number;
  objectiveCode: string;
  objectiveHint: string;
  objectiveDistM: number;
  objectiveBearingRad: number;
  activeTransmission: {
    id: string;
    chapter: string;
    speaker: string;
    line: string;
  } | null;
  missionLogCount: number;
  roverX: number;
  roverZ: number;
  roverYaw: number;
  worldRadius: number;
  ventAlert: boolean;
}

export interface EndRunSummary {
  reason: EndReason;
  solarDay: number;
  yearDay: number;
  distanceM: number;
  iceCollected: number;
  scarpsCrossed: number;
  beaconsActivated: number;
  totalBeacons: number;
  score: number;
  bestDay: number;
  bestScore: number;
  isNewBest: boolean;
}

export interface SavedRecords {
  bestDay: number;
  bestScore: number;
}
