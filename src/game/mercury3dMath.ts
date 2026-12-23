import { clamp } from './mercuryMath';
import { CRATERS_3D, SCARPS_3D, WORLD_RADIUS, type CraterDef3D, type ScarpDef3D } from './story';
import type { OrbitalState } from './types';

/**
 * Deterministic 3D Mercury heightfield (Y up in meters).
 * Keeps spawn area (0, 0) smooth and gently rises around the natural crater rim perimeter
 * so the outdoor world never feels boxed inside an artificial wall.
 */
export function sampleTerrain3D(
  x: number,
  z: number,
  craters: readonly CraterDef3D[] = CRATERS_3D,
  scarps: readonly ScarpDef3D[] = SCARPS_3D
): number {
  const distFromCenter = Math.hypot(x, z);
  const plainBlend = clamp((distFromCenter - 7) / 14, 0, 1);
  const smoothPlain = plainBlend * plainBlend * (3 - 2 * plainBlend);

  // Multi-octave rolling Mercury mare regolith with crisp micro-ridges
  let y =
    (Math.sin(x * 0.052) * 1.15 +
      Math.cos(z * 0.048 + 0.6) * 1.2 +
      Math.sin((x + z) * 0.032) * 0.85 +
      Math.sin(x * 0.14 - z * 0.11) * 0.36 +
      Math.cos(x * 0.21 + z * 0.18) * 0.16) *
    smoothPlain;

  // Natural cratered horizon mountains rising past the expanded playable basin
  if (distFromCenter > WORLD_RADIUS - 22) {
    const t = clamp((distFromCenter - (WORLD_RADIUS - 22)) / 52, 0, 1.35);
    const angle = Math.atan2(z, x);
    y +=
      t * t * 14.0 +
      (Math.sin(angle * 11) * 3.2 + Math.cos(angle * 19 + 0.8) * 1.9) * t;
  }

  // Carve permanently shadowed polar craters with slightly raised ejecta rims
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < c.radius) {
      const u = d / c.radius;
      // Smooth concave floor dipping downward
      y -= c.depth * (1 - Math.pow(u, 2.25));
    } else if (d < c.radius * 1.36) {
      const rimT = (d - c.radius) / (c.radius * 0.36);
      y += c.depth * 0.24 * Math.sin((1 - rimT) * Math.PI);
    }
  }

  // Thrust up steep lobate scarp ridges (core contraction faults)
  for (let i = 0; i < scarps.length; i++) {
    const s = scarps[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const cosA = Math.cos(-s.angle);
    const sinA = Math.sin(-s.angle);
    const lx = dx * cosA - dz * sinA; // along ridge length
    const lz = dx * sinA + dz * cosA; // across cliff face

    const halfL = s.length * 0.5;
    const halfW = s.width * 0.5;
    if (Math.abs(lx) < halfL && Math.abs(lz) < halfW) {
      const uLen = 1 - Math.pow(Math.abs(lx) / halfL, 3);
      // Asymmetric profile: gentle ramp on +Z side, steep fault face on -Z side
      const wNorm = (lz + halfW) / s.width; // 0 (-Z steep) -> 1 (+Z ramp)
      const profile =
        wNorm < 0.28
          ? Math.pow(wNorm / 0.28, 0.72)
          : Math.pow((1 - wNorm) / 0.72, 1.35);
      y += s.height * uLen * profile;
    }
  }

  return y;
}

/**
 * Estimates unit terrain normal at (x, z) via central finite differences.
 */
export function sampleNormal3D(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 0.6;
  const hL = sampleTerrain3D(x - e, z);
  const hR = sampleTerrain3D(x + e, z);
  const hD = sampleTerrain3D(x, z - e);
  const hU = sampleTerrain3D(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

/**
 * Evaluates permanent polar crater shadow or scarp lee shadow in 3D space.
 */
export function evaluateShadow3D(
  x: number,
  z: number,
  orbital: OrbitalState,
  craters: readonly CraterDef3D[] = CRATERS_3D,
  scarps: readonly ScarpDef3D[] = SCARPS_3D
): { inShadow: boolean; kind: 'none' | 'crater' | 'scarp'; crater: CraterDef3D | null } {
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    if (Math.hypot(x - c.x, z - c.z) <= c.radius * 0.72) {
      return { inShadow: true, kind: 'crater', crater: c };
    }
  }

  if (!orbital.isDaylight) {
    return { inShadow: true, kind: 'none', crater: null };
  }

  // Approximate scarp lee shadow away from the Sun direction along X
  const shadowDirX = -Math.sign(Math.cos(orbital.sunAngleRad) || 1);
  for (let i = 0; i < scarps.length; i++) {
    const s = scarps[i];
    const distZ = Math.abs(z - s.z);
    const dx = (x - s.x) * shadowDirX;
    if (distZ < s.length * 0.55 && dx > 1 && dx < 12) {
      return { inShadow: true, kind: 'scarp', crater: null };
    }
  }

  return { inShadow: false, kind: 'none', crater: null };
}

/**
 * Computes shortest angle delta wrapped into [-PI, PI] for smooth compass heading cues.
 */
export function wrapAngleRad(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes bearing angle from rover position/heading to a target 3D point.
 */
export function computeRelativeBearing(
  roverX: number,
  roverZ: number,
  roverYaw: number,
  targetX: number,
  targetZ: number
): { distance: number; relativeRad: number } {
  const dx = targetX - roverX;
  const dz = targetZ - roverZ;
  const distance = Math.hypot(dx, dz);
  // Three.js forward with yaw = 0 faces -Z: forward = (-sin(yaw), -cos(yaw))
  const targetAngle = Math.atan2(-dx, -dz);
  const relativeRad = wrapAngleRad(targetAngle - roverYaw);
  return { distance, relativeRad };
}
