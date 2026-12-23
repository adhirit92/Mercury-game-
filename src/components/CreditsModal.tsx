import { Award, PenTool, ShieldCheck, X } from 'lucide-react';

interface CreditsModalProps {
  onClose: () => void;
}

export function CreditsModal({ onClose }: CreditsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] rounded-xl border border-white/12 bg-[#0b101b] p-6 sm:p-7 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Row */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-[#f59e0b]">
              <Award className="w-4 h-4 shrink-0" />
              <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em]">
                Credits
              </span>
            </div>
            <h2
              id="credits-title"
              className="font-display text-3xl sm:text-[34px] font-bold tracking-tight text-white leading-tight"
            >
              Made by Adhirit Gupta
            </h2>
            <p className="text-[15px] text-[#cbd5e1]/80 leading-snug">
              Creator, Designer &amp; Developer of{' '}
              <span className="text-[#38bdf8] font-medium">Perihelion</span>.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close credits"
            className="cursor-pointer w-9 h-9 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[#cbd5e1] hover:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Digital Signature Card */}
        <div className="rounded-xl border border-[#f59e0b]/45 bg-[#050a15] px-5 sm:px-6 pt-4 pb-4 flex flex-col gap-4 shadow-[inset_0_0_28px_rgba(245,158,11,0.06)]">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular font-semibold uppercase tracking-[0.14em]">
            <div className="flex items-center gap-1.5 text-[#38bdf8]">
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>Digital Signature</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#34d399]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Verified Creator</span>
            </div>
          </div>

          {/* Exact handwritten signature extracted from creator's photo */}
          <div className="w-full py-2 flex items-center justify-center">
            <img
              src="/assets/adhirit_signature.png"
              alt="Adhirit Gupta Digital Signature"
              className="w-full max-w-[390px] h-auto select-none pointer-events-none mix-blend-screen"
              draggable={false}
            />
          </div>

          <div className="h-px w-full bg-white/10" />

          <div className="flex items-center justify-between gap-2 font-mono-tabular text-[11.5px] tracking-[0.06em]">
            <span className="text-[#94a3b8] uppercase">Author: ADH-GUPTA</span>
            <span className="text-[#f59e0b]">© Adhirit Gupta</span>
          </div>
        </div>

        {/* Close Action Button */}
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer w-full py-3 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050608] font-display font-bold text-base tracking-[0.04em] transition-colors"
        >
          Close Credits
        </button>
      </div>
    </div>
  );
}
