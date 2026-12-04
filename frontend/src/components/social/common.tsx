import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { SealCheck, WarningCircle } from '@/components/football/icons';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { getSocialToken, INLINE_STATE_CODES, SignInRequiredError, SocialApiError, verifyUrl } from '@/services/socialApi';
import type { Tier } from '@/services/socialApi';
import { FeedbackContext } from './feedback';
import { localTime, relativeTime } from './format';

/** Same card as the dashboard's ShellCard, so Fan Zone sits in the app's existing look. */
export const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
    <div className={cn('rounded-3xl border border-border/70 bg-white/95 shadow-sm backdrop-blur', className)}>{children}</div>
);

export const Pill = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) => (
    <button
        type="button"
        onClick={onClick}
        className={cn(
            'whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
            active ? 'border-primary bg-primary text-primary-foreground' : 'border-border/70 bg-background text-muted-foreground hover:text-foreground'
        )}
    >
        {children}
    </button>
);

export const Loading = ({ label }: { label: string }) => (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        {label}
    </div>
);

export const ErrorCard = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
    <Card className="border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        <p>{message}</p>
        {onRetry && (
            <Button variant="ghost" size="sm" className="mt-2 px-0 text-destructive" onClick={onRetry}>
                Try again
            </Button>
        )}
    </Card>
);

export const Empty = ({ children }: { children: ReactNode }) => (
    <Card className="p-5 text-center text-sm text-muted-foreground">{children}</Card>
);

