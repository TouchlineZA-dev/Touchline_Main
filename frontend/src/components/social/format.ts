import { isLive } from '@/services/touchlineApi';
import type { ApiFixture } from '@/services/touchlineApi';

/** Times for Fan Zone: relative ("5 min ago") and in the fan's own time zone. */
export const relativeTime = (iso: string | null | undefined) => {
    if (!iso) return '';
    const then = Date.parse(iso);
    if (Number.isNaN(then)) return '';
    const minutes = Math.round((Date.now() - then) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days <= 7) return `${days} d ago`;
    return new Date(then).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

/** mutedUntil in the fan's own time zone. */
export const localTime = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });

/** Fixtures worth a room or a Call: live now, or kicking off / finished within three days. */
export const roomFixtures = (fixtures: ApiFixture[]) => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    return fixtures
        .filter((f) => f.kickoff && (isLive(f) || Math.abs(Date.parse(f.kickoff) - now) < 3 * day))
        .sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || Date.parse(a.kickoff ?? '') - Date.parse(b.kickoff ?? ''));
};
