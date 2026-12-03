import { useCallback, useEffect, useState } from 'react';

import { socialApi } from '@/services/socialApi';
import type { LeaderboardRow, Reputation } from '@/services/socialApi';
import { Card, Empty, ErrorCard, Loading, Pill, TierBadge } from './common';
import { UserCalls } from './Calls';
import { BackButton } from './Threads';

/** accuracy is won ÷ (won + lost), 0–1; null until enough Calls are decided. */
const accuracyText = (accuracy: number | null) => (accuracy === null ? '–' : `${Math.round(Number(accuracy) * 100)}%`);

export const Leaderboard = ({ onOpenUser }: { onOpenUser: (userId: number) => void }) => {
    const [period, setPeriod] = useState<'season' | 'week'>('season');
    const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError(null);
        setRows(null);
        try {
            setRows((await socialApi.leaderboard(period)).items);
        } catch (err) {
            setError((err as Error).message);
        }
    }, [period]);

    useEffect(() => {
        void load();
    }, [load]);

    return (
        <div className="space-y-3">
            <div className="flex gap-2">
                <Pill active={period === 'season'} onClick={() => setPeriod('season')}>
                    Season
                </Pill>
                <Pill active={period === 'week'} onClick={() => setPeriod('week')}>
                    This week
                </Pill>
            </div>
            {error ? (
                <ErrorCard message={`Could not load the leaderboard: ${error}`} onRetry={() => void load()} />
            ) : !rows ? (
                <Loading label="Loading leaderboard…" />
            ) : rows.length === 0 ? (
                <Empty>No resolved Calls yet. Make a Call to get on the board.</Empty>
            ) : (
                <Card className="overflow-hidden">
                    <ol className="divide-y divide-border/70">
                        {rows.map((row) => (
                            <li key={row.userId}>
                                <button type="button" onClick={() => onOpenUser(row.userId)} className="grid w-full grid-cols-[2.25rem_1fr_auto] items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold tabular-nums text-primary">{row.rank}</span>
                                    <div className="min-w-0">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <p className="truncate text-sm font-semibold">{row.username}</p>
                                            <TierBadge tier={row.tier} />
                                        </div>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            {row.won}W {row.lost}L · {accuracyText(row.accuracy)} accuracy
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-lg font-bold tabular-nums">{Number(row.score).toFixed(1)}</p>
                                        <p className="text-[10px] font-semibold uppercase text-muted-foreground">Score</p>
                                    </div>
                                </button>
                            </li>
                        ))}
                    </ol>
                </Card>
            )}
        </div>
    );
};

export const UserProfile = ({ userId, onBack, backLabel }: { userId: number; onBack: () => void; backLabel: string }) => {
    const [rep, setRep] = useState<Reputation | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        socialApi
            .reputation(userId)
            .then(setRep)
            .catch((err: Error) => setError(err.message));
    }, [userId]);

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label={backLabel} />
            {error ? (
                <ErrorCard message={`Could not load this fan: ${error}`} />
            ) : !rep ? (
                <Loading label="Loading fan…" />
            ) : (
                <>
                    <Card className="p-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-base font-semibold">{rep.username}</h2>
                            <TierBadge tier={rep.season.tier} />
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                            {(
                                [
                                    ['Season', rep.season],
                                    ['Week', rep.week],
                                    ['All time', rep.allTime]
                                ] as const
                            ).map(([label, record]) => (
                                <div key={label} className="rounded-2xl bg-background p-2">
                                    <p className="text-[10px] font-semibold uppercase text-muted-foreground">{label}</p>
                                    <p className="text-lg font-bold tabular-nums">{Number(record.score).toFixed(1)}</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        {record.won}W {record.lost}L · {accuracyText(record.accuracy)}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </Card>
                    <UserCalls userId={userId} emptyText="No Calls yet." />
                </>
            )}
        </div>
    );
};
