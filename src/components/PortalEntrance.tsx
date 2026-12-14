import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Volume2 } from 'lucide-react';
import { DojSeal } from './DojSeal.tsx';
import {
  playAuctionGavelSequence,
  playSingleGavelSlam,
} from '../utils/gavelSound.ts';

interface PortalEntranceProps {
  onProceed: () => void;
}

const TITLE_WORDS = ['DEPARTMENT', 'OF', 'JUSTICE'];
const LADY_JUSTICE_IMAGE =
  '/assets/aistudio/shutterstock_1420924517-scaled-e1634670981407_b1ed3f00.jpg';

export const PortalEntrance: React.FC<PortalEntranceProps> = ({ onProceed }) => {
  const [exiting, setExiting] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [audioPlayed, setAudioPlayed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const kickTimer = window.setTimeout(() => {
      void playAuctionGavelSequence().then((played) => {
        if (active && played) setAudioPlayed(true);
      });
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(kickTimer);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleReplayGavel = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const played = await playAuctionGavelSequence();
    if (played) setAudioPlayed(true);
  };

  const handleProceed = () => {
    if (exiting) return;
    void playSingleGavelSlam();
    setExiting(true);
    timerRef.current = window.setTimeout(() => {
      onProceed();
    }, 680);
  };

  let charCounter = 0;

  return (
    <div
      onClick={handleProceed}
      className={`fixed inset-0 z-50 grid place-content-center justify-items-center text-center overflow-hidden cursor-pointer select-none px-5 bg-gradient-to-br from-white via-[#FCF9F1] to-[#F2E9D6] transition-all duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] ${
        exiting
          ? 'opacity-0 scale-[1.06] blur-[8px] pointer-events-none'
          : 'opacity-100 scale-100 blur-0'
      }`}
    >
      {/* Radial ambient highlights matching main screen & DOJ seal */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'radial-gradient(60% 50% at 50% 42%, rgba(19, 43, 91, 0.08), transparent 65%), radial-gradient(50% 40% at 85% 90%, rgba(197, 155, 39, 0.16), transparent 60%)',
        }}
      />

      {/* Lady Justice symbol archival backdrop blended onto ivory parchment */}
      {!heroImgFailed && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
          <img
            src={LADY_JUSTICE_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-full object-cover object-[42%_22%] opacity-[0.24] mix-blend-multiply"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(252, 249, 241, 0.35) 0%, rgba(252, 249, 241, 0.72) 66%, rgba(242, 233, 214, 0.92) 100%)',
            }}
          />
        </div>
      )}

      {/* Sweeping vertical light highlight */}
      <div
        aria-hidden="true"
        className="doj-ent-scan pointer-events-none absolute left-0 right-0 -top-[140px] h-[140px] z-[1]"
        style={{
          background:
            'linear-gradient(180deg, transparent, rgba(19, 43, 91, 0.06) 68%, rgba(197, 155, 39, 0.28) 97%, rgba(255, 255, 255, 0.85))',
        }}
      />

      {/* Horizontal ceremonial gold baseline */}
      <div
        aria-hidden="true"
        className="doj-ent-lane pointer-events-none absolute left-0 right-0 bottom-[12%] h-[2px] z-[1] opacity-80"
      >
        <span className="absolute left-0 right-0 -top-6 h-px bg-[#132B5B]/15" />
        <span className="absolute left-0 right-0 top-[26px] h-px bg-[#132B5B]/15" />
      </div>

      {/* Center Gavel Hammering Intro & Official DOJ Main Logo Stage */}
      <div className="relative z-[2] w-[160px] h-[160px] grid place-items-center">
        {/* Phase 1: Animated Auction / Courtroom Gavel Hammering Sounding Block */}
        <div
          aria-hidden="true"
          className="doj-ent-gavel-wrap relative z-[3] w-36 h-28 flex items-center justify-center"
        >
          <span className="doj-ent-ring absolute left-1/2 top-[68%] w-24 h-24 -ml-12 -mt-12 rounded-full border-2 border-[#C59B27]/85" />
          <svg
            viewBox="0 0 120 100"
            className="w-36 h-28 overflow-visible"
          >
            {/* Impact Sparks at Block Surface */}
            <g className="doj-ent-impact-burst" stroke="#C59B27" strokeWidth="2.4" strokeLinecap="round">
              <line x1="30" y1="73" x2="21" y2="66" />
              <line x1="66" y1="73" x2="75" y2="66" />
              <line x1="25" y1="78" x2="15" y2="77" />
              <line x1="71" y1="78" x2="81" y2="77" />
              <line x1="48" y1="64" x2="48" y2="56" />
            </g>

            {/* Hardwood Sounding Block */}
            <g className="doj-ent-block-bump">
              <rect
                x="20"
                y="84"
                width="56"
                height="8"
                rx="3"
                fill="#132B5B"
                stroke="#C59B27"
                strokeWidth="1.5"
              />
              <rect
                x="26"
                y="77"
                width="44"
                height="8"
                rx="2.5"
                fill="#7C4A22"
                stroke="#E5B822"
                strokeWidth="1.3"
              />
              <line x1="31" y1="79.5" x2="65" y2="79.5" stroke="#F3C969" strokeWidth="0.9" opacity="0.65" />
            </g>

            {/* Hammering Gavel Arm (pivots around handle grip at 96, 76) */}
            <g className="doj-ent-gavel-arm">
              {/* Handle */}
              <path
                d="M52 67 L98 74 C101 74.5 102 77.5 99 78.5 L52 72 Z"
                fill="#6B3F1D"
                stroke="#3F220D"
                strokeWidth="1"
              />
              {/* Gold grip ferrule */}
              <rect x="90" y="72.5" width="7" height="6" rx="2" fill="#E5B822" stroke="#8B5E24" strokeWidth="0.8" />
              {/* Hardwood Gavel Head */}
              <rect
                x="39"
                y="56"
                width="18"
                height="21"
                rx="3.5"
                fill="#5A3216"
                stroke="#2E1809"
                strokeWidth="1.1"
              />
              {/* Gold Hammer Brass Caps */}
              <rect
                x="37.5"
                y="55"
                width="21"
                height="4.5"
                rx="2"
                fill="#E5B822"
                stroke="#8B5E24"
                strokeWidth="0.9"
              />
              <rect
                x="37.5"
                y="73.5"
                width="21"
                height="4.5"
                rx="2"
                fill="#E5B822"
                stroke="#8B5E24"
                strokeWidth="0.9"
              />
              {/* Center Gold Collar */}
              <rect x="39" y="65" width="18" height="3" fill="#C59B27" />
            </g>
          </svg>
        </div>

        {/* Phase 2: Main DOJ Seal Logo Reveal (no background outline or ring) */}
        <div className="doj-ent-seal absolute inset-0 z-[2] flex items-center justify-center">
          <DojSeal size={140} className="rounded-none" />
        </div>
      </div>

      {/* Staggered Letter-by-Letter Title in DOJ Royal Navy Serif */}
      <h1
        aria-label="DEPARTMENT OF JUSTICE"
        className="relative z-[2] mt-7 font-serif text-[clamp(1.05rem,4.5vw,1.5rem)] font-bold tracking-[0.2em] pl-[0.2em] text-[#132B5B] leading-snug"
      >
        {TITLE_WORDS.map((word, wIdx) => {
          const letters = word.split('').map((char) => {
            const idx = charCounter++;
            return (
              <span
                key={`${wIdx}-${idx}`}
                className="doj-ent-letter"
                style={{ '--char-index': idx } as React.CSSProperties}
              >
                {char}
              </span>
            );
          });
          charCounter++; // space pause between words
          return (
            <React.Fragment key={word}>
              <span className="inline-block whitespace-nowrap">{letters}</span>
              {wIdx < TITLE_WORDS.length - 1 ? ' ' : null}
            </React.Fragment>
          );
        })}
      </h1>

      {/* Subtitle in Main Screen Amber/Gold */}
      <p className="doj-ent-sub relative z-[2] mt-2.5 text-amber-800 font-bold text-xs sm:text-[13px] uppercase">
        PRRP JUSTICE PORTAL
      </p>

      {/* Click-to-Proceed Interactive Cue + Sound Trigger */}
      <div className="doj-ent-prompt relative z-[2] mt-8 flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleProceed();
            }}
            className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#132B5B] hover:bg-[#0E2147] text-white text-xs font-semibold tracking-wide uppercase shadow-[0_10px_28px_rgba(19,43,91,0.24)] transition-colors whitespace-nowrap"
          >
            <span>Click to Enter</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReplayGavel}
            aria-label="Play Auction Gavel Sound"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-lg bg-white/90 hover:bg-white border border-stone-300 text-[#132B5B] text-xs font-medium shadow-sm transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4 text-[#B8963E]" />
            <span>{audioPlayed ? 'Replay Gavel' : 'Play Gavel Sound'}</span>
          </button>
        </div>
        <span className="text-[11px] text-stone-600 font-medium tracking-wide">
          Click anywhere to proceed to Sign In or Register
        </span>
      </div>
    </div>
  );
};
