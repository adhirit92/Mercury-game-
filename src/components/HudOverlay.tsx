import { Volume2, VolumeX, Pause, RotateCcw, Snowflake, Shield, Radio, BookOpen, Settings } from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { BasinRadar } from './BasinRadar';
import { OrbitalDial } from './OrbitalDial';

interface HudOverlayProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onCryoVent: () => void;
  onToggleLog: () => void;
  onOpenSettings: () => void;
  onDismissTransmission: () => void;
  onTouchControl: (moveDir: -1 | 0 | 1, turnDir: -1 | 0 | 1, jump: boolean, shield: boolean) => void;
}

function tempBarPercent(tempC: number): number {
  return Math.max(0, Math.min(100, ((tempC + 180) / 610) * 100));
}

export function HudOverlay({
  hud,
  onToggleMute,
  onPause,
  onRestart,
  onCryoVent,
  onToggleLog,
  onOpenSettings,
  onDismissTransmission,
  onTouchControl,
}: HudOverlayProps) {
  const ambientPct = tempBarPercent(hud.ambientTempC);
  const suitPct = tempBarPercent(hud.suitTempC);
  const tempColor =
    hud.thermalState === 'critical_hot'
      ? '#ef4444'
      : hud.thermalState === 'hot'
      ? '#f59e0b'
      : hud.thermalState === 'critical_cold'
      ? '#38bdf8'
      : hud.thermalState === 'cold'
      ? '#7dd3fc'
      : '#f3f1ec';

  const statusTag = hud.ventAlert
    ? 'Thermal Vent Nearby'
    : hud.stormActive
    ? 'Solar Wind Surge'
    : hud.harvestingIce
    ? 'Mining Polar Ice'
    : hud.shadowKind === 'crater'
    ? 'Crater Shadow'
    : hud.shadowKind === 'scarp'
    ? 'Scarp Shadow'
    : hud.solarCharging
    ? 'Solar Charging'
    : 'Deep Night';

  const statusTone = hud.ventAlert
    ? 'text-[#f87171]'
    : hud.stormActive
    ? 'text-[#fbbf24]'
    : hud.harvestingIce || hud.shadowKind === 'crater'
    ? 'text-[#38bdf8]'
    : hud.solarCharging
    ? 'text-[#fde68a]'
    : 'text-[#cbd5e1]';

  // Bearing arrow rotates to point straight toward the active Story Beacon relative to rover heading
  const arrowDeg = Math.round((-hud.objectiveBearingRad * 180) / Math.PI);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Compact Vitals Left · Compass Objective Center · Orbital Clock + Utils Right */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Vitals Cluster */}
        <div className="hud-surface rounded-sm px-3.5 py-2.5 flex flex-col gap-2 min-w-[205px]">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[#f3f1ec]/60">
              Hull
            </span>
            <div className="flex items-center gap-1.5" aria-label={`Hull ${hud.hull} of ${hud.maxHull}`}>
              {Array.from({ length: hud.maxHull }).map((_, i) => {
                const full = i < hud.hull;
                return (
                  <svg key={i} viewBox="0 0 18 14" className="w-[18px] h-[14px]">
                    <polygon
                      points="4,1 14,1 17,7 14,13 4,13 1,7"
                      fill={full ? (hud.hull <= 2 ? '#ef4444' : '#f3f1ec') : 'rgba(255,244,210,0.08)'}
                      stroke={full ? '#050608' : 'rgba(255,244,210,0.28)'}
                      strokeWidth="1.2"
                    />
                  </svg>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[#f3f1ec]/60 w-9">
              Pwr
            </span>
            <div className="flex-1 h-2 bg-white/10 rounded-[1px] overflow-hidden">
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${hud.power}%`,
                  backgroundColor: hud.power < 22 ? '#ef4444' : '#f59e0b',
                }}
              />
            </div>
            <span className="font-mono-tabular text-[11px] text-[#fff4d2] w-8 text-right">
              {hud.power}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[#f3f1ec]/60 w-9">
              Ice
            </span>
            <div className="flex-1 h-2 bg-white/10 rounded-[1px] overflow-hidden">
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${hud.ice}%`,
                  backgroundColor: '#38bdf8',
                }}
              />
            </div>
            <span className="font-mono-tabular text-[11px] text-[#7dd3fc] w-8 text-right">
              {hud.ice}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[#f3f1ec]/60 w-9">
              Mag
            </span>
            <div className="flex-1 h-1.5 bg-white/10 rounded-[1px] overflow-hidden">
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${hud.shieldCharge}%`,
                  backgroundColor: hud.shieldActive ? '#93c5fd' : '#60a5fa',
                }}
              />
            </div>
            <span className="font-mono-tabular text-[10px] text-[#93c5fd] w-8 text-right">
              {hud.shieldActive ? 'ON' : '1%'}
            </span>
          </div>
        </div>

        {/* Center Story Waypoint Compass & Transient Event */}
        <div className="hidden md:flex flex-col items-center gap-1.5 max-w-md">
          <div className="hud-surface rounded-sm px-3.5 py-1.5 flex items-center gap-3">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 shrink-0 text-[#f59e0b]"
              style={{ transform: `rotate(${arrowDeg}deg)` }}
              aria-hidden="true"
            >
              <polygon points="12,2 20,20 12,15 4,20" fill="currentColor" />
            </svg>
            <div className="flex flex-col leading-tight">
              <div className="font-mono-tabular text-[11px] font-semibold text-[#fff4d2]">
                {hud.objectiveCode}
                {hud.objectiveDistM > 0 && (
                  <span className="text-[#f59e0b] ml-1.5">{hud.objectiveDistM}m</span>
                )}
                <span className="text-[#f3f1ec]/45 mx-1.5">·</span>
                <span className="text-[#7dd3fc]">
                  {hud.beaconsActivated}/{hud.totalBeacons} Relays
                </span>
              </div>
              <span className="text-[10.5px] text-[#f3f1ec]/70 whitespace-nowrap">
                {hud.objectiveHint}
              </span>
            </div>
          </div>

          {hud.eventBanner && (
            <div
              className={`font-mono-tabular text-xs font-medium tracking-wide hud-stroke text-center ${
                hud.eventTone === 'red'
                  ? 'text-[#f87171]'
                  : hud.eventTone === 'amber'
                  ? 'text-[#fbbf24]'
                  : hud.eventTone === 'cyan'
                  ? 'text-[#7dd3fc]'
                  : 'text-[#f3f1ec]'
              }`}
            >
              {hud.eventBanner}
            </div>
          )}
        </div>

        {/* Top-Right Orbital Clock + Utility Icon Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <OrbitalDial
              solarDay={hud.solarDay}
              yearDay={hud.yearDay}
              targetSolarDays={hud.targetSolarDays}
              endless={hud.endless}
              phaseLabel={hud.phaseLabel}
            />
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open settings"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSettings();
                }}
                className="hud-btn hud-surface cursor-pointer w-9 h-9 rounded-sm flex items-center justify-center text-[#f3f1ec]/80 hover:text-[#fff4d2]"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Mission log"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLog();
                }}
                className="hud-btn hud-surface cursor-pointer w-9 h-9 rounded-sm flex items-center justify-center text-[#f3f1ec]/80 hover:text-[#fff4d2]"
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="hud-btn hud-surface cursor-pointer w-9 h-9 rounded-sm flex items-center justify-center text-[#f3f1ec]/80 hover:text-[#fff4d2]"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className="hud-btn hud-surface cursor-pointer w-9 h-9 rounded-sm flex items-center justify-center text-[#f3f1ec]/80 hover:text-[#fff4d2]"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart run"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="hud-btn hud-surface cursor-pointer w-9 h-9 rounded-sm flex items-center justify-center text-[#f3f1ec]/80 hover:text-[#fff4d2]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="font-mono-tabular text-[11px] hud-stroke text-right pr-1">
            <span className={statusTone}>{statusTag}</span>
            <span className="text-[#f3f1ec]/45 mx-1.5">·</span>
            <span className="text-[#f3f1ec]/80">Score {hud.score.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Thermometer Left · Story Transmission Center · Quick Actions Right */}
      <div className="flex items-end justify-between gap-3">
        {/* Thermometer Readout */}
        <div className="hud-surface rounded-sm px-3.5 py-2.5 flex flex-col gap-1.5 min-w-[228px] sm:min-w-[258px]">
          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-1.5 font-mono-tabular">
              <span className="text-2xl font-semibold leading-none" style={{ color: tempColor }}>
                {hud.suitTempC > 0 ? `+${hud.suitTempC}` : hud.suitTempC}°C
              </span>
              <span className="text-[10px] uppercase tracking-[0.12em] text-[#f3f1ec]/55">
                Core
              </span>
            </div>
            <div className="font-mono-tabular text-[11px] text-[#f3f1ec]/75">
              Surface {hud.ambientTempC > 0 ? `+${hud.ambientTempC}` : hud.ambientTempC}°C
            </div>
          </div>

          <div className="relative h-2.5 w-full rounded-[1px] overflow-hidden bg-gradient-to-r from-[#0ea5e9] via-[#475569] via-45% to-[#ef4444]">
            <div
              className="absolute top-0 bottom-0 border-x border-white/55 bg-white/10"
              style={{
                left: `${tempBarPercent(-45)}%`,
                width: `${tempBarPercent(110) - tempBarPercent(-45)}%`,
              }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white/75"
              style={{ left: `${ambientPct}%` }}
            />
            <div
              className="absolute -top-0.5 -bottom-0.5 w-1.5 bg-[#fff4d2] border border-[#050608] -translate-x-1/2"
              style={{ left: `${suitPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between font-mono-tabular text-[9.5px] text-[#f3f1ec]/52">
            <span>-180°C</span>
            <span>Safe Zone</span>
            <span>+430°C</span>
          </div>
        </div>

        {/* Non-blocking Story Radio Transmission */}
        {hud.activeTransmission && (
          <div className="hidden sm:flex hud-surface pointer-events-auto rounded-sm px-4 py-2.5 max-w-lg items-start gap-3">
            <Radio
              className={`w-4 h-4 mt-0.5 shrink-0 ${
                hud.activeTransmission.speaker === 'Helios Orbit' ? 'text-[#38bdf8]' : 'text-[#fbbf24]'
              }`}
            />
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[#f3f1ec]/72">
                  {hud.activeTransmission.chapter} · {hud.activeTransmission.speaker}
                </span>
                <button
                  type="button"
                  onClick={onDismissTransmission}
                  aria-label="Dismiss transmission"
                  className="cursor-pointer font-mono-tabular text-[10px] text-[#f3f1ec]/50 hover:text-[#fff4d2]"
                >
                  Close [C]
                </button>
              </div>
              <p className="text-[12.5px] leading-snug text-[#f3f1ec]/92">
                {hud.activeTransmission.line}
              </p>
            </div>
          </div>
        )}

        {/* Right: Basin Radar + Active Cryo Vent + Mobile Touch Pad */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto">
          <BasinRadar
            roverX={hud.roverX}
            roverZ={hud.roverZ}
            roverYaw={hud.roverYaw}
            worldRadius={hud.worldRadius}
            beaconsActivated={hud.beaconsActivated}
            ventAlert={hud.ventAlert}
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCryoVent();
            }}
            disabled={hud.cryoCooldown > 0 || hud.ice < 10}
            className="hud-btn hud-surface cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed px-3 py-2 rounded-sm flex items-center gap-2 text-xs font-mono-tabular text-[#7dd3fc] whitespace-nowrap"
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span>
              {hud.cryoCooldown > 0 ? `Cryo ${hud.cryoCooldown.toFixed(1)}s` : 'Cryo [Q]'}
            </span>
          </button>

          <div className="flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              aria-label="Steer left"
              onTouchStart={() => onTouchControl(1, -1, false, false)}
              onTouchEnd={() => onTouchControl(0, 0, false, false)}
              className="hud-surface w-10 h-10 rounded-sm font-mono-tabular text-sm text-[#fff4d2]"
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Drive forward"
              onTouchStart={() => onTouchControl(1, 0, false, false)}
              onTouchEnd={() => onTouchControl(0, 0, false, false)}
              className="hud-surface w-10 h-10 rounded-sm font-mono-tabular text-sm text-[#fff4d2]"
            >
              ▲
            </button>
            <button
              type="button"
              aria-label="Steer right"
              onTouchStart={() => onTouchControl(1, 1, false, false)}
              onTouchEnd={() => onTouchControl(0, 0, false, false)}
              className="hud-surface w-10 h-10 rounded-sm font-mono-tabular text-sm text-[#fff4d2]"
            >
              ▶
            </button>
            <button
              type="button"
              aria-label="Mag shield"
              onTouchStart={() => onTouchControl(0, 0, false, true)}
              onTouchEnd={() => onTouchControl(0, 0, false, false)}
              className="hud-surface w-10 h-10 rounded-sm flex items-center justify-center text-[#60a5fa]"
            >
              <Shield className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
