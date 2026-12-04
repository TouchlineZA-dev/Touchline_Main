import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';

import { Broadcast, CaretRight, ChartBar, ShareNetwork, Target, Trophy } from '@/components/football/icons';
import { TeamCrest } from '@/components/football/TeamCrest';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { isFinished, isLive } from '@/services/touchlineApi';
import type { ApiFixture, ApiStanding } from '@/services/touchlineApi';
import { socialApi, SocialApiError, STATS_INFO_LINE } from '@/services/socialApi';
import type { AwardCandidate, Halftime, Insight, MatchStats, Motm, Outcome, Split, TeamStats, TrackRecord } from '@/services/socialApi';
import { Card, CharCount, Empty, ErrorCard, InlineRefusal, RefreshButton, Skeleton, VerifiedTick } from './common';
import { useSocialFeedback } from './feedback';
import { shareLink } from './links';
import { statLine, timeLeft } from './helpers';
import { BackButton, ThreadPage } from './Threads';

// ---------------------------------------------------------------------------------------------------------------
// Shared bits: segment colours, the three-part bar, countdowns
// ---------------------------------------------------------------------------------------------------------------

/** Home, draw and away each keep one colour everywhere (labels, percentages, bar). */
const SEGMENT = {
    home: { bar: 'bg-primary', text: 'text-primary' },
    draw: { bar: 'bg-slate-400', text: 'text-slate-600' },
    away: { bar: 'bg-amber-500', text: 'text-amber-700' }
} as const;

const OUTCOMES: Outcome[] = ['home', 'draw', 'away'];

const nameOf = (o: Outcome, home: string, away: string) => (o === 'home' ? home : o === 'away' ? away : 'Draw');

/** A thin three-segment bar; widths animate when the split changes. */
const SplitBar = ({ home, draw, away, label }: { home: number; draw: number; away: number; label: string }) => (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={label}>
        <div className={cn('h-full transition-[width] duration-700 ease-out', SEGMENT.home.bar)} style={{ width: `${home}%` }} />
        <div className={cn('h-full transition-[width] duration-700 ease-out', SEGMENT.draw.bar)} style={{ width: `${draw}%` }} />
        <div className={cn('h-full transition-[width] duration-700 ease-out', SEGMENT.away.bar)} style={{ width: `${away}%` }} />
    </div>
);

const useNow = (everyMs = 30_000) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), everyMs);
        return () => clearInterval(t);
    }, [everyMs]);
    return now;
};


const Section = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
    <Card className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{title}</h3>
            {action}
        </div>
        {children}
    </Card>
);

const FormPills = ({ form }: { form: Array<'W' | 'D' | 'L'> }) =>
    form.length === 0 ? (
        <span className="text-xs text-muted-foreground">No recent results</span>
    ) : (
        <span className="flex gap-1">
            {form.map((r, i) => (
                <span
                    key={i}
                    className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold',
                        r === 'W' ? 'bg-emerald-500 text-white' : r === 'D' ? 'bg-slate-300 text-slate-800' : 'bg-rose-500 text-white'
                    )}
                    aria-label={r === 'W' ? 'Win' : r === 'D' ? 'Draw' : 'Loss'}
                >
                    {r}
                </span>
            ))}
        </span>
    );

// ---------------------------------------------------------------------------------------------------------------
// The match list (Fan Zone home: Matches)
// ---------------------------------------------------------------------------------------------------------------

