export interface StoryBeacon {
  id: number;
  code: string;
  title: string;
  x: number;
  z: number;
  triggerRadius: number;
  objectiveHint: string;
  speaker: string;
  transmission: string;
  isExtraction?: boolean;
}

export interface StoryTransmission {
  id: string;
  chapter: string;
  speaker: string;
  line: string;
  solarDay: number;
}

export interface CraterDef3D {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
  depth: number;
  hasIce: boolean;
}

export interface ScarpDef3D {
  id: number;
  name: string;
  x: number;
  z: number;
  length: number;
  width: number;
  height: number;
  angle: number; // rotation around Y in radians
}

export interface VentDef3D {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
  phaseOffset: number;
  periodSec: number;
}

export const WORLD_RADIUS = 185;

export const CRATERS_3D: readonly CraterDef3D[] = [
  {
    id: 0,
    name: 'Shiva Polar Bowl',
    x: 38,
    z: -32,
    radius: 20,
    depth: 6.8,
    hasIce: true,
  },
  {
    id: 1,
    name: 'Prokofiev Rim',
    x: -54,
    z: -48,
    radius: 24,
    depth: 7.6,
    hasIce: true,
  },
  {
    id: 2,
    name: 'Caloris Pocket',
    x: -78,
    z: 36,
    radius: 19,
    depth: 5.8,
    hasIce: true,
  },
  {
    id: 3,
    name: 'Kandinsky Hollow',
    x: 84,
    z: 24,
    radius: 21,
    depth: 6.5,
    hasIce: true,
  },
  {
    id: 4,
    name: 'Tolstoy Deep',
    x: 72,
    z: -92,
    radius: 24,
    depth: 7.8,
    hasIce: true,
  },
  {
    id: 5,
    name: 'Borealis Bastion',
    x: 0,
    z: -138,
    radius: 27,
    depth: 8.2,
    hasIce: true,
  },
];

export const SCARPS_3D: readonly ScarpDef3D[] = [
  {
    id: 0,
    name: 'Discovery Rupes',
    x: -8,
    z: -46,
    length: 52,
    width: 15,
    height: 6.2,
    angle: 0.25,
  },
  {
    id: 1,
    name: 'Enterprise Ridge',
    x: 56,
    z: 4,
    length: 48,
    width: 14,
    height: 5.6,
    angle: -0.62,
  },
  {
    id: 2,
    name: 'Victoria Fault',
    x: -52,
    z: -8,
    length: 44,
    width: 13.5,
    height: 5.4,
    angle: 0.78,
  },
  {
    id: 3,
    name: 'Beagle Scarp',
    x: -34,
    z: -94,
    length: 56,
    width: 15.5,
    height: 6.8,
    angle: -0.35,
  },
  {
    id: 4,
    name: 'Carnegie Wall',
    x: 42,
    z: -112,
    length: 46,
    width: 14,
    height: 6.0,
    angle: 0.54,
  },
  {
    id: 5,
    name: 'Antoniadi Thrust',
    x: -98,
    z: -56,
    length: 50,
    width: 15,
    height: 6.4,
    angle: 1.12,
  },
];

export const VENTS_3D: readonly VentDef3D[] = [
  { id: 0, name: 'Sulfur Crack', x: 18, z: -18, radius: 5.8, phaseOffset: 0.4, periodSec: 7.5 },
  { id: 1, name: 'Sodium Fissure', x: -12, z: -26, radius: 6.2, phaseOffset: 2.1, periodSec: 8.2 },
  { id: 2, name: 'Basalt Blowout', x: 4, z: -72, radius: 6.8, phaseOffset: 4.0, periodSec: 7.0 },
  { id: 3, name: 'Iron Chimney', x: -76, z: -18, radius: 6.4, phaseOffset: 1.2, periodSec: 8.5 },
  { id: 4, name: 'Helios Vent', x: 56, z: -64, radius: 6.6, phaseOffset: 3.3, periodSec: 7.2 },
  { id: 5, name: 'Borealis Breach', x: 18, z: -114, radius: 6.4, phaseOffset: 5.1, periodSec: 6.8 },
  { id: 6, name: 'Dusk Geyser', x: -34, z: -118, radius: 6.6, phaseOffset: 0.9, periodSec: 7.6 },
  { id: 7, name: 'Caloris Plume', x: 82, z: -22, radius: 6.4, phaseOffset: 2.8, periodSec: 8.0 },
];

