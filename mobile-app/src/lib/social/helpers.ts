import type { AwardCandidate } from './api';

/** "12 min left", "3 h 5 min left", "2 days left". */
export function timeLeft(iso: string | null | undefined, now: number): string {
  if (!iso) return '';
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return 'closing';
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h ${minutes % 60} min left` : `${Math.floor(hours / 24)} days left`;
}

/** A player's stat line from match events: "1 goal · 1 assist · 1 yellow". */
export function statLine(p: AwardCandidate): string {
  return [
    p.goals ? `${p.goals} ${p.goals === 1 ? 'goal' : 'goals'}` : null,
    p.assists ? `${p.assists} ${p.assists === 1 ? 'assist' : 'assists'}` : null,
    p.yellowCards ? `${p.yellowCards} yellow` : null,
    p.redCards ? `${p.redCards} red` : null,
    !p.starter ? 'came on' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** touchlinesa://social/... deep links (the app's scheme), used for sharing. */
export const appLink = (path: string) => `touchlinesa://social/${path}`;