export const MatchList = ({ fixtures, onOpen }: { fixtures: ApiFixture[]; onOpen: (fixture: ApiFixture) => void }) => {
    const groups = useMemo(() => {
        const now = Date.now();
        const day = 24 * 60 * 60 * 1000;
        const near = fixtures.filter((f) => f.kickoff && Math.abs(Date.parse(f.kickoff) - now) < 7 * day);
        return [
            { label: 'Live now', items: near.filter((f) => isLive(f)) },
            { label: 'Upcoming', items: near.filter((f) => !isLive(f) && !isFinished(f)).sort((a, b) => Date.parse(a.kickoff!) - Date.parse(b.kickoff!)) },
            { label: 'Results', items: near.filter((f) => isFinished(f)).sort((a, b) => Date.parse(b.kickoff!) - Date.parse(a.kickoff!)) }
        ].filter((g) => g.items.length > 0);
    }, [fixtures]);

    if (groups.length === 0) return <Empty>No matches this week. Check back closer to the weekend.</Empty>;
    return (
        <div className="space-y-4">
            {groups.map((g) => (
                <div key={g.label} className="space-y-2">
                    <h3 className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{g.label}</h3>
                    {g.items.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => onOpen(f)}
                            className={cn(
                                'flex min-h-[56px] w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm transition-transform duration-200 hover:-translate-y-0.5',
                                isLive(f) ? 'border-emerald-500/40 ring-1 ring-emerald-500/20' : 'border-border/70'
                            )}
                        >
                            <TeamCrest crest={f.homeCrest} name={f.homeTeam} size={24} />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">
                                    {f.homeTeam} v {f.awayTeam}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    {isLive(f) || isFinished(f)
                                        ? `${f.homeScore ?? 0}–${f.awayScore ?? 0} · ${isLive(f) ? 'Live' : 'Full time'}`
                                        : new Date(f.kickoff!).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                </p>
                            </div>
                            <TeamCrest crest={f.awayCrest} name={f.awayTeam} size={24} />
                            <CaretRight size={16} className="text-muted-foreground" />
                        </button>
                    ))}
                </div>
            ))}
        </div>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// The match page
// ---------------------------------------------------------------------------------------------------------------