export const STORY_INTRO: StoryTransmission = {
  id: 'intro',
  chapter: 'Act I · First Light',
  speaker: 'Dr. Maya Lin',
  line: 'Orbital uplink severed across a massive 370m basin. Dodge thermal vents and basalt boulders while crossing 6 deep-space relays to reach Borealis Pad.',
  solarDay: 0,
};

export const STORY_BEACONS: readonly StoryBeacon[] = [
  {
    id: 0,
    code: 'Relay 01',
    title: 'Terminator Mast',
    x: 11,
    z: -24,
    triggerRadius: 6.8,
    objectiveHint: 'Reach Relay 01 across the basalt plain',
    speaker: 'Helios Orbit',
    transmission: 'Signal locked, Maya! Notice the erupting sodium vents between the scarps—time your run or shield up before dipping into Shiva Polar Bowl ahead.',
  },
  {
    id: 1,
    code: 'Relay 02',
    title: 'Cryo Vault',
    x: 38,
    z: -32,
    triggerRadius: 7.2,
    objectiveHint: 'Mine -180°C ice & activate Relay 02 in Shiva Crater',
    speaker: 'Dr. Maya Lin',
    transmission: 'Relay 02 online. Water ice banked for emergency cryo cooling. Next vector climbs west across Discovery Rupes into Prokofiev Rim.',
  },
  {
    id: 2,
    code: 'Relay 03',
    title: 'Iron Scarp',
    x: -54,
    z: -48,
    triggerRadius: 7.5,
    objectiveHint: 'Cross Discovery Rupes to Relay 03',
    speaker: 'Helios Orbit',
    transmission: 'Major contraction tremor detected! The fault walls resist steep climbs—hit Space for a low-gravity thruster boost when cresting ridges.',
  },
  {
    id: 3,
    code: 'Relay 04',
    title: 'Sodium Trench',
    x: -94,
    z: 8,
    triggerRadius: 7.2,
    objectiveHint: 'Brave the western boulder field to Relay 04',
    speaker: 'Dr. Maya Lin',
    transmission: 'Relay 04 broadcasting through the golden sodium haze. Meteoroid intensity is climbing fast—swing wide east toward Tolstoy Deep.',
  },
  {
    id: 4,
    code: 'Relay 05',
    title: 'Thermal Ridge',
    x: 72,
    z: -92,
    triggerRadius: 7.5,
    objectiveHint: 'Cross central fault valley to Relay 05',
    speaker: 'Helios Orbit',
    transmission: 'Final uplink vector unlocked! Borealis Bastion lies dead northwest past Carnegie Wall. Save your Mag-Shield capacitor for the storm surge!',
  },
  {
    id: 5,
    code: 'Relay 06',
    title: 'Borealis Pad',
    x: 0,
    z: -138,
    triggerRadius: 8.5,
    objectiveHint: 'Reach Borealis Crater Extraction Pad',
    speaker: 'Helios Orbit',
    transmission: 'Borealis Extraction Beacon ignited across the entire basin! Lander descent locked through the sodium tail—you conquered Mercury.',
    isExtraction: true,
  },
];

export const STORY_MILESTONES: Record<'storm' | 'quake' | 'night', Omit<StoryTransmission, 'solarDay'>> = {
  storm: {
    id: 'storm',
    chapter: 'Solar Surge',
    speaker: 'Helios Orbit',
    line: 'Coronal gust inbound! Mercury’s magnetic field is only 1% as strong as Earth’s—use Mag-Shield [Shift] or shelter inside crater shadow.',
  },
  quake: {
    id: 'quake',
    chapter: 'Shrinking Core',
    speaker: 'Dr. Maya Lin',
    line: 'Another fault tremor beneath the wheels. Billions of years of core cooling keep buckling Mercury’s crust into steeper scarps.',
  },
  night: {
    id: 'night',
    chapter: 'Deep Night',
    speaker: 'Dr. Maya Lin',
    line: 'Sun below the horizon—temperatures plunging toward -180°C. High-beam lamps engaged; ration battery reserves until dawn.',
  },
};

export function getActiveBeacon(completedCount: number): StoryBeacon | null {
  if (completedCount >= STORY_BEACONS.length) return null;
  return STORY_BEACONS[completedCount];
}
