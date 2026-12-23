import { MERCURY_SOLAR_DAY_DAYS, MERCURY_YEAR_DAYS } from '../game/mercuryMath';

interface OrbitalDialProps {
  solarDay: number;
  yearDay: number;
  targetSolarDays: number;
  endless: boolean;
  phaseLabel: string;
}

export function OrbitalDial({
  solarDay,
  yearDay,
  targetSolarDays,
  endless,
  phaseLabel,
}: OrbitalDialProps) {
  const yearFrac = ((yearDay - 1) % MERCURY_YEAR_DAYS) / MERCURY_YEAR_DAYS;
  const orbitAngle = yearFrac * Math.PI * 2 - Math.PI * 0.5;
  const mx = 22 + Math.cos(orbitAngle) * 15;
  const my = 22 + Math.sin(orbitAngle) * 15;

  const progress = Math.min(1, solarDay / targetSolarDays);

  return (
    <div className="hud-surface rounded-sm px-3 py-2 flex items-center gap-3">
      <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
        <circle cx="22" cy="22" r="15" fill="none" stroke="rgba(255,244,210,0.22)" strokeWidth="1.2" />
        <circle
          cx="22"
          cy="22"
          r="19"
          fill="none"
          stroke="rgba(245,158,11,0.55)"
          strokeWidth="1.8"
          strokeDasharray={`${Math.round(progress * 119)} 119`}
          transform="rotate(-90 22 22)"
        />
        <circle cx="22" cy="22" r="5" fill="#fff4d2" />
        <circle cx={mx} cy={my} r="2.8" fill="#38bdf8" stroke="#050608" strokeWidth="1" />
      </svg>

      <div className="flex flex-col leading-tight min-w-[116px]">
        <div className="flex items-baseline gap-1.5 font-mono-tabular">
          <span className="text-lg font-semibold text-[#fff4d2]">{solarDay}</span>
          <span className="text-[11px] text-[#f3f1ec]/55">
            {endless ? 'DAY' : `/ ${MERCURY_SOLAR_DAY_DAYS} SOL`}
          </span>
        </div>
        <div className="text-[10.5px] font-mono-tabular text-[#f3f1ec]/70 whitespace-nowrap">
          Year {yearDay}/{MERCURY_YEAR_DAYS} · {phaseLabel}
        </div>
      </div>
    </div>
  );
}
