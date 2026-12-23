export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ParticleDensity = 'low' | 'normal' | 'rich';

export interface GameSettings {
  // Graphics
  quality: GraphicsQuality;
  shadows: boolean;
  renderScale: 0.75 | 1 | 1.25;
  fov: number;
  particles: ParticleDensity;
  // Sensory
  volume: number; // 0..100
  steeringSens: number; // 0.6..1.6
  screenShake: number; // 0..100
}

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'high',
  shadows: true,
  renderScale: 1,
  fov: 56,
  particles: 'normal',
  volume: 80,
  steeringSens: 1.0,
  screenShake: 100,
};

const STORAGE_KEY = 'perihelion_settings_v1';

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<GameSettings>;
    return {
      quality: p.quality === 'low' || p.quality === 'medium' || p.quality === 'high' ? p.quality : DEFAULT_SETTINGS.quality,
      shadows: typeof p.shadows === 'boolean' ? p.shadows : DEFAULT_SETTINGS.shadows,
      renderScale: p.renderScale === 0.75 || p.renderScale === 1 || p.renderScale === 1.25 ? p.renderScale : DEFAULT_SETTINGS.renderScale,
      fov: typeof p.fov === 'number' && Number.isFinite(p.fov) ? Math.min(78, Math.max(48, Math.round(p.fov))) : DEFAULT_SETTINGS.fov,
      particles: p.particles === 'low' || p.particles === 'normal' || p.particles === 'rich' ? p.particles : DEFAULT_SETTINGS.particles,
      volume: typeof p.volume === 'number' && Number.isFinite(p.volume) ? Math.min(100, Math.max(0, Math.round(p.volume))) : DEFAULT_SETTINGS.volume,
      steeringSens: typeof p.steeringSens === 'number' && Number.isFinite(p.steeringSens) ? Math.min(1.6, Math.max(0.6, Math.round(p.steeringSens * 10) / 10)) : DEFAULT_SETTINGS.steeringSens,
      screenShake: typeof p.screenShake === 'number' && Number.isFinite(p.screenShake) ? Math.min(100, Math.max(0, Math.round(p.screenShake))) : DEFAULT_SETTINGS.screenShake,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}
