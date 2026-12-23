import { Settings, Award } from 'lucide-react';

interface TitleOverlayProps {
  bestDay: number;
  bestScore: number;
  onStart: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export function TitleOverlay({ bestDay, bestScore, onStart, onOpenSettings, onOpenCredits }: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 md:p-14">
      <div className="flex items-start justify-between gap-4">
      {/* Upper-left negative space lockup: clear of the colossal Sun on the right and rover below */}
      <div className="max-w-lg pointer-events-auto flex flex-col items-start gap-6 mt-2 md:mt-6">
        <div className="flex flex-col items-start gap-3">
          {/* Custom inline SVG Title Emblem */}
          <svg
            viewBox="0 0 460 86"
            className="w-[310px] sm:w-[410px] h-auto"
            role="img"
            aria-label="Perihelion"
          >
            <g transform="translate(4, 10)">
              <circle cx="30" cy="30" r="24" fill="#13151b" stroke="#fff4d2" strokeWidth="1.6" />
              <path
                d="M30 6 A24 24 0 0 1 30 54 A15 24 0 0 1 30 6 Z"
                fill="#f59e0b"
              />
              <ellipse
                cx="30"
                cy="30"
                rx="32"
                ry="12"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.1"
                strokeOpacity="0.72"
                transform="rotate(-14 30 30)"
              />
              <circle cx="59" cy="24" r="2.6" fill="#fff4d2" />
            </g>
            <text
              x="76"
              y="49"
              fill="#f7f4ed"
              fontFamily="Chakra Petch, sans-serif"
              fontSize="44"
              fontWeight="700"
              letterSpacing="5"
            >
              PERIHELION
            </text>
            <line x1="78" y1="62" x2="438" y2="62" stroke="rgba(255,244,210,0.28)" strokeWidth="1" />
            <text
              x="78"
              y="77"
              fill="rgba(243,241,236,0.78)"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="11.5"
              letterSpacing="1.9"
            >
              MERCURY · 6 RELAYS TO BOREALIS
            </text>
          </svg>
        </div>

        <div className="flex items-center gap-5">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="hud-btn cursor-pointer px-8 py-3.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050608] font-display font-bold text-base tracking-[0.14em] uppercase whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff4d2]"
          >
            Start Mission
          </button>

          {bestDay > 0 && (
            <div className="flex flex-col text-left">
              <span className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[#f3f1ec]/55">
                Best Run
              </span>
              <span className="font-mono-tabular text-sm font-medium text-[#fff4d2]">
                Day {bestDay} · {bestScore.toLocaleString()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Upper-right subtle Settings & Credits controls */}
      <div className="pointer-events-auto flex items-center gap-2 mt-2 md:mt-6 shrink-0">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="hud-btn hud-surface cursor-pointer px-3.5 py-2 rounded-sm flex items-center gap-2 font-mono-tabular text-xs text-[#f3f1ec]/85 hover:text-[#fff4d2]"
        >
          <Settings className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span className="hidden sm:inline">Settings</span>
        </button>
        <button
          type="button"
          onClick={onOpenCredits}
          aria-label="Open credits"
          className="hud-btn hud-surface cursor-pointer px-3.5 py-2 rounded-sm flex items-center gap-2 font-mono-tabular text-xs text-[#f3f1ec]/85 hover:text-[#fff4d2]"
        >
          <Award className="w-3.5 h-3.5 text-[#f59e0b]" />
          <span className="hidden sm:inline">Credits</span>
        </button>
      </div>
      </div>

      {/* Single flat borderless control line along bottom safe margin */}
      <div className="w-full flex flex-wrap items-center justify-between gap-3 text-xs font-mono-tabular text-[#f3f1ec]/68 hud-stroke">
        <span>W/S Drive · A/D Steer · Space Jump · Shift Mag-Shield · Q Cryo · L Log</span>
        <span className="hidden sm:inline text-[#38bdf8]/85">
          6 Relays · Dodge thermal vents & boulders across 370m basin
        </span>
      </div>
    </div>
  );
}
