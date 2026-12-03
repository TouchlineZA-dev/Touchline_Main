import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Broadcast, Copy, Flag, PaperPlaneRight, Plus, ShareNetwork, UsersThree } from '@/components/football/icons';
import { TeamCrest } from '@/components/football/TeamCrest';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { isFinished, isLive, sastDate, sastTime } from '@/services/touchlineApi';
import type { ApiFixture } from '@/services/touchlineApi';
import { socialApi, SocialApiError } from '@/services/socialApi';
import type { FeedItem, ReportTarget, Room, RoomMessage } from '@/services/socialApi';
import { LiveRoomClient } from '@/services/socialLive';
import type { LiveMode } from '@/services/socialLive';
import { Card, Empty, ErrorCard, InlineRefusal, Loading, Pill, VerifiedTick } from './common';
import { useSocialFeedback } from './feedback';
import { relativeTime } from './format';
import { ReportDialog } from './ReportDialog';
import { BackButton } from './Threads';

export const FixturePicker = ({ fixtures, onPick, emptyText }: { fixtures: ApiFixture[]; onPick: (fixture: ApiFixture) => void; emptyText: string }) =>
    fixtures.length === 0 ? (
        <Empty>{emptyText}</Empty>
    ) : (
        <div className="space-y-2">
            {fixtures.map((fixture) => (
                <button
                    key={fixture.id}
                    type="button"
                    onClick={() => onPick(fixture)}
                    className={cn(
                        'flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm transition-transform duration-200 hover:-translate-y-0.5',
                        isLive(fixture) ? 'border-emerald-500/40 ring-1 ring-emerald-500/20' : 'border-border/70'
                    )}
                >
                    <TeamCrest crest={fixture.homeCrest} name={fixture.homeTeam} size={24} />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                            {fixture.homeTeam} v {fixture.awayTeam}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                            {isLive(fixture) ? (
                                <span className="font-semibold text-emerald-700">LIVE · {fixture.homeScore ?? 0}-{fixture.awayScore ?? 0}</span>
                            ) : isFinished(fixture) ? (
                                `FT · ${fixture.homeScore ?? 0}-${fixture.awayScore ?? 0}`
                            ) : (
                                `${sastDate(fixture.kickoff)} · ${sastTime(fixture.kickoff)}`
                            )}
                        </p>
                    </div>
                    <TeamCrest crest={fixture.awayCrest} name={fixture.awayTeam} size={24} />
                </button>
            ))}
        </div>
    );

// ---------------------------------------------------------------------------------------------------------------
// Rooms for one fixture
// ---------------------------------------------------------------------------------------------------------------

export const FixtureRooms = ({ fixture, onBack, onOpenRoom }: { fixture: ApiFixture; onBack: () => void; onOpenRoom: (roomId: number) => void }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [rooms, setRooms] = useState<Room[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [created, setCreated] = useState<Room | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            setRooms(await socialApi.rooms(fixture.id));
        } catch (err) {
            setError((err as Error).message);
        }
    }, [fixture.id]);

    useEffect(() => {
        void load();
    }, [load]);

    const create = async () => {
        if (!(await ensureCanWrite())) return;
        setInline(null);
        const room = await run(() => socialApi.createRoom(fixture.id, name.trim()), { onInline: setInline });
        if (room) {
            setName('');
            setCreated(room);
            void load();
        }
    };

    const join = async () => {
        if (!(await ensureCanWrite())) return;
        const room = await run(() => socialApi.joinRoom(code.trim()));
        if (room) onOpenRoom(room.id);
    };

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Live" />
            <Card className="p-4">
                <p className="text-sm font-semibold">
                    {fixture.homeTeam} v {fixture.awayTeam}
                </p>
                <p className="text-[11px] text-muted-foreground">
                    {sastDate(fixture.kickoff)} · {sastTime(fixture.kickoff)}
                </p>
            </Card>

            {error ? (
                <ErrorCard message={`Could not load rooms: ${error}`} onRetry={() => void load()} />
            ) : !rooms ? (
                <Loading label="Loading rooms…" />
            ) : rooms.length === 0 ? (
                <Empty>The public room opens when a signed-in fan visits. Sign in to open it.</Empty>
            ) : (
                <div className="space-y-2">
                    {rooms.map((room) => (
                        <button
                            key={room.id}
                            type="button"
                            onClick={() => onOpenRoom(room.id)}
                            className="flex w-full items-center gap-3 rounded-2xl border border-border/70 bg-white p-3 text-left shadow-sm"
                        >
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                                {room.kind === 'public' ? <Broadcast size={18} /> : <UsersThree size={18} />}
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">{room.kind === 'public' ? 'Public room' : room.name}</p>
                                <p className="text-[11px] text-muted-foreground">{phaseLabel(room)}</p>
                            </div>
                        </button>
                    ))}
                </div>
            )}

            <Card className="space-y-2 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Watch party</p>
                <div className="flex gap-2">
                    <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Room name" />
                    <Button size="sm" className="shrink-0" disabled={!name.trim()} onClick={create}>
                        <Plus size={14} weight="bold" /> Create
                    </Button>
                </div>
                <InlineRefusal error={inline} />
                {created?.inviteCode && <InviteCode room={created} />}
                <div className="flex gap-2 pt-1">
                    <Input value={code} onChange={(e) => setCode(e.target.value)} maxLength={12} placeholder="Invite code" className="uppercase" />
                    <Button size="sm" variant="outline" className="shrink-0" disabled={code.trim().length < 8} onClick={join}>
                        Join
                    </Button>
                </div>
            </Card>
        </div>
    );
};