/** A small tick when the background verifier has checked the signed record. */
export const VerifiedTick = ({ verified, record }: { verified: boolean | null | undefined; record?: { type: string; id: number } }) =>
    verified ? (
        <span className="inline-flex items-center gap-1 text-primary" title="Verified: signed and checked" aria-label="Verified">
            <SealCheck size={14} weight="fill" />
            {record && (
                <a
                    href={verifyUrl(record.type, record.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] font-semibold underline-offset-2 hover:underline"
                    onClick={(e) => e.stopPropagation()}
                >
                    Verify
                </a>
            )}
        </span>
    ) : null;

const TIER_STYLES: Record<string, string> = {
    rookie: 'bg-muted text-muted-foreground',
    starter: 'bg-emerald-500/10 text-emerald-700',
    captain: 'bg-amber-400/15 text-amber-700',
    oracle: 'bg-primary text-primary-foreground'
};

export const TierBadge = ({ tier }: { tier: Tier }) => (
    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', TIER_STYLES[tier] ?? TIER_STYLES.rookie)}>
        {tier}
    </span>
);

/** keep_it_clean, keep_it_clean_cooldown and link_not_allowed: shown under the text box, exactly as the API sent them. */
export const InlineRefusal = ({ error }: { error: SocialApiError | null }) =>
    error ? (
        <div className="mt-2 flex gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900">
            <WarningCircle size={16} className="mt-0.5 shrink-0" />
            <div>
                {error.title && error.title !== 'Conflict' && error.title !== 'Bad request' && <p className="font-semibold">{error.title}</p>}
                {(error.fanMessage || (!error.title || error.title === 'Conflict' || error.title === 'Bad request' ? error.detail : null)) && (
                    <p>{error.fanMessage || error.detail}</p>
                )}
                {error.mutedUntil && <p className="mt-1 font-medium">You can post again at {localTime(error.mutedUntil)}.</p>}
            </div>
        </div>
    ) : null;

// ---------------------------------------------------------------------------------------------------------------
// Writes: sign-in, refusals, rate limits
// ---------------------------------------------------------------------------------------------------------------

export const SocialFeedbackProvider = ({ children }: { children: ReactNode }) => {
    const { isAuthenticated, openAuthModal } = useAuth();
    const [modal, setModal] = useState<SocialApiError | null>(null);

    const askToSignIn = useCallback(() => {
        if (!isAuthenticated) {
            openAuthModal();
            return;
        }
        // Signed in to this web app, but its sign-in doesn't carry a Touchline (Supabase) token yet.
        toast.info('Posting in Fan Zone needs a Touchline account sign-in, which is coming to the web app soon.');
    }, [isAuthenticated, openAuthModal]);

    const ensureCanWrite = useCallback(async () => {
        if (await getSocialToken()) return true;
        askToSignIn();
        return false;
    }, [askToSignIn]);

    const run = useCallback(
        async <T,>(action: () => Promise<T>, opts?: { onInline?: (error: SocialApiError) => void }): Promise<T | null> => {
            try {
                return await action();
            } catch (err) {
                if (err instanceof SignInRequiredError) {
                    askToSignIn();
                } else if (err instanceof SocialApiError) {
                    if (err.isModal) setModal(err);
                    else if ((err.isInline || (err.code !== null && INLINE_STATE_CODES.has(err.code))) && opts?.onInline) opts.onInline(err);
                    else if (err.isInline) setModal(err);
                    else if (err.isRateLimited) toast.info('You’re going a bit fast. Give it a moment and try again.');
                    else if (err.needsSignIn) askToSignIn();
                    else toast.error(err.detail || err.title || err.message);
                } else {
                    toast.error((err as Error).message);
                }
                return null;
            }
        },
        [askToSignIn]
    );

    return (
        <FeedbackContext.Provider value={{ run, ensureCanWrite }}>
            {children}
            <Dialog open={modal !== null} onOpenChange={(open) => !open && setModal(null)}>
                <DialogContent className="w-[min(92vw,26rem)]">
                    <DialogHeader>
                        <DialogTitle className="text-left">{modal?.title}</DialogTitle>
                        <DialogDescription className="text-left text-sm leading-6 text-foreground/80">{modal?.fanMessage}</DialogDescription>
                    </DialogHeader>
                    {modal?.mutedUntil && (
                        <p className="rounded-2xl bg-muted px-3 py-2 text-sm">
                            You can post again at <span className="font-semibold">{localTime(modal.mutedUntil)}</span>.
                        </p>
                    )}
                    <Button onClick={() => setModal(null)}>OK</Button>
                </DialogContent>
            </Dialog>
        </FeedbackContext.Provider>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------------------------------------------

/** A relative time ("5 min ago") with the full date and time on hover and for screen readers. */
export const TimeAgo = ({ iso, className }: { iso: string | null | undefined; className?: string }) => {
    if (!iso) return null;
    const full = new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    return (
        <time dateTime={iso} title={full} aria-label={full} className={className}>
            {relativeTime(iso)}
        </time>
    );
};

/** Characters used / allowed, under a text box. Turns amber near the limit. */
export const CharCount = ({ value, max, min }: { value: string; max: number; min?: number }) => {
    const n = value.trim().length;
    const short = min !== undefined && n > 0 && n < min;
    return (
        <span className={cn('text-[11px] tabular-nums', n > max * 0.9 || short ? 'text-amber-700' : 'text-muted-foreground')} aria-live="polite">
            {short ? `${min - n} more needed · ` : ''}
            {n}/{max}
        </span>
    );
};

/** Grey placeholder blocks while something loads. */
export const Skeleton = ({ rows = 3, className }: { rows?: number; className?: string }) => (
    <div className={cn('space-y-2', className)} aria-hidden="true">
        {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted/70" />
        ))}
    </div>
);

/** "Are you sure?" with a clear explanation, for removing, closing, leaving and blocking. */
export const ConfirmDialog = ({
    open,
    title,
    body,
    confirmLabel,
    destructive = false,
    onConfirm,
    onCancel
}: {
    open: boolean;
    title: string;
    body: ReactNode;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}) => (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
        <DialogContent className="w-[min(92vw,26rem)]">
            <DialogHeader>
                <DialogTitle className="text-left">{title}</DialogTitle>
                <DialogDescription className="text-left text-sm leading-6 text-foreground/80">{body}</DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={onCancel}>
                    Cancel
                </Button>
                <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>
                    {confirmLabel}
                </Button>
            </div>
        </DialogContent>
    </Dialog>
);

/** Content from a fan you've blocked: collapsed, with a Show option. */
export const BlockedCollapse = ({ children, className }: { children: ReactNode; className?: string }) => {
    const [shown, setShown] = useState(false);
    if (shown) return <>{children}</>;
    return (
        <div className={cn('flex items-center justify-between rounded-2xl border border-dashed border-border/70 px-3 py-2 text-xs text-muted-foreground', className)}>
            <span>Hidden: you blocked this fan</span>
            <button type="button" className="min-h-[44px] px-2 font-semibold text-primary" onClick={() => setShown(true)}>
                Show
            </button>
        </div>
    );
};

/** On the web, writing needs the app until web sign-in carries a Touchline token. */
export const WebPostingNote = () => (
    <p className="rounded-2xl bg-muted/60 px-3 py-2 text-center text-xs text-muted-foreground">Posting on web is coming soon, use the app.</p>
);

/** A refresh button for screens without pull-to-refresh. */
export const RefreshButton = ({ onClick, busy }: { onClick: () => void; busy?: boolean }) => (
    <Button variant="ghost" size="sm" className="min-h-[44px] rounded-full text-xs" onClick={onClick} disabled={busy} aria-label="Refresh">
        {busy ? 'Refreshing…' : 'Refresh'}
    </Button>
);
