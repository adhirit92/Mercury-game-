import { SlidersHorizontal, Volume2, Monitor, X, RotateCcw } from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  type GameSettings,
  type GraphicsQuality,
  type ParticleDensity,
} from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const QUALITY_PRESETS: { id: GraphicsQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

const RENDER_SCALES: { value: 0.75 | 1 | 1.25; label: string }[] = [
  { value: 0.75, label: '0.75×' },
  { value: 1, label: '1.0×' },
  { value: 1.25, label: '1.25×' },
];

const PARTICLE_LEVELS: { id: ParticleDensity; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'normal', label: 'Normal' },
  { id: 'rich', label: 'Rich' },
];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const applyQuality = (quality: GraphicsQuality) => {
    if (quality === 'low') {
      onChange({ ...settings, quality, shadows: false, renderScale: 0.75, particles: 'low' });
    } else if (quality === 'medium') {
      onChange({ ...settings, quality, shadows: true, renderScale: 1, particles: 'normal' });
    } else {
      onChange({ ...settings, quality, shadows: true, renderScale: 1.25, particles: 'rich' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-xl border border-white/14 bg-[#0b101b] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-[#f59e0b]">
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em]">
                Settings
              </span>
            </div>
            <h2 id="settings-title" className="font-display text-2xl font-bold text-white">
              Graphics &amp; Sensory
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cursor-pointer w-9 h-9 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[#cbd5e1] hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Graphics Section */}
        <div className="rounded-lg border border-white/10 bg-[#060911] p-4 flex flex-col gap-4">
          <div className="flex items-center gap-2 font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.16em] text-[#38bdf8]">
            <Monitor className="w-3.5 h-3.5" />
            <span>Graphics</span>
          </div>

          {/* Quality Preset */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[#e2e8f0]">Quality Preset</span>
            <div className="flex items-center gap-1.5">
              {QUALITY_PRESETS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => applyQuality(q.id)}
                  className={`cursor-pointer px-3 py-1 rounded text-xs font-mono-tabular transition-colors ${
                    settings.quality === q.id
                      ? 'bg-[#f59e0b] text-[#050608] font-semibold'
                      : 'bg-white/5 hover:bg-white/10 text-[#cbd5e1] border border-white/10'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shadows */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[#e2e8f0]">Dynamic Shadows</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, shadows: !settings.shadows })}
              className={`cursor-pointer px-3.5 py-1 rounded text-xs font-mono-tabular font-semibold transition-colors ${
                settings.shadows
                  ? 'bg-[#38bdf8] text-[#050608]'
                  : 'bg-white/5 text-[#94a3b8] border border-white/10'
              }`}
            >
              {settings.shadows ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Render Scale */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[#e2e8f0]">Render Scale</span>
            <div className="flex items-center gap-1.5">
              {RENDER_SCALES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => onChange({ ...settings, renderScale: s.value })}
                  className={`cursor-pointer px-2.5 py-1 rounded text-xs font-mono-tabular transition-colors ${
                    settings.renderScale === s.value
                      ? 'bg-[#f59e0b] text-[#050608] font-semibold'
                      : 'bg-white/5 hover:bg-white/10 text-[#cbd5e1] border border-white/10'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Particle Density */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[#e2e8f0]">Particles</span>
            <div className="flex items-center gap-1.5">
              {PARTICLE_LEVELS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ ...settings, particles: p.id })}
                  className={`cursor-pointer px-2.5 py-1 rounded text-xs font-mono-tabular transition-colors ${
                    settings.particles === p.id
                      ? 'bg-[#f59e0b] text-[#050608] font-semibold'
                      : 'bg-white/5 hover:bg-white/10 text-[#cbd5e1] border border-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera FOV */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#e2e8f0]">Field of View</span>
              <span className="font-mono-tabular text-xs text-[#fde68a]">{settings.fov}°</span>
            </div>
            <input
              type="range"
              min={48}
              max={78}
              step={1}
              value={settings.fov}
              onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
              className="w-full accent-[#f59e0b] cursor-pointer"
            />
          </div>
        </div>

        {/* Sensory Section */}
        <div className="rounded-lg border border-white/10 bg-[#060911] p-4 flex flex-col gap-4">
          <div className="flex items-center gap-2 font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.16em] text-[#34d399]">
            <Volume2 className="w-3.5 h-3.5" />
            <span>Sensory</span>
          </div>

          {/* Master Volume */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#e2e8f0]">Master Volume</span>
              <span className="font-mono-tabular text-xs text-[#7dd3fc]">{settings.volume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.volume}
              onChange={(e) => onChange({ ...settings, volume: Number(e.target.value) })}
              className="w-full accent-[#38bdf8] cursor-pointer"
            />
          </div>

          {/* Steering Sensitivity */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#e2e8f0]">Steering Sensitivity</span>
              <span className="font-mono-tabular text-xs text-[#fde68a]">
                {settings.steeringSens.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={settings.steeringSens}
              onChange={(e) => onChange({ ...settings, steeringSens: Number(e.target.value) })}
              className="w-full accent-[#f59e0b] cursor-pointer"
            />
          </div>

          {/* Screen Shake */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#e2e8f0]">Screen Shake &amp; Tremor</span>
              <span className="font-mono-tabular text-xs text-[#34d399]">
                {settings.screenShake}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.screenShake}
              onChange={(e) => onChange({ ...settings, screenShake: Number(e.target.value) })}
              className="w-full accent-[#34d399] cursor-pointer"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
            className="cursor-pointer px-4 py-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[#cbd5e1] text-xs font-mono-tabular flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer flex-1 py-2.5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050608] font-display font-bold text-sm uppercase tracking-[0.08em]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
