import { useCallback, useEffect, useState } from 'react';

import { Target } from '@/components/football/icons';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { sastDate, sastTime } from '@/services/touchlineApi';
import type { ApiFixture } from '@/services/touchlineApi';
import { socialApi, SocialApiError } from '@/services/socialApi';
import type { Call, CallTemplate } from '@/services/socialApi';
import { BlockedCollapse, Card, CharCount, ConfirmDialog, Empty, ErrorCard, InlineRefusal, Loading, Pill, VerifiedTick } from './common';
import { useSocialFeedback } from './feedback';
import { relativeTime } from './format';
import { BackButton } from './Threads';

const STATUS_STYLES: Record<string, string> = {
    open: 'bg-emerald-500/10 text-emerald-700',
    won: 'bg-primary text-primary-foreground',
    lost: 'bg-destructive/10 text-destructive',
    void: 'bg-muted text-muted-foreground'
};

export const CallCard = ({ call, onChanged, showFixture = false }: { call: Call; onChanged?: (call: Call) => void; showFixture?: boolean }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const locked = Date.parse(call.locksAt) <= Date.now() || call.status !== 'open';
    const total = call.agreeCount + call.disagreeCount;
    const agreeShare = total > 0 ? Math.round((call.agreeCount / total) * 100) : 50;

    // Optimistic: count the vote at once, roll back if it's refused. One vote per Call, before kickoff.
    const vote = async (side: 'agree' | 'disagree') => {
        if (!(await ensureCanWrite())) return;
        onChanged?.({ ...call, myVote: side, agreeCount: call.agreeCount + (side === 'agree' ? 1 : 0), disagreeCount: call.disagreeCount + (side === 'disagree' ? 1 : 0) });
        const updated = await run(() => socialApi.voteCall(call.id, side));
        onChanged?.(updated ?? call);
    };

    if (call.isHidden) {
        return <div className="rounded-2xl border border-dashed border-border/70 p-3 text-xs italic text-muted-foreground">Hidden by a moderator</div>;
    }

    const card = (
        <div className="rounded-2xl border border-border/70 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1 font-semibold text-foreground">
                    {call.author?.username ?? 'Fan'}
                    <VerifiedTick verified={call.verified} record={{ type: 'call', id: call.id }} />
                </span>
                <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', STATUS_STYLES[call.status] ?? STATUS_STYLES.void)}>{call.status}</span>
            </div>
            <p className="mt-2 text-sm font-semibold">{call.description}</p>
            {showFixture && <p className="text-[11px] text-muted-foreground">Fixture #{call.fixtureId}</p>}
            {call.reasoning && <p className="mt-1 text-sm text-muted-foreground">{call.reasoning}</p>}
            <p className="mt-1 text-[11px] text-muted-foreground">
                {call.confidence}% confident · {relativeTime(call.createdAt)}
                {call.points !== null && <span className="font-semibold text-foreground"> · {call.points} pts</span>}
            </p>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-destructive/15">
                <div className="h-full rounded-full bg-primary" style={{ width: `${agreeShare}%` }} />
            </div>
            <div className="mt-2 flex items-center gap-2">
                <Button
                    size="sm"
                    variant={call.myVote === 'agree' ? 'default' : 'outline'}
                    className="flex-1 rounded-full"
                    disabled={locked || call.myVote !== null}
                    onClick={() => vote('agree')}
                >
                    Agree · {call.agreeCount}
                </Button>
                <Button
                    size="sm"
                    variant={call.myVote === 'disagree' ? 'default' : 'outline'}
                    className="flex-1 rounded-full"
                    disabled={locked || call.myVote !== null}
                    onClick={() => vote('disagree')}
                >
                    Disagree · {call.disagreeCount}
                </Button>
            </div>
            {call.outcomeDetail && <p className="mt-2 text-[11px] text-muted-foreground">{call.outcomeDetail}</p>}
            {locked && call.status === 'open' && <p className="mt-2 text-[11px] text-muted-foreground">Locked at kickoff · resolved after full time</p>}
        </div>
    );
    return call.blockedAuthor ? <BlockedCollapse>{card}</BlockedCollapse> : card;
};

// ---------------------------------------------------------------------------------------------------------------
// A fixture's Calls, and making one
// ---------------------------------------------------------------------------------------------------------------

export const FixtureCalls = ({ fixture, onBack }: { fixture: ApiFixture; onBack: () => void }) => {
    const [sort, setSort] = useState<'new' | 'contrarian'>('new');
    const [calls, setCalls] = useState<Call[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [making, setMaking] = useState(false);
    const beforeKickoff = fixture.kickoff ? Date.parse(fixture.kickoff) > Date.now() : false;

    const load = useCallback(async () => {
        setError(null);
        try {
            setCalls((await socialApi.fixtureCalls(fixture.id, sort)).items);
        } catch (err) {
            setError((err as Error).message);
        }
    }, [fixture.id, sort]);

    useEffect(() => {
        void load();
    }, [load]);

    const replace = (call: Call) => setCalls((current) => (current ?? []).map((c) => (c.id === call.id ? call : c)));

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Calls" />
            <Card className="p-4">
                <p className="text-sm font-semibold">
                    {fixture.homeTeam} v {fixture.awayTeam}
                </p>
                <p className="text-[11px] text-muted-foreground">
                    {sastDate(fixture.kickoff)} · {sastTime(fixture.kickoff)} · {beforeKickoff ? 'Calls lock at kickoff' : 'Calls are locked'}
                </p>
                {beforeKickoff && !making && (
                    <Button size="sm" className="mt-3 w-full rounded-full" onClick={() => setMaking(true)}>
                        <Target size={14} weight="bold" /> Make a Call
                    </Button>
                )}
            </Card>

            {making && (
                <MakeCall
                    fixture={fixture}
                    onCancel={() => setMaking(false)}
                    onMade={(call) => {
                        setMaking(false);
                        setCalls((current) => [call, ...(current ?? [])]);
                    }}
                />
            )}

            <div className="flex gap-2">
                <Pill active={sort === 'new'} onClick={() => setSort('new')}>
                    New
                </Pill>
                <Pill active={sort === 'contrarian'} onClick={() => setSort('contrarian')}>
                    Contrarian
                </Pill>
            </div>

            {error ? (
                <ErrorCard message={`Could not load Calls: ${error}`} onRetry={() => void load()} />
            ) : !calls ? (
                <Loading label="Loading Calls…" />
            ) : calls.length === 0 ? (
                <Empty>No Calls on this match yet.</Empty>
            ) : (
                <div className="space-y-2">
                    {calls.map((call) => (
                        <CallCard key={call.id} call={call} onChanged={replace} />
                    ))}
                </div>
            )}
        </div>
    );
};

const MakeCall = ({ fixture, onCancel, onMade }: { fixture: ApiFixture; onCancel: () => void; onMade: (call: Call) => void }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [templates, setTemplates] = useState<CallTemplate[] | null>(null);
    const [templateId, setTemplateId] = useState<string>('');
    const [params, setParams] = useState<Record<string, string>>({});
    const [confidence, setConfidence] = useState(70);
    const [reasoning, setReasoning] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        socialApi
            .templates()
            .then((t) => {
                setTemplates(t);
                if (t[0]) setTemplateId(t[0].id);
            })
            .catch((err: Error) => setError(err.message));
    }, []);

    const template = templates?.find((t) => t.id === templateId) ?? null;
    const complete = template?.parameters.every((p) => params[p.name]) ?? false;

    const [confirming, setConfirming] = useState(false);

    const submit = async () => {
        setConfirming(false);
        if (!template || !(await ensureCanWrite())) return;
        setSending(true);
        setInline(null);
        const call = await run(
            () => socialApi.createCall({ fixtureId: fixture.id, template: template.id, params, confidence, reasoning: reasoning.trim() || undefined }),
            { onInline: setInline }
        );
        setSending(false);
        if (call) onMade(call);
    };

    const valueLabel = (value: string) =>
        value === 'home' ? fixture.homeTeam : value === 'away' ? fixture.awayTeam : value.replace(/_/g, ' ');

    return (
        <Card className="space-y-3 p-4">
            {error ? (
                <p className="text-sm text-destructive">Could not load Call types: {error}</p>
            ) : !templates ? (
                <Loading label="Loading Call types…" />
            ) : (
                <>
                    <div className="flex flex-wrap gap-2">
                        {templates.map((t) => (
                            <Pill
                                key={t.id}
                                active={t.id === templateId}
                                onClick={() => {
                                    setTemplateId(t.id);
                                    setParams({});
                                }}
                            >
                                {t.title}
                            </Pill>
                        ))}
                    </div>
                    {template && <p className="text-xs text-muted-foreground">{template.description}</p>}
                    {template?.parameters.map((p) => (
                        <div key={p.name} className="space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase text-muted-foreground">{p.label}</p>
                            <div className="flex flex-wrap gap-2">
                                {p.allowed.map((value) => (
                                    <Pill key={value} active={params[p.name] === value} onClick={() => setParams((cur) => ({ ...cur, [p.name]: value }))}>
                                        {valueLabel(value)}
                                    </Pill>
                                ))}
                            </div>
                        </div>
                    ))}
                    <div className="space-y-2">
                        <div className="flex justify-between text-[11px] font-semibold uppercase text-muted-foreground">
                            <span>Confidence</span>
                            <span className="tabular-nums text-foreground">{confidence}%</span>
                        </div>
                        <Slider min={50} max={100} step={5} value={[confidence]} onValueChange={([v]) => setConfidence(v)} />
                    </div>
                    <div>
                        <Textarea value={reasoning} onChange={(e) => setReasoning(e.target.value)} maxLength={1000} rows={2} placeholder="Why? (optional)" aria-label="Your reasoning" />
                        <div className="mt-1 text-right">
                            <CharCount value={reasoning} max={1000} />
                        </div>
                        <InlineRefusal error={inline} />
                    </div>
                    <div className="flex gap-2">
                        <Button variant="ghost" className="flex-1" onClick={onCancel}>
                            Cancel
                        </Button>
                        <Button className="flex-1" disabled={!complete || sending} onClick={() => setConfirming(true)}>
                            {sending ? 'Making…' : 'Make Call'}
                        </Button>
                    </div>
                    <ConfirmDialog
                        open={confirming}
                        title="Lock in this Call?"
                        body="Calls can’t be edited, withdrawn or removed once they’re made. It’s signed and scored after full time."
                        confirmLabel="Make Call"
                        onConfirm={() => void submit()}
                        onCancel={() => setConfirming(false)}
                    />
                </>
            )}
        </Card>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// A fan's Calls (My Calls, and a fan's profile)
// ---------------------------------------------------------------------------------------------------------------

const STATUSES = ['all', 'open', 'won', 'lost', 'void'] as const;

export const UserCalls = ({ userId, emptyText }: { userId: number; emptyText: string }) => {
    const [status, setStatus] = useState<(typeof STATUSES)[number]>('all');
    const [calls, setCalls] = useState<Call[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError(null);
        setCalls(null);
        try {
            setCalls((await socialApi.userCalls(userId, status === 'all' ? undefined : status)).items);
        } catch (err) {
            setError((err as Error).message);
        }
    }, [userId, status]);

    useEffect(() => {
        void load();
    }, [load]);

    const points = (calls ?? []).reduce((sum, c) => sum + (c.points ?? 0), 0);

    return (
        <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {STATUSES.map((s) => (
                    <Pill key={s} active={status === s} onClick={() => setStatus(s)}>
                        {s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1)}
                    </Pill>
                ))}
            </div>
            {error ? (
                <ErrorCard message={`Could not load Calls: ${error}`} onRetry={() => void load()} />
            ) : !calls ? (
                <Loading label="Loading Calls…" />
            ) : calls.length === 0 ? (
                <Empty>{emptyText}</Empty>
            ) : (
                <>
                    <p className="text-xs text-muted-foreground">
                        {calls.length} {calls.length === 1 ? 'Call' : 'Calls'} · {points.toFixed(1)} points
                    </p>
                    <div className="space-y-2">
                        {calls.map((call) => (
                            <CallCard key={call.id} call={call} showFixture onChanged={(c) => setCalls((cur) => (cur ?? []).map((x) => (x.id === c.id ? c : x)))} />
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};
