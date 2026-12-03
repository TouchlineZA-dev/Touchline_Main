import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { SealCheck, WarningCircle } from '@/components/football/icons';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { getSocialToken, SignInRequiredError, SocialApiError } from '@/services/socialApi';
import type { Tier } from '@/services/socialApi';
import { FeedbackContext } from './feedback';
import { localTime } from './format';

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
export const VerifiedTick = ({ verified }: { verified: boolean | null | undefined }) =>
    verified ? (
        <span className="inline-flex items-center text-primary" title="Verified" aria-label="Verified">
            <SealCheck size={14} weight="fill" />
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
                {error.title && <p className="font-semibold">{error.title}</p>}
                {error.fanMessage && <p>{error.fanMessage}</p>}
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
                    else if (err.isInline && opts?.onInline) opts.onInline(err);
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
