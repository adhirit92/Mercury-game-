import { StoryTransmission } from '../game/story';

interface MissionLogModalProps {
  entries: StoryTransmission[];
  onClose: () => void;
}

export function MissionLogModal({ entries, onClose }: MissionLogModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-4"
    >
      <div className="hud-surface w-full max-w-lg max-h-[78vh] rounded-sm p-6 flex flex-col gap-4">
        <div className="flex items-baseline justify-between border-b border-white/12 pb-3">
          <div>
            <h2 id="log-title" className="font-display text-2xl font-bold tracking-[0.06em] text-[#fff4d2]">
              Mission Log
            </h2>
            <p className="font-mono-tabular text-[11px] text-[#f3f1ec]/60">
              {entries.length} transmissions recorded
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-btn cursor-pointer px-3 py-1.5 rounded-sm border border-white/20 text-xs font-mono-tabular text-[#f3f1ec] hover:bg-white/10"
          >
            Close [Esc]
          </button>
        </div>

        <div className="flex flex-col gap-3.5 overflow-y-auto pr-1">
          {entries.length === 0 ? (
            <p className="text-sm text-[#f3f1ec]/60 py-6 text-center">
              No transmissions recorded yet. Begin driving toward Relay 01.
            </p>
          ) : (
            entries.map((entry) => (
              <div key={entry.id} className="border-b border-white/8 pb-3 last:border-b-0">
                <div className="flex items-center justify-between gap-2 font-mono-tabular text-[10.5px] uppercase tracking-[0.12em]">
                  <span className={entry.speaker === 'Helios Orbit' ? 'text-[#38bdf8]' : 'text-[#fbbf24]'}>
                    {entry.chapter} · {entry.speaker}
                  </span>
                  <span className="text-[#f3f1ec]/45">Sol {entry.solarDay}</span>
                </div>
                <p className="text-sm text-[#f3f1ec]/88 leading-relaxed mt-1">
                  {entry.line}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
