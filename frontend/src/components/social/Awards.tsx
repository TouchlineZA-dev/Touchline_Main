import { useCallback, useEffect, useState } from 'react';

import { Trophy } from '@/components/football/icons';
import { cn } from '@/lib/utils';
import { recentGameweekIds, socialApi, SocialApiError } from '@/services/socialApi';
import type { HallOfFame, Motw } from '@/services/socialApi';
import { Card, Empty, ErrorCard, Pill, Skeleton, TimeAgo, VerifiedTick } from './common';
import { useSocialFeedback } from './feedback';
import { statLine, timeLeft } from './helpers';
import { PlayerAvatar } from './Match';
import { BackButton } from './Threads';

/** Fan Zone home: the Man of the Weekend vote, shown only while a round's vote is open (or just closed). */
export const MotwCard = ({ onOpenAwards }: { onOpenAwards: () => void }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [motw, setMotw] = useState<Motw | null>(null);

    useEffect(() => {
        let active = true;
        void recentGameweekIds().then(async (ids) => {
            for (const id of ids) {
                try {
                    const m = await socialApi.motw(id);
                    if (active && m.available && (m.open || m.result)) {
                        setMotw(m);
                        return;
                    }
                } catch {
                    // Not live on this API yet, or no such round: no card.
                }
            }
        });
        return () => {
            active = false;
        };
    }, []);

    if (!motw) return null;
    const vote = async (playerId: number) => {
        if (!motw.open || !(await ensureCanWrite())) return;
        const before = motw;
        setMotw({ ...motw, myVote: playerId });
        const updated = await run(() => socialApi.voteMotw(motw.gameweekId, playerId));
        setMotw(updated ?? before);
    };
    const winners = new Set(motw.result?.winners.map((w) => w.playerId) ?? []);

    return (
        <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                    <Trophy size={16} weight="fill" className="text-amber-600" />
                    Touchline Man of the Weekend{motw.gameweekName ? ` · ${motw.gameweekName}` : ''}
                </h3>
                <button type="button" className="min-h-[44px] text-xs font-semibold text-primary" onClick={onOpenAwards}>
                    Hall of Fame ›
                </button>
            </div>
            <p className="mb-2 text-xs text-muted-foreground">
                {motw.result ? 'Voting has closed.' : `This round’s Man of the Match winners · ${timeLeft(motw.closesAt, Date.now())}`}
            </p>
            <div className="space-y-1">
                {motw.candidates.map((c) => (
                    <button
                        key={c.playerId}
                        type="button"
                        disabled={!motw.open}
                        aria-pressed={motw.myVote === c.playerId}
                        onClick={() => void vote(c.playerId)}
                        className={cn(
                            'relative flex min-h-[52px] w-full items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2 text-left',
                            motw.myVote === c.playerId ? 'border-primary ring-1 ring-primary/30' : 'border-border/60',
                            winners.has(c.playerId) && 'border-amber-500'
                        )}
                    >
                        {motw.showResults && c.pct !== null && <span className="absolute inset-y-0 left-0 bg-primary/10" style={{ width: `${c.pct}%` }} aria-hidden="true" />}
                        <PlayerAvatar player={c} size={36} />
                        <span className="relative min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{c.name}</span>
                            <span className="block text-[11px] text-muted-foreground">{[c.teamName, statLine(c)].filter(Boolean).join(' · ')}</span>
                        </span>
                        {motw.showResults && c.pct !== null && <span className="relative text-sm font-bold tabular-nums">{c.pct}%</span>}
                    </button>
                ))}
            </div>
            {motw.result && <VerifiedTick verified record={{ type: 'motw_result', id: motw.result.resultId }} />}
        </Card>
    );
};

/** Every Touchline Man of the Match and Man of the Weekend winner, with a season filter. */
export const HallOfFamePage = ({ onBack, seasons }: { onBack: () => void; seasons: Array<{ id: number; name: string }> }) => {
    const [season, setSeason] = useState<number | undefined>(seasons[0]?.id);
    const [fame, setFame] = useState<HallOfFame | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [view, setView] = useState<'winners' | 'players'>('winners');

    const load = useCallback(() => {
        setError(null);
        setFame(null);
        socialApi
            .awards(season)
            .then(setFame)
            .catch((err: Error) => setError(err instanceof SocialApiError && err.code === 'schema_not_ready' ? 'Awards are coming soon.' : err.message));
    }, [season]);
    useEffect(load, [load]);

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Fan Zone" />
            <h2 className="px-1 text-lg font-semibold tracking-tight">Hall of Fame</h2>
            <div className="flex flex-wrap gap-2">
                <Pill active={season === undefined} onClick={() => setSeason(undefined)}>
                    All seasons
                </Pill>
                {seasons.map((s) => (
                    <Pill key={s.id} active={season === s.id} onClick={() => setSeason(s.id)}>
                        {s.name}
                    </Pill>
                ))}
            </div>
            <div className="flex gap-2">
                <Pill active={view === 'winners'} onClick={() => setView('winners')}>
                    Winners
                </Pill>
                <Pill active={view === 'players'} onClick={() => setView('players')}>
                    Most awards
                </Pill>
            </div>
            {error ? (
                <ErrorCard message={error} onRetry={load} />
            ) : !fame ? (
                <Skeleton rows={4} />
            ) : fame.winners.length === 0 ? (
                <Empty>No winners yet. Vote for Man of the Match after full time.</Empty>
            ) : view === 'winners' ? (
                <Card className="divide-y divide-border/70">
                    {fame.winners.map((w, i) => (
                        <div key={`${w.award}-${w.playerId}-${i}`} className="flex min-h-[56px] items-center gap-3 px-4 py-2">
                            <Trophy size={18} weight="fill" className={w.award === 'motw' ? 'text-amber-600' : 'text-primary'} />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">
                                    {w.name}
                                    {w.shared && <span className="ml-1 text-[11px] font-normal text-muted-foreground">(shared)</span>}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                    {w.award === 'motw' ? 'Man of the Weekend' : 'Man of the Match'} · {w.label} · {w.teamName}
                                </p>
                            </div>
                            <TimeAgo iso={w.closedAt} className="text-[11px] text-muted-foreground" />
                        </div>
                    ))}
                </Card>
            ) : (
                <Card className="divide-y divide-border/70">
                    {fame.players.map((p) => (
                        <div key={p.playerId} className="flex min-h-[52px] items-center justify-between px-4 py-2 text-sm">
                            <div>
                                <p className="font-semibold">{p.name}</p>
                                <p className="text-[11px] text-muted-foreground">{p.teamName}</p>
                            </div>
                            <p className="text-xs tabular-nums">
                                {p.motw} weekend · {p.motm} match
                            </p>
                        </div>
                    ))}
                </Card>
            )}
        </div>
    );
};