export const MatchPage = ({
    fixture,
    standings,
    myUserId,
    onBack,
    onOpenRooms,
    onOpenCalls,
    onOpenUser,
    onOpenTrackRecord
}: {
    fixture: ApiFixture;
    standings: ApiStanding[];
    myUserId: number | null;
    onBack: () => void;
    onOpenRooms: () => void;
    onOpenCalls: () => void;
    onOpenUser: (userId: number) => void;
    onOpenTrackRecord: () => void;
}) => {
    const [insight, setInsight] = useState<Insight | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [resolved, setResolved] = useState<number | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setInsight(await socialApi.insight(fixture.id));
        } catch (err) {
            setError(err instanceof SocialApiError && err.code === 'schema_not_ready' ? 'Match Insight is coming soon.' : (err as Error).message);
        } finally {
            setLoading(false);
        }
    }, [fixture.id]);

    useEffect(() => {
        void load();
        // "How accurate are fans?" shows once 20 matches have been resolved.
        socialApi
            .trackRecord()
            .then((t: TrackRecord) => setResolved(t.matches))
            .catch(() => setResolved(null));
    }, [load]);

    const position = (teamId: number | null) => standings.find((s) => s.teamId === teamId)?.position ?? null;
    const finished = isFinished(fixture);
    const beforeKickoff = !!fixture.kickoff && Date.parse(fixture.kickoff) > Date.now() && !isLive(fixture) && !finished;

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <BackButton onClick={onBack} label="Matches" />
                <div className="flex items-center gap-1">
                    <RefreshButton onClick={() => void load()} busy={loading} />
                    <Button variant="ghost" size="sm" className="min-h-[44px] rounded-full" aria-label="Share match" onClick={() => shareLink({ kind: 'match', id: fixture.id }, `${fixture.homeTeam} v ${fixture.awayTeam}`)}>
                        <ShareNetwork size={16} />
                    </Button>
                </div>
            </div>

            <Card className="p-4">
                <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {[insight?.competition, fixture.kickoff ? new Date(fixture.kickoff).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <TeamHead name={fixture.homeTeam} crest={fixture.homeCrest} position={position(fixture.homeTeamId)} />
                    <div className="text-center">
                        {isLive(fixture) || finished ? (
                            <p className="text-2xl font-bold tabular-nums">
                                {fixture.homeScore ?? 0}–{fixture.awayScore ?? 0}
                            </p>
                        ) : (
                            <p className="text-sm font-semibold text-muted-foreground">v</p>
                        )}
                        <p className={cn('text-[10px] font-bold uppercase', isLive(fixture) ? 'text-emerald-700' : 'text-muted-foreground')}>
                            {isLive(fixture) ? (fixture.stateId === 3 ? 'Half-time' : 'Live') : finished ? 'Full time' : ''}
                        </p>
                    </div>
                    <TeamHead name={fixture.awayTeam} crest={fixture.awayCrest} position={position(fixture.awayTeamId)} />
                </div>
            </Card>

            {error ? (
                <ErrorCard message={error} onRetry={() => void load()} />
            ) : loading && !insight ? (
                <Skeleton rows={3} />
            ) : insight ? (
                <>
                    <WinPrediction insight={insight} onChange={setInsight} onOpenCalls={onOpenCalls} onOpenTrackRecord={onOpenTrackRecord} showAccuracy={(resolved ?? 0) >= 20} />
                    <Section title="Head to head">
                        {insight.headToHead.meetings.length === 0 ? (
                            <p className="text-sm text-muted-foreground">These teams haven’t met recently.</p>
                        ) : (
                            <>
                                <p className="text-sm">
                                    <span className={SEGMENT.home.text}>{insight.homeTeam} {insight.headToHead.homeWins}</span> ·{' '}
                                    <span className={SEGMENT.draw.text}>Draws {insight.headToHead.draws}</span> ·{' '}
                                    <span className={SEGMENT.away.text}>{insight.awayTeam} {insight.headToHead.awayWins}</span>
                                </p>
                                <div className="mt-2 divide-y divide-border/60">
                                    {insight.headToHead.meetings.map((m) => (
                                        <div key={m.fixtureId} className="flex items-center justify-between py-1.5 text-xs">
                                            <span className="truncate">
                                                {m.homeTeam} {m.homeScore}–{m.awayScore} {m.awayTeam}
                                            </span>
                                            <span className="text-muted-foreground">{m.kickoff ? new Date(m.kickoff).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }) : ''}</span>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                        <div className="mt-3 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Form</p>
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="truncate">{insight.homeTeam}</span>
                                <FormPills form={insight.form.home} />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="truncate">{insight.awayTeam}</span>
                                <FormPills form={insight.form.away} />
                            </div>
                        </div>
                        <p className="mt-3 text-[11px] text-muted-foreground">{STATS_INFO_LINE}</p>
                    </Section>
                </>
            ) : null}

            {finished && <MotmCard fixtureId={fixture.id} />}

            <StatsPanel fixtureId={fixture.id} />

            <button
                type="button"
                onClick={onOpenRooms}
                className="flex min-h-[56px] w-full items-center gap-3 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-left"
            >
                <Broadcast size={22} className="text-emerald-700" />
                <div className="flex-1">
                    <p className="text-sm font-semibold">Live room</p>
                    <p className="text-xs text-muted-foreground">Chat with fans during the match, or make a private room for your friends.</p>
                </div>
                <CaretRight size={16} />
            </button>

            <Section title="Discussion">
                <ThreadPage
                    source={{ fixtureId: fixture.id }}
                    myUserId={myUserId}
                    onOpenUser={onOpenUser}
                    embedded
                    composerExtra={
                        beforeKickoff ? (
                            <Button variant="outline" size="sm" className="mb-2 min-h-[44px] w-full rounded-full" onClick={onOpenCalls}>
                                <Target size={16} /> Make a Call
                            </Button>
                        ) : null
                    }
                />
            </Section>
        </div>
    );
};

const TeamHead = ({ name, crest, position }: { name: string; crest: string | null; position: number | null }) => (
    <div className="flex flex-col items-center gap-1 text-center">
        <TeamCrest crest={crest} name={name} size={40} />
        <p className="line-clamp-2 text-sm font-semibold leading-tight">{name}</p>
        {position !== null && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">{ordinal(position)} in the league</span>}
    </div>
);

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

// ---------------------------------------------------------------------------------------------------------------
// WIN PREDICTION: fan picks, the half-time switch, top predictors and the result
// ---------------------------------------------------------------------------------------------------------------

const WinPrediction = ({
    insight,
    onChange,
    onOpenCalls,
    onOpenTrackRecord,
    showAccuracy
}: {
    insight: Insight;
    onChange: (insight: Insight) => void;
    onOpenCalls: () => void;
    onOpenTrackRecord: () => void;
    showAccuracy: boolean;
}) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [switching, setSwitching] = useState(false);
    const p = insight.picks;
    const ht = insight.halftime;

    const pick = async (o: Outcome) => {
        if (p.locked || !(await ensureCanWrite())) return;
        setInline(null);
        const before = insight;
        onChange({ ...insight, picks: { ...p, myPick: o } });   // optimistic
        const result = await run(() => socialApi.pick(insight.fixtureId, o), { onInline: setInline });
        onChange(result ? result.insight : before);
    };

    const split = ht ? ht.after : null;
    const pct = split && split.homePct !== null ? split : p.homePct !== null ? p : null;

    return (
        <Section title="Win prediction">
            {ht?.open && <HalftimeBanner insight={insight} halftime={ht} onSwitch={() => setSwitching(true)} />}

            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Pick who wins">
                {OUTCOMES.map((o) => {
                    const selected = (ht?.mySwitch?.to ?? p.myPick) === o;
                    const value = pct ? (pct as Split | typeof p)[`${o}Pct` as 'homePct'] : null;
                    return (
                        <button
                            key={o}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={p.locked}
                            onClick={() => void pick(o)}
                            className={cn(
                                'flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition-colors',
                                selected ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border/70 bg-white',
                                p.locked ? 'cursor-default' : 'hover:border-primary/50'
                            )}
                        >
                            <span className={cn('line-clamp-1 text-xs font-semibold', SEGMENT[o].text)}>{nameOf(o, insight.homeTeam, insight.awayTeam)}</span>
                            {value !== null && value !== undefined && <span className={cn('text-lg font-bold tabular-nums', SEGMENT[o].text)}>{value}%</span>}
                            {selected && <span className="text-[10px] font-semibold text-primary">Your pick</span>}
                        </button>
                    );
                })}
            </div>
            <InlineRefusal error={inline} />

            <div className="mt-3 space-y-1.5">
                {ht && ht.before.homePct !== null && ht.after.homePct !== null ? (
                    <AnimatedSplit before={ht.before} after={ht.after} />
                ) : pct ? (
                    <SplitBar home={pct.homePct!} draw={pct.drawPct!} away={pct.awayPct!} label="How fans picked" />
                ) : null}
                <p className="text-xs text-muted-foreground">
                    {p.notEnoughPicks
                        ? 'Not enough picks yet'
                        : pct
                          ? `from ${p.countedTotal} fan picks`
                          : `${p.total} fans have picked · pick to see the split`}
                    {!p.locked && ' · you can change your pick until kickoff'}
                </p>
            </div>

            {ht && (ht.switched > 0 || !ht.open) && (
                <div className="mt-3 space-y-2 rounded-2xl bg-muted/50 p-3">
                    <p className="text-xs font-semibold">
                        Half-time {ht.homeScore ?? '-'}–{ht.awayScore ?? '-'} · {ht.switched} fans switched{ht.switchedPct !== null ? ` (${ht.switchedPct}%)` : ''}
                    </p>
                    {ht.flows.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {ht.flows.map((f) => (
                                <span key={`${f.from}-${f.to}`} className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold">
                                    <span className={SEGMENT[f.from].text}>{nameOf(f.from, insight.homeTeam, insight.awayTeam)}</span> →{' '}
                                    <span className={SEGMENT[f.to].text}>{nameOf(f.to, insight.homeTeam, insight.awayTeam)}</span> {f.count}
                                </span>
                            ))}
                        </div>
                    )}
                    {ht.topReasons.length > 0 && (
                        <div className="space-y-1">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Top switch reasons</p>
                            {ht.topReasons.map((r) => (
                                <p key={r.postId} className="text-xs">
                                    <span className="font-semibold">{r.author?.username ?? 'Fan'}</span>: {r.body.replace(/^Switched [^:]+: /, '')}{' '}
                                    <span className="text-muted-foreground">· {r.upvotes} up</span>
                                </p>
                            ))}
                        </div>
                    )}
                    {(ht.switchersRightPct !== null || ht.stickersRightPct !== null) && (
                        <p className="text-xs font-semibold">
                            Switchers right {ht.switchersRightPct ?? '–'}% · Stickers right {ht.stickersRightPct ?? '–'}%
                        </p>
                    )}
                    {ht.snapshotId !== null && <VerifiedTick verified record={{ type: 'halftime_snapshot', id: ht.snapshotId }} />}
                </div>
            )}

            {insight.callers.callCount > 0 && insight.callers.leans && (
                <button type="button" className="mt-3 flex min-h-[44px] w-full items-center justify-between text-left text-xs font-semibold text-primary" onClick={onOpenCalls}>
                    Top predictors lean {nameOf(insight.callers.leans, insight.homeTeam, insight.awayTeam)} · {insight.callers.callCount} {insight.callers.callCount === 1 ? 'Call' : 'Calls'}
                    <CaretRight size={14} />
                </button>
            )}

            {insight.result && (
                <div className="mt-3 rounded-2xl border border-border/70 p-3 text-sm">
                    <p className="font-semibold">
                        Full time {insight.result.homeScore ?? '-'}–{insight.result.awayScore ?? '-'}
                    </p>
                    {insight.result.fansCalledItPct !== null && <p className="text-xs text-muted-foreground">{insight.result.fansCalledItPct}% of fans called it</p>}
                    {insight.result.outcome === 'void' && <p className="text-xs text-muted-foreground">This result doesn’t count for picks (extra time, awarded or not played).</p>}
                </div>
            )}

            <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                    Fan opinion · {insight.buzz.fans} fans, {insight.buzz.posts} posts, {insight.buzz.calls} Calls
                </span>
                {insight.snapshotId !== null && <VerifiedTick verified record={{ type: 'pick_snapshot', id: insight.snapshotId }} />}
            </div>
            {showAccuracy && (
                <button type="button" className="mt-1 min-h-[44px] text-xs font-semibold text-primary" onClick={onOpenTrackRecord}>
                    How accurate are fans? ›
                </button>
            )}

            {ht && <SwitchSheet open={switching} insight={insight} halftime={ht} onClose={() => setSwitching(false)} onDone={onChange} />}
        </Section>
    );
};

/** The bar starts at the split before half-time and slides to the split after the switches. */
const AnimatedSplit = ({ before, after }: { before: Split; after: Split }) => {
    const [shown, setShown] = useState(before);
    useEffect(() => {
        const t = setTimeout(() => setShown(after), 120);
        return () => clearTimeout(t);
    }, [after]);
    return <SplitBar home={shown.homePct ?? 0} draw={shown.drawPct ?? 0} away={shown.awayPct ?? 0} label="How fans picked after half-time" />;
};

/** "Half-time: 1–0 · Pirates down to 10 (38')", with "Change your pick" for fans who can. */
const HalftimeBanner = ({ insight, halftime, onSwitch }: { insight: Insight; halftime: Halftime; onSwitch: () => void }) => {
    const now = useNow(15_000);
    const reds = new Map<string, number[]>();
    halftime.keyEvents
        .filter((e) => e.kind === 'red_card' && e.teamName)
        .forEach((e) => reds.set(e.teamName!, [...(reds.get(e.teamName!) ?? []), e.minute ?? 0]));
    const parts = [`Half-time: ${halftime.homeScore ?? 0}–${halftime.awayScore ?? 0}`];
    reds.forEach((minutes, team) => parts.push(`${team} down to ${11 - minutes.length} (${minutes.map((m) => `${m}'`).join(', ')})`));
    return (
        <div className="mb-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3">
            <p className="text-sm font-semibold text-amber-900">{parts.join(' · ')}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-amber-900/80">{timeLeft(halftime.closesAt, now)} to switch</span>
                {halftime.canSwitch ? (
                    <Button size="sm" className="min-h-[44px] rounded-full" onClick={onSwitch}>
                        Change your pick
                    </Button>
                ) : halftime.mySwitch ? (
                    <span className="text-[11px] font-semibold text-amber-900">You switched to {nameOf(halftime.mySwitch.to, insight.homeTeam, insight.awayTeam)}</span>
                ) : insight.picks.myPick === null ? (
                    <span className="text-[11px] text-amber-900/80">Only fans who picked before kickoff can switch</span>
                ) : null}
            </div>
        </div>
    );
};

const SwitchSheet = ({ open, insight, halftime, onClose, onDone }: { open: boolean; insight: Insight; halftime: Halftime; onClose: () => void; onDone: (insight: Insight) => void }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const current = insight.picks.myPick;
    const [choice, setChoice] = useState<Outcome | null>(null);
    const [reason, setReason] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [sending, setSending] = useState(false);
    const valid = choice !== null && choice !== current && reason.trim().length >= 10 && reason.trim().length <= 280;

    const submit = async () => {
        if (!choice || !(await ensureCanWrite())) return;
        setSending(true);
        setInline(null);
        const result = await run(() => socialApi.switchPick(insight.fixtureId, choice, reason.trim()), { onInline: setInline });
        setSending(false);
        if (result) {
            onDone(result.insight);
            toast.success('Switched. Your reason is posted in the match discussion.');
            setReason('');
            setChoice(null);
            onClose();
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="w-[min(92vw,28rem)]">
                <DialogHeader>
                    <DialogTitle className="text-left">Change your pick</DialogTitle>
                    <DialogDescription className="text-left text-sm">
                        You can switch once, at half-time. Tell other fans why: your reason is posted in the match discussion. {timeLeft(halftime.closesAt, Date.now())}.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-3 gap-2">
                    {OUTCOMES.map((o) => (
                        <button
                            key={o}
                            type="button"
                            disabled={o === current}
                            onClick={() => setChoice(o)}
                            className={cn(
                                'min-h-[56px] rounded-2xl border px-2 text-xs font-semibold',
                                choice === o ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border/70',
                                o === current && 'opacity-50',
                                SEGMENT[o].text
                            )}
                        >
                            {nameOf(o, insight.homeTeam, insight.awayTeam)}
                            {o === current && <span className="block text-[10px] text-muted-foreground">Your pick</span>}
                        </button>
                    ))}
                </div>
                <div>
                    <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={280} rows={3} placeholder="Why are you switching?" aria-label="Reason for switching" />
                    <div className="mt-1 text-right">
                        <CharCount value={reason} max={280} min={10} />
                    </div>
                    <InlineRefusal error={inline} />
                </div>
                <Button disabled={!valid || sending} onClick={() => void submit()}>
                    {sending ? 'Switching…' : 'Switch my pick'}
                </Button>
            </DialogContent>
        </Dialog>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// Touchline Man of the Match
// ---------------------------------------------------------------------------------------------------------------

export const PlayerAvatar = ({ player, size = 40 }: { player: Pick<AwardCandidate, 'name' | 'imageUrl'>; size?: number }) => {
    const [failed, setFailed] = useState(false);
    const initials = player.name
        .split(/\s+/)
        .map((w) => w[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase();
    return player.imageUrl && !failed ? (
        <img src={player.imageUrl} alt="" width={size} height={size} onError={() => setFailed(true)} className="shrink-0 rounded-full bg-muted object-cover" style={{ width: size, height: size }} />
    ) : (
        <span className="flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary" style={{ width: size, height: size }} aria-hidden="true">
            {initials}
        </span>
    );
};


export const MotmCard = ({ fixtureId }: { fixtureId: number }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [motm, setMotm] = useState<Motm | null>(null);
    const [error, setError] = useState<string | null>(null);
    const now = useNow();

    const load = useCallback(() => {
        socialApi
            .motm(fixtureId)
            .then(setMotm)
            .catch((err: Error) => setError(err instanceof SocialApiError && err.code === 'schema_not_ready' ? null : err.message));
    }, [fixtureId]);
    useEffect(load, [load]);

    const vote = async (playerId: number) => {
        if (!motm?.open || !(await ensureCanWrite())) return;
        const before = motm;
        setMotm({ ...motm, myVote: playerId });
        const updated = await run(() => socialApi.voteMotm(fixtureId, playerId));
        setMotm(updated ?? before);
    };

    if (error) return <ErrorCard message={`Man of the Match: ${error}`} onRetry={load} />;
    if (!motm) return null;
    if (!motm.available) return null;
    const winners = new Set(motm.result?.winners.map((w) => w.playerId) ?? []);

    return (
        <Section
            title="Touchline Man of the Match"
            action={
                <Button variant="ghost" size="sm" className="min-h-[44px] rounded-full" aria-label="Share Man of the Match" onClick={() => shareLink({ kind: 'match', id: fixtureId }, 'Touchline Man of the Match')}>
                    <ShareNetwork size={16} />
                </Button>
            }
        >
            {motm.result ? (
                <div className="mb-3 flex items-center gap-2 rounded-2xl bg-amber-400/15 px-3 py-2 text-sm font-semibold text-amber-900">
                    <Trophy size={18} weight="fill" />
                    {motm.result.winners.length === 0 ? 'No votes were cast' : `${motm.result.winners.map((w) => w.name).join(' & ')} · Touchline Man of the Match`}
                    <VerifiedTick verified record={{ type: 'motm_result', id: motm.result.resultId }} />
                </div>
            ) : (
                <p className="mb-3 text-xs text-muted-foreground">
                    {motm.open ? `Tap a player to vote · you can change your vote · ${timeLeft(motm.closesAt, now)}` : 'Voting opens at full time.'}
                </p>
            )}
            <div className="space-y-3">
                {motm.teams.map((team) => (
                    <div key={team.teamId ?? team.teamName}>
                        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{team.teamName}</p>
                        <div className="space-y-1">
                            {team.players.map((pl) => (
                                <button
                                    key={pl.playerId}
                                    type="button"
                                    disabled={!motm.open}
                                    onClick={() => void vote(pl.playerId)}
                                    aria-pressed={motm.myVote === pl.playerId}
                                    className={cn(
                                        'relative flex min-h-[52px] w-full items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2 text-left',
                                        motm.myVote === pl.playerId ? 'border-primary ring-1 ring-primary/30' : 'border-border/60',
                                        winners.has(pl.playerId) && 'border-amber-500'
                                    )}
                                >
                                    {motm.showResults && pl.pct !== null && (
                                        <span className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-700" style={{ width: `${pl.pct}%` }} aria-hidden="true" />
                                    )}
                                    <PlayerAvatar player={pl} size={36} />
                                    <span className="relative min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold">
                                            {pl.name} {winners.has(pl.playerId) && <Trophy size={14} weight="fill" className="inline text-amber-600" />}
                                        </span>
                                        <span className="block text-[11px] text-muted-foreground">{statLine(pl) || (pl.jersey ? `#${pl.jersey}` : '')}</span>
                                    </span>
                                    {motm.showResults && pl.pct !== null && <span className="relative text-sm font-bold tabular-nums">{pl.pct}%</span>}
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
                {motm.showResults ? `${motm.countedTotal} counted votes · ` : ''}
                {motm.info}
            </p>
        </Section>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// MATCH STATS: Form · Goals · H2H
// ---------------------------------------------------------------------------------------------------------------

type StatsTab = 'form' | 'goals' | 'h2h';

const StatRow = ({ label, value, suffix = '' }: { label: string; value: { value: number; sample: number } | null; suffix?: string }) =>
    value === null ? null : (
        <div className="flex items-center justify-between py-1 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-semibold tabular-nums">
                {value.value}
                {suffix}
            </span>
        </div>
    );

const PctBar = ({ label, value }: { label: string; value: { value: number; sample: number } | null }) =>
    value === null ? null : (
        <div className="py-1">
            <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-semibold tabular-nums">{value.value}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${value.value}%` }} />
            </div>
        </div>
    );

const TeamStatsBlock = ({ title, stats, tab }: { title: string; stats: TeamStats; tab: StatsTab }) => (
    <div className="rounded-2xl border border-border/60 p-3">
        <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-[11px] text-muted-foreground">Based on {stats.matches} {stats.matches === 1 ? 'match' : 'matches'}</p>
        </div>
        {stats.matches === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No finished matches to go on yet.</p>
        ) : tab === 'goals' ? (
            <>
                <PctBar label="Over 1.5 goals" value={stats.over15Pct} />
                <PctBar label="Over 2.5 goals" value={stats.over25Pct} />
                <PctBar label="Over 3.5 goals" value={stats.over35Pct} />
                <PctBar label="Both teams scored" value={stats.bttsPct} />
                <PctBar label="Goals in the first half" value={stats.firstHalfGoalsPct} />
                {stats.goalsByBand && (
                    <div className="mt-2">
                        <p className="text-[11px] text-muted-foreground">Goals by 15 minutes (from {stats.goalsByBandSample} matches with events)</p>
                        <div className="mt-1 flex h-16 items-end gap-1">
                            {stats.goalsByBand.map((b) => (
                                <div key={b.band} className="flex flex-1 flex-col items-center gap-1">
                                    <div className="w-full rounded-t bg-primary/70" style={{ height: `${Math.max(4, b.pct * 0.5)}px` }} title={`${b.goals} goals`} />
                                    <span className="text-[9px] text-muted-foreground">{b.band}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </>
        ) : (
            <>
                <StatRow label="Goals scored per match" value={stats.avgGoalsFor} />
                <StatRow label="Goals conceded per match" value={stats.avgGoalsAgainst} />
                <StatRow label="Clean sheets" value={stats.cleanSheetPct} suffix="%" />
                <StatRow label="Failed to score" value={stats.failedToScorePct} suffix="%" />
                <StatRow label="Both teams scored" value={stats.bttsPct} suffix="%" />
                <StatRow label="Cards per match" value={stats.avgCards} />
            </>
        )}
    </div>
);

export const StatsPanel = ({ fixtureId }: { fixtureId: number }) => {
    const [stats, setStats] = useState<MatchStats | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [hidden, setHidden] = useState(false);
    const [tab, setTab] = useState<StatsTab>('form');

    const load = useCallback(() => {
        setError(null);
        socialApi
            .stats(fixtureId)
            .then(setStats)
            .catch((err: Error) => (err instanceof SocialApiError && err.code === 'schema_not_ready' ? setHidden(true) : setError(err.message)));
    }, [fixtureId]);
    useEffect(load, [load]);

    if (hidden) return null;
    return (
        <Section title="Stats" action={<ChartBar size={16} className="text-muted-foreground" />}>
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-full border border-border/70 p-1" role="tablist">
                {(['form', 'goals', 'h2h'] as StatsTab[]).map((t) => (
                    <button
                        key={t}
                        type="button"
                        role="tab"
                        aria-selected={tab === t}
                        onClick={() => setTab(t)}
                        className={cn('min-h-[36px] rounded-full text-xs font-semibold', tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
                    >
                        {t === 'form' ? 'Form' : t === 'goals' ? 'Goals' : 'H2H'}
                    </button>
                ))}
            </div>
            {error ? (
                <ErrorCard message={error} onRetry={load} />
            ) : !stats ? (
                <Skeleton rows={2} />
            ) : (
                <div className="space-y-2">
                    {tab === 'h2h' ? (
                        <TeamStatsBlock title={`${stats.home.name} v ${stats.away.name}`} stats={stats.headToHead} tab="form" />
                    ) : (
                        <>
                            <TeamStatsBlock title={`${stats.home.name} · last ${stats.last}`} stats={stats.home.all} tab={tab} />
                            <TeamStatsBlock title={`${stats.home.name} at home`} stats={stats.home.venue} tab={tab} />
                            <TeamStatsBlock title={`${stats.away.name} · last ${stats.last}`} stats={stats.away.all} tab={tab} />
                            <TeamStatsBlock title={`${stats.away.name} away`} stats={stats.away.venue} tab={tab} />
                        </>
                    )}
                    {stats.notes.map((n) => (
                        <p key={n} className="text-[11px] text-muted-foreground">
                            {n}
                        </p>
                    ))}
                    <p className="text-[11px] text-muted-foreground">{stats.info}</p>
                </div>
            )}
        </Section>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// How accurate are fans?
// ---------------------------------------------------------------------------------------------------------------

export const TrackRecordPage = ({ onBack }: { onBack: () => void }) => {
    const [record, setRecord] = useState<TrackRecord | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => {
        socialApi.trackRecord().then(setRecord).catch((err: Error) => setError(err.message));
    }, []);
    useEffect(load, [load]);
    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Match" />
            <Card className="p-4">
                <h2 className="text-base font-semibold">How accurate are fans?</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                    How each view of a match did over finished matches, frozen at kickoff. Hit rate: how often the side it leaned to happened. Lower Brier scores are
                    better (0 is perfect; picking a third each scores 0.67).
                </p>
            </Card>
            {error ? (
                <ErrorCard message={error} onRetry={load} />
            ) : !record ? (
                <Skeleton rows={3} />
            ) : (
                record.sources.map((s) => (
                    <Card key={s.name} className="p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold">{s.label}</p>
                            <p className="text-[11px] text-muted-foreground">Based on {s.matches} matches</p>
                        </div>
                        {s.matches === 0 ? (
                            <p className="mt-2 text-xs text-muted-foreground">Not enough finished matches yet.</p>
                        ) : (
                            <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                                <div className="rounded-2xl bg-muted/50 p-2">
                                    <p className="text-[11px] text-muted-foreground">Hit rate</p>
                                    <p className="font-bold tabular-nums">{s.hitRate !== null ? `${Math.round(s.hitRate * 100)}%` : '–'}</p>
                                </div>
                                <div className="rounded-2xl bg-muted/50 p-2">
                                    <p className="text-[11px] text-muted-foreground">Brier score</p>
                                    <p className="font-bold tabular-nums">{s.brier !== null ? s.brier.toFixed(3) : '–'}</p>
                                </div>
                            </div>
                        )}
                    </Card>
                ))
            )}
            <p className="px-1 text-[11px] text-muted-foreground">{STATS_INFO_LINE}</p>
        </div>
    );
};