const phaseLabel = (room: Room) =>
    room.phase === 'open' ? 'Chat is open' : room.phase === 'not_open' ? `Chat opens ${room.opensAt ? relativeOpen(room.opensAt) : 'before kickoff'}` : 'Chat has closed';

const relativeOpen = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

const InviteCode = ({ room }: { room: Room }) => {
    const code = room.inviteCode ?? '';
    const share = async () => {
        const text = `Join my Touchline watch party "${room.name}" with code ${code}`;
        if (navigator.share) {
            try {
                await navigator.share({ title: 'Touchline watch party', text });
                return;
            } catch {
                // fall back to copying
            }
        }
        await navigator.clipboard?.writeText(code);
        toast.success('Invite code copied');
    };
    return (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-primary/5 px-3 py-2">
            <div>
                <p className="text-[11px] text-muted-foreground">Invite code</p>
                <p className="font-mono text-lg font-bold tracking-[0.2em] text-primary">{code}</p>
            </div>
            <div className="flex gap-1">
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Copy invite code"
                    onClick={async () => {
                        await navigator.clipboard?.writeText(code);
                        toast.success('Invite code copied');
                    }}
                >
                    <Copy size={18} />
                </Button>
                <Button size="icon" variant="ghost" aria-label="Share invite code" onClick={share}>
                    <ShareNetwork size={18} />
                </Button>
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// A room: feed and chat, live
// ---------------------------------------------------------------------------------------------------------------

export const RoomScreen = ({ roomId, onBack }: { roomId: number; onBack: () => void }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [room, setRoom] = useState<Room | null>(null);
    const [messages, setMessages] = useState<RoomMessage[]>([]);
    const [feed, setFeed] = useState<FeedItem[]>([]);
    const [mode, setMode] = useState<LiveMode>('connecting');
    const [hidden, setHidden] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [view, setView] = useState<'chat' | 'feed'>('chat');
    const [body, setBody] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [reportTarget, setReportTarget] = useState<{ type: ReportTarget; id: number } | null>(null);
    const client = useRef<LiveRoomClient | null>(null);

    useEffect(() => {
        let active = true;
        socialApi
            .room(roomId)
            .then((r) => active && setRoom(r))
            .catch((err: Error) => active && setError(err.message));

        const live = new LiveRoomClient(roomId, {
            onSnapshot: ({ room: r, messages: m, feed: f }) => {
                setRoom(r);
                setMessages([...m].reverse());
                setFeed(f);
            },
            onMessage: (m) => setMessages((current) => (current.some((x) => x.id === m.id) ? current : [...current, m])),
            onFeed: (item, score) => {
                setFeed((current) => (current.some((x) => x.id === item.id) ? current : [...current, item]));
                if (score) setRoom((r) => (r ? { ...r, score } : r));
            },
            onMessageHidden: (id) => setMessages((current) => current.map((m) => (m.id === id ? { ...m, isHidden: true, body: null } : m))),
            onRoomHidden: () => setHidden(true),
            onMode: setMode
        });
        client.current = live;
        void live.start();
        return () => {
            active = false;
            void live.stop();
        };
    }, [roomId]);

    const send = async () => {
        const live = client.current;
        if (!live || !(await ensureCanWrite())) return;
        setInline(null);
        const message = await run(() => live.send(body.trim()), { onInline: setInline });
        if (message) {
            setBody('');
            setMessages((current) => (current.some((x) => x.id === message.id) ? current : [...current, message]));
        }
    };

    const ordered = useMemo(() => [...feed].sort((a, b) => a.id - b.id), [feed]);

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Rooms" />
            {error ? (
                <ErrorCard message={`Could not open the room: ${error}`} />
            ) : hidden ? (
                <Empty>A moderator closed this room.</Empty>
            ) : !room ? (
                <Loading label="Opening room…" />
            ) : (
                <>
                    <Card className="p-4">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                                {room.kind === 'public' ? 'Public room' : room.name}
                            </span>
                            <span className={cn('text-[10px] font-semibold uppercase', mode === 'realtime' ? 'text-emerald-700' : 'text-muted-foreground')}>
                                {mode === 'realtime' ? '● Live' : mode === 'polling' ? 'Updating every few seconds' : 'Connecting…'}
                            </span>
                        </div>
                        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-semibold">
                            <span className="truncate">{room.homeTeam}</span>
                            <span className="rounded-lg bg-primary/10 px-2 py-0.5 tabular-nums text-primary">
                                {room.score.home ?? '-'} : {room.score.away ?? '-'}
                            </span>
                            <span className="truncate text-right">{room.awayTeam}</span>
                        </div>
                        <p className="mt-1 text-center text-[11px] text-muted-foreground">{phaseLabel(room)}</p>
                        {room.inviteCode && (
                            <div className="mt-2">
                                <InviteCode room={room} />
                            </div>
                        )}
                    </Card>

                    <div className="flex gap-2">
                        <Pill active={view === 'chat'} onClick={() => setView('chat')}>
                            Chat
                        </Pill>
                        <Pill active={view === 'feed'} onClick={() => setView('feed')}>
                            Match feed
                        </Pill>
                    </div>

                    {view === 'feed' ? (
                        ordered.length === 0 ? (
                            <Empty>The feed fills up with goals, cards and more once the match starts.</Empty>
                        ) : (
                            <Card className="divide-y divide-border/70">
                                {ordered.map((item) => (
                                    <div key={item.id} className="flex gap-3 px-4 py-2.5 text-sm">
                                        <span className="w-10 shrink-0 text-xs font-bold tabular-nums text-primary">
                                            {item.minute !== null ? `${item.minute}${item.extraMinute ? `+${item.extraMinute}` : ''}'` : ''}
                                        </span>
                                        <span>{item.text}</span>
                                    </div>
                                ))}
                            </Card>
                        )
                    ) : (
                        <>
                            <Card className="max-h-[50vh] space-y-2 overflow-y-auto p-3">
                                {messages.length === 0 ? (
                                    <p className="py-6 text-center text-sm text-muted-foreground">No messages yet.</p>
                                ) : (
                                    messages.map((m) => (
                                        <div key={m.id} className="group rounded-2xl bg-background px-3 py-2">
                                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                                <span className="flex items-center gap-1 font-semibold text-foreground">
                                                    {m.author?.username ?? 'Fan'}
                                                    <VerifiedTick verified={m.verified} />
                                                </span>
                                                <span className="flex items-center gap-2">
                                                    {relativeTime(m.createdAt)}
                                                    {!m.isHidden && (
                                                        <button type="button" aria-label="Report message" className="hover:text-foreground" onClick={() => setReportTarget({ type: 'room_message', id: m.id })}>
                                                            <Flag size={12} />
                                                        </button>
                                                    )}
                                                </span>
                                            </div>
                                            <p className={cn('mt-0.5 text-sm', m.isHidden && 'italic text-muted-foreground')}>{m.isHidden ? 'Hidden by a moderator' : m.body}</p>
                                        </div>
                                    ))
                                )}
                            </Card>
                            <div>
                                <div className="flex gap-2">
                                    <Input
                                        value={body}
                                        onChange={(e) => setBody(e.target.value)}
                                        maxLength={500}
                                        placeholder={room.phase === 'open' ? 'Say something…' : 'Chat is closed'}
                                        disabled={room.phase !== 'open'}
                                        onKeyDown={(e) => e.key === 'Enter' && body.trim() && void send()}
                                    />
                                    <Button size="icon" aria-label="Send" disabled={!body.trim() || room.phase !== 'open'} onClick={send}>
                                        <PaperPlaneRight size={18} weight="fill" />
                                    </Button>
                                </div>
                                <InlineRefusal error={inline} />
                            </div>
                        </>
                    )}
                </>
            )}
            <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
        </div>
    );
};
