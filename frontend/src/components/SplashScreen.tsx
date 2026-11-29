import React, { useEffect, useRef, useState } from 'react';

export interface SplashScreenProps {
  /** Optional external progress (0–100). If omitted, runs a smooth ~3–4s dynamic sequence. */
  progress?: number;
  /** Minimum display duration in ms before exiting (default: 3000). */
  minDurationMs?: number;
  /** Footer slogan text (placeholder until final slogan is chosen). */
  slogan?: string;
  /** Fired once the fade-out transition finishes. */
  onComplete?: () => void;
}

const STATUS_MESSAGES = [
  'Warming up…',
  'Checking the PSL table…',
  'Picking your squad…',
  'Fetching live games…',
] as const;

export const SplashScreen: React.FC<SplashScreenProps> = ({
  progress,
  minDurationMs = 3000,
  slogan = 'Slogan placeholder',
  onComplete,
}) => {
  const isControlled = typeof progress === 'number';
  const [internalProgress, setInternalProgress] = useState(0);
  const [statusIndex, setStatusIndex] = useState(0);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const startTimeRef = useRef<number>(Date.now());
  const completedRef = useRef(false);

  const currentProgress = isControlled
    ? Math.min(100, Math.max(0, progress))
    : internalProgress;

  useEffect(() => {
    if (isControlled) {
      const nextIdx = Math.min(
        STATUS_MESSAGES.length - 1,
        Math.floor((currentProgress / 100) * STATUS_MESSAGES.length)
      );
      setStatusIndex(nextIdx);
      return;
    }

    const interval = window.setInterval(() => {
      setStatusIndex((prev) => (prev + 1) % STATUS_MESSAGES.length);
    }, Math.max(650, Math.floor(minDurationMs / STATUS_MESSAGES.length)));

    return () => window.clearInterval(interval);
  }, [isControlled, currentProgress, minDurationMs]);

  useEffect(() => {
    if (isControlled) return;

    const tickMs = 50;
    const totalSteps = Math.max(1, Math.floor(minDurationMs / tickMs));
    const baseIncrement = 100 / totalSteps;

    const timer = window.setInterval(() => {
      setInternalProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(timer);
          return 100;
        }
        const paceMultiplier = prev < 25 ? 0.85 : prev < 75 ? 1.15 : 0.95;
        const next = prev + baseIncrement * paceMultiplier;
        return next >= 100 ? 100 : Number(next.toFixed(1));
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isControlled, minDurationMs]);

  // Keep the latest onComplete without restarting the exit timer when the parent re-renders.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Clear the fade-out timer if the splash unmounts early.
  const finishTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(finishTimerRef.current), []);

  useEffect(() => {
    if (currentProgress < 100 || completedRef.current) return;

    const elapsed = Date.now() - startTimeRef.current;
    const remainingMinTime = Math.max(0, minDurationMs - elapsed);

    const exitTimer = window.setTimeout(() => {
      completedRef.current = true;
      setIsFadingOut(true);

      finishTimerRef.current = window.setTimeout(() => {
        onCompleteRef.current?.();
      }, 450);
    }, remainingMinTime);

    return () => window.clearTimeout(exitTimer);
  }, [currentProgress, minDurationMs]);

  return (
    <div
      className={[
        'fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-x-hidden',
        'min-h-[100dvh] w-full bg-[#3E8E2F] text-white select-none',
        'transition-opacity duration-500 ease-out motion-reduce:transition-opacity motion-reduce:duration-300',
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100',
      ].join(' ')}
      aria-busy={currentProgress < 100}
    >
      <style>{`
        .tl-stripes {
          background-image: repeating-linear-gradient(
            90deg,
            rgba(255, 255, 255, 0.05) 0px,
            rgba(255, 255, 255, 0.05) 48px,
            rgba(20, 56, 16, 0.08) 48px,
            rgba(20, 56, 16, 0.08) 96px
          );
        }

        .tl-grass-grain {
          background-image:
            radial-gradient(rgba(255, 255, 255, 0.07) 1px, transparent 0),
            radial-gradient(rgba(18, 48, 14, 0.09) 1px, transparent 0);
          background-size: 18px 18px;
          background-position: 0 0, 9px 9px;
        }

        @keyframes tlBallBounceSpin {
          0% {
            opacity: 0;
            transform: translate3d(-28px, 18px, 0) scale(0.75) rotate(-140deg);
          }
          55% {
            opacity: 1;
            transform: translate3d(4px, -10px, 0) scale(1.04) rotate(12deg);
          }
          78% {
            transform: translate3d(0px, 3px, 0) scale(0.98) rotate(-4deg);
          }
          100% {
            opacity: 1;
            transform: translate3d(0px, 0px, 0) scale(1) rotate(0deg);
          }
        }

        @keyframes tlSwooshDraw {
          0% {
            stroke-dashoffset: 220;
            opacity: 0.2;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }

        @keyframes tlWordmarkSlideUp {
          0% {
            opacity: 0;
            transform: translate3d(0, 18px, 0);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }

        @keyframes tlTaglineFade {
          0% {
            opacity: 0;
            transform: translate3d(0, 8px, 0);
          }
          100% {
            opacity: 0.92;
            transform: translate3d(0, 0, 0);
          }
        }

        .tl-anim-ball {
          transform-box: fill-box;
          transform-origin: center;
          animation: tlBallBounceSpin 0.85s cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .tl-anim-swoosh-1 {
          stroke-dasharray: 220;
          stroke-dashoffset: 220;
          animation: tlSwooshDraw 0.75s cubic-bezier(0.16, 1, 0.3, 1) 0.12s forwards;
        }

        .tl-anim-swoosh-2 {
          stroke-dasharray: 220;
          stroke-dashoffset: 220;
          animation: tlSwooshDraw 0.75s cubic-bezier(0.16, 1, 0.3, 1) 0.22s forwards;
        }

        .tl-anim-swoosh-3 {
          stroke-dasharray: 220;
          stroke-dashoffset: 220;
          animation: tlSwooshDraw 0.75s cubic-bezier(0.16, 1, 0.3, 1) 0.32s forwards;
        }

        .tl-anim-wordmark {
          animation: tlWordmarkSlideUp 0.65s cubic-bezier(0.22, 1, 0.36, 1) 0.45s both;
        }

        .tl-anim-tagline {
          animation: tlTaglineFade 0.65s ease-out 0.85s both;
        }

        @media (prefers-reduced-motion: reduce) {
          .tl-anim-ball,
          .tl-anim-swoosh-1,
          .tl-anim-swoosh-2,
          .tl-anim-swoosh-3,
          .tl-anim-wordmark,
          .tl-anim-tagline {
            animation: none !important;
            stroke-dashoffset: 0 !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0 tl-stripes" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 tl-grass-grain" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(165,214,167,0.14)_0%,rgba(22,58,16,0.45)_100%)]"
        aria-hidden="true"
      />

      <div className="h-4 sm:h-6" style={{ paddingTop: 'env(safe-area-inset-top)' }} />

      <div className="relative z-10 flex w-full max-w-md md:max-w-2xl flex-col items-center justify-center px-6 text-center">
        <div className="w-44 sm:w-52 md:w-64 max-w-[420px] drop-shadow-[0_10px_18px_rgba(16,44,12,0.35)]">
          <svg
            viewBox="0 0 240 160"
            className="h-auto w-full overflow-visible"
            role="img"
            aria-label="Touchline SA soccer ball logo"
          >
            <path
              d="M 18 134 C 66 116, 118 92, 164 62"
              fill="none"
              stroke="#A5D6A7"
              strokeWidth="5"
              strokeLinecap="round"
              className="tl-anim-swoosh-1"
            />
            <path
              d="M 34 145 C 82 126, 132 102, 178 74"
              fill="none"
              stroke="#4CAF50"
              strokeWidth="4"
              strokeLinecap="round"
              className="tl-anim-swoosh-2"
            />
            <path
              d="M 56 112 C 90 98, 122 82, 152 62"
              fill="none"
              stroke="#E8F5E9"
              strokeOpacity="0.65"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="tl-anim-swoosh-3"
            />

            <ellipse
              cx="162"
              cy="102"
              rx="28"
              ry="6"
              fill="rgba(16, 44, 12, 0.35)"
            />

            <g className="tl-anim-ball">
              <circle
                cx="166"
                cy="56"
                r="36"
                fill="#FFFFFF"
                stroke="#275E1E"
                strokeWidth="2.5"
              />
              <polygon
                points="166,40 180,50 175,66 157,66 152,50"
                fill="#3E8E2F"
              />
              <polygon points="166,20 176,27 156,27" fill="#3E8E2F" />
              <polygon points="198,40 200,54 190,47" fill="#3E8E2F" />
              <polygon points="191,79 180,86 184,72" fill="#3E8E2F" />
              <polygon points="141,79 152,86 148,72" fill="#3E8E2F" />
              <polygon points="134,40 132,54 142,47" fill="#3E8E2F" />

              <g stroke="#275E1E" strokeWidth="1.8" strokeLinecap="round">
                <line x1="166" y1="40" x2="166" y2="27" />
                <line x1="180" y1="50" x2="190" y2="47" />
                <line x1="175" y1="66" x2="184" y2="72" />
                <line x1="157" y1="66" x2="148" y2="72" />
                <line x1="152" y1="50" x2="142" y2="47" />
              </g>
            </g>
          </svg>
        </div>

        <div className="mt-2 sm:mt-3">
          {/* Condensed fallbacks + nowrap keep the wordmark on one line if Google Fonts can't load (e.g. offline). */}
          <h1 className="tl-anim-wordmark font-['Bebas_Neue','Oswald','Arial_Narrow','Roboto_Condensed',sans-serif-condensed,sans-serif] whitespace-nowrap text-[clamp(2.25rem,11vw,4.5rem)] tracking-wider uppercase leading-none text-white drop-shadow-[0_3px_10px_rgba(16,44,12,0.35)]">
            TOUCHLINE SA
          </h1>
          <p className="tl-anim-tagline mt-2 font-['Poppins',sans-serif] text-sm sm:text-base font-medium text-[#E8F5E9]">
            Bringing Soccer Back to South Africa
          </p>
        </div>

        <div className="mt-8 sm:mt-10 w-full max-w-xs sm:max-w-sm">
          <div
            className="relative h-1.5 w-full rounded-full bg-white/25 shadow-inner"
            role="progressbar"
            aria-valuenow={Math.round(currentProgress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Loading progress"
          >
            <div
              className="h-full rounded-full bg-[#A5D6A7] shadow-[0_0_10px_rgba(255,255,255,0.5)] transition-[width] duration-100 ease-linear motion-reduce:transition-none"
              style={{ width: `${currentProgress}%` }}
            />

            <div
              className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-100 ease-linear motion-reduce:transition-none"
              style={{ left: `${currentProgress}%` }}
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 drop-shadow-[0_2px_4px_rgba(16,44,12,0.45)] motion-reduce:transform-none"
                style={{ transform: `rotate(${currentProgress * 7.2}deg)` }}
              >
                <circle
                  cx="12"
                  cy="12"
                  r="10.5"
                  fill="#FFFFFF"
                  stroke="#275E1E"
                  strokeWidth="1.6"
                />
                <polygon
                  points="12,6.5 16.8,10 15,15.6 9,15.6 7.2,10"
                  fill="#4CAF50"
                />
              </svg>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-full bg-[#245A1B]/65 px-4 py-1.5 text-xs sm:text-sm font-medium text-white shadow-sm ring-1 ring-[#A5D6A7]/40"
            >
              <span className="h-2 w-2 rounded-full bg-[#A5D6A7]" aria-hidden="true" />
              {STATUS_MESSAGES[statusIndex]}
            </span>
          </div>
        </div>
      </div>

      <footer
        className="relative z-10 w-full px-4 pb-5 pt-2 text-center text-xs text-white/65"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        {slogan}
      </footer>
    </div>
  );
};

export default SplashScreen;
