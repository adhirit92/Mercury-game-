import { SavedRecords } from './types';

const STORAGE_KEY = 'perihelion_mercury_records_v1';

export function loadRecords(): SavedRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestDay: 0, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedRecords>;
    return {
      bestDay: typeof parsed.bestDay === 'number' && Number.isFinite(parsed.bestDay) ? parsed.bestDay : 0,
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
    };
  } catch {
    return { bestDay: 0, bestScore: 0 };
  }
}

export function saveRecords(bestDay: number, bestScore: number): SavedRecords {
  const prev = loadRecords();
  const next: SavedRecords = {
    bestDay: Math.max(prev.bestDay, Math.floor(bestDay)),
    bestScore: Math.max(prev.bestScore, Math.floor(bestScore)),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
