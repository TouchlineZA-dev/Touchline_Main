import { toast } from 'sonner';

/**
 * Fan Zone deep links on the web: #/fanzone/thread/12, #/fanzone/post/12/345, #/fanzone/match/678 and
 * #/fanzone/room?code=ABCD2345 (a private room invite). The mobile app uses touchline://social/... for the same places.
 */
export type FanZoneLink =
    | { kind: 'thread'; id: number }
    | { kind: 'post'; threadId: number; id: number }
    | { kind: 'match'; id: number }
    | { kind: 'room'; code: string }
    | { kind: 'home' };

export const linkHash = (link: FanZoneLink) => {
    switch (link.kind) {
        case 'thread':
            return `#/fanzone/thread/${link.id}`;
        case 'post':
            return `#/fanzone/post/${link.threadId}/${link.id}`;
        case 'match':
            return `#/fanzone/match/${link.id}`;
        case 'room':
            return `#/fanzone/room?code=${encodeURIComponent(link.code)}`;
        default:
            return '#/fanzone';
    }
};

export const linkUrl = (link: FanZoneLink) => `${window.location.origin}${window.location.pathname}${linkHash(link)}`;

/** Reads a Fan Zone deep link from a hash, or null when the hash isn't one. */
export const parseLink = (hash: string): FanZoneLink | null => {
    const m = hash.match(/^#\/fanzone(?:\/(thread|post|match|room)(?:\/(\d+))?(?:\/(\d+))?)?(?:\?code=([A-Za-z0-9-]+))?$/);
    if (!m) return null;
    const [, kind, a, b, code] = m;
    if (kind === 'thread' && a) return { kind: 'thread', id: Number(a) };
    if (kind === 'post' && a && b) return { kind: 'post', threadId: Number(a), id: Number(b) };
    if (kind === 'match' && a) return { kind: 'match', id: Number(a) };
    if (kind === 'room' && code) return { kind: 'room', code };
    return { kind: 'home' };
};

/** Shares a link with the device's share sheet, or copies it. */
export const shareLink = async (link: FanZoneLink, title: string) => {
    const url = linkUrl(link);
    try {
        if (navigator.share) {
            await navigator.share({ title, url });
            return;
        }
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
    } catch {
        // The fan closed the share sheet, or the clipboard isn't available.
    }
};
