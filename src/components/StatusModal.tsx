import { EndRunSummary } from '../game/types';

interface PauseModalProps {
  solarDay: number;
  score: number;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onTitle: () => void;
}

export function PauseModal({
  solarDay,
  score,
  onResume,
  onRestart,
  onOpenSettings,
  onOpenCredits,
  onTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="hud-surface w-full max-w-sm rounded-sm p-6 flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 id="pause-title" className="font-display text-2xl font-bold tracking-[0.08em] text-[#fff4d2]">
            Paused
          </h2>
          <p className="font-mono-tabular text-xs text-[#f3f1ec]/65">
            Solar Day {solarDay} · Score {score.toLocaleString()}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="hud-btn cursor-pointer w-full py-2.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050608] font-display font-bold text-sm uppercase tracking-[0.12em]"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="hud-btn cursor-pointer w-full py-2.5 rounded-sm border border-white/20 bg-white/5 hover:bg-white/10 text-[#f3f1ec] font-display font-semibold text-sm uppercase tracking-[0.12em]"
          >
            Restart
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="hud-btn cursor-pointer py-2 rounded-sm border border-white/15 bg-white/5 hover:bg-white/10 text-[#f3f1ec]/85 font-mono-tabular text-xs uppercase tracking-[0.08em]"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onOpenCredits}
              className="hud-btn cursor-pointer py-2 rounded-sm border border-white/15 bg-white/5 hover:bg-white/10 text-[#fde68a] font-mono-tabular text-xs uppercase tracking-[0.08em]"
            >
              Credits
            </button>
          </div>
          <button
            type="button"
            onClick={onTitle}
            className="hud-btn cursor-pointer w-full py-2 rounded-sm text-[#f3f1ec]/70 hover:text-[#fff4d2] font-mono-tabular text-xs uppercase tracking-[0.12em]"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface EndRunModalProps {
  summary: EndRunSummary;
  onRetry: () => void;
  onContinueEndless: () => void;
  onTitle: () => void;
}

const REASON_COPY: Record<EndRunSummary['reason'], { title: string; subtitle: string; tone: string }> = {
  victory: {
    title: 'Extraction Locked',
    subtitle: 'Borealis Beacon online — Helios Orbit has your signal.',
    tone: 'text-[#fde68a]',
  },
  hull: {
    title: 'Rover Disabled',
    subtitle: 'Hull integrity lost to impacts and solar radiation.',
    tone: 'text-[#f87171]',
  },
  overheat: {
    title: 'Thermal Overload',
    subtitle: 'Core exceeded survival rating under solar glare.',
    tone: 'text-[#fb923c]',
  },
  freeze: {
    title: 'Core Frozen',
    subtitle: 'Systems shut down in extreme -180°C shadow.',
    tone: 'text-[#7dd3fc]',
  },
};

export function EndRunModal({
  summary,
  onRetry,
  onContinueEndless,
  onTitle,
}: EndRunModalProps) {
  const copy = REASON_COPY[summary.reason];
  const isVictory = summary.reason === 'victory';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-4"
    >
      <div className="hud-surface w-full max-w-md rounded-sm p-6 sm:p-7 flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h2 id="end-title" className={`font-display text-3xl font-bold tracking-[0.06em] ${copy.tone}`}>
            {copy.title}
          </h2>
          <p className="text-sm text-[#f3f1ec]/76">{copy.subtitle}</p>
        </div>

        <div className="grid grid-cols-3 gap-3 border-y border-white/12 py-4">
          <div className="flex flex-col">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#f3f1ec]/55">
              Solar Day
            </span>
            <span className="font-mono-tabular text-xl font-semibold text-[#fff4d2]">
              {summary.solarDay}
            </span>
            <span className="font-mono-tabular text-[10px] text-[#f3f1ec]/50">
              Best {summary.bestDay}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#f3f1ec]/55">
              Relays
            </span>
            <span className="font-mono-tabular text-xl font-semibold text-[#7dd3fc]">
              {summary.beaconsActivated}/{summary.totalBeacons}
            </span>
            <span className="font-mono-tabular text-[10px] text-[#f3f1ec]/50">
              Ice {summary.iceCollected}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#f3f1ec]/55">
              Score
            </span>
            <span className="font-mono-tabular text-xl font-semibold text-[#f3f1ec]">
              {summary.score.toLocaleString()}
            </span>
            <span className="font-mono-tabular text-[10px] text-[#f3f1ec]/50">
              {summary.isNewBest ? 'New best' : `Best ${summary.bestScore.toLocaleString()}`}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {isVictory && (
            <button
              type="button"
              onClick={onContinueEndless}
              className="hud-btn cursor-pointer w-full py-2.5 rounded-sm bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#050608] font-display font-bold text-sm uppercase tracking-[0.12em]"
            >
              Continue Endless Orbit
            </button>
          )}
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="hud-btn cursor-pointer w-full py-2.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050608] font-display font-bold text-sm uppercase tracking-[0.12em]"
          >
            {isVictory ? 'Play Again' : 'Try Again'}
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="hud-btn cursor-pointer w-full py-2 rounded-sm text-[#f3f1ec]/70 hover:text-[#fff4d2] font-mono-tabular text-xs uppercase tracking-[0.12em]"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
