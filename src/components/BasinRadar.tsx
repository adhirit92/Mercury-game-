import { CRATERS_3D, SCARPS_3D, STORY_BEACONS, VENTS_3D } from '../game/story';

interface BasinRadarProps {
  roverX: number;
  roverZ: number;
  roverYaw: number;
  worldRadius: number;
  beaconsActivated: number;
  ventAlert: boolean;
}

/**
 * Compact circular SVG topographic radar mapping polar ice craters (cyan),
 * lobate scarps (slate), erupting thermal vents (orange), story relays (amber/cyan),
 * and live rover heading across the expanded 370m Mercury basin.
 */
export function BasinRadar({
  roverX,
  roverZ,
  roverYaw,
  worldRadius,
  beaconsActivated,
  ventAlert,
}: BasinRadarProps) {
  const size = 104;
  const mid = size / 2;
  const scale = (mid - 7) / worldRadius;
  const toX = (wx: number) => mid + wx * scale;
  const toY = (wz: number) => mid + wz * scale;
  // Convert Three.js yaw (0 = -Z up on radar) to CSS rotation degrees clockwise
  const headingDeg = Math.round((-roverYaw * 180) / Math.PI);

  return (
    <div
      className={`hud-surface hidden sm:flex flex-col items-center rounded-sm p-1.5 ${
        ventAlert ? 'ring-1 ring-[#ef4444]/80' : ''
      }`}
      aria-label="Basin topographic radar"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {/* Range rings */}
        <circle cx={mid} cy={mid} r={mid - 4} fill="rgba(4,5,8,0.82)" stroke="rgba(255,244,210,0.18)" strokeWidth="1" />
        <circle cx={mid} cy={mid} r={(mid - 4) * 0.55} fill="none" stroke="rgba(255,244,210,0.08)" strokeDasharray="2 3" />

        {/* Permanently shadowed polar craters (cyan) */}
        {CRATERS_3D.map((c) => (
          <circle
            key={c.id}
            cx={toX(c.x)}
            cy={toY(c.z)}
            r={Math.max(2.5, c.radius * scale)}
            fill="rgba(56,189,248,0.22)"
            stroke="rgba(56,189,248,0.55)"
            strokeWidth="0.7"
          />
        ))}

        {/* Lobate scarp ridges */}
        {SCARPS_3D.map((s) => {
          const dx = Math.cos(s.angle) * (s.length * 0.5) * scale;
          const dy = Math.sin(s.angle) * (s.length * 0.5) * scale;
          return (
            <line
              key={s.id}
              x1={toX(s.x) - dx}
              y1={toY(s.z) - dy}
              x2={toX(s.x) + dx}
              y2={toY(s.z) + dy}
              stroke="rgba(203,213,225,0.48)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          );
        })}

        {/* Volcanic thermal vent fissures (orange) */}
        {VENTS_3D.map((v) => (
          <circle key={v.id} cx={toX(v.x)} cy={toY(v.z)} r={1.8} fill="#f97316" fillOpacity="0.88" />
        ))}

        {/* Story Relay Beacons */}
        {STORY_BEACONS.map((b) => {
          const done = b.id < beaconsActivated;
          const active = b.id === beaconsActivated;
          const cx = toX(b.x);
          const cy = toY(b.z);
          return (
            <polygon
              key={b.id}
              points={`${cx},${cy - (active ? 4.2 : 2.8)} ${cx + (active ? 3.8 : 2.6)},${cy} ${cx},${cy + (active ? 4.2 : 2.8)} ${cx - (active ? 3.8 : 2.6)},${cy}`}
              fill={done ? '#38bdf8' : active ? '#f59e0b' : 'rgba(243,241,236,0.3)'}
              stroke={active ? '#fff4d2' : 'none'}
              strokeWidth="0.7"
            />
          );
        })}

        {/* Rover position & directional wedge */}
        <g transform={`translate(${toX(roverX)}, ${toY(roverZ)}) rotate(${headingDeg})`}>
          <polygon points="0,-5 3.6,3.6 0,1.6 -3.6,3.6" fill="#fff4d2" stroke="#050608" strokeWidth="0.7" />
        </g>
      </svg>
    </div>
  );
}
