import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { socialApi } from '@/services/socialApi';
import type { BlockedFan, Call, ModAction, ModReport, Paged, Post, ReportTarget, Room } from '@/services/socialApi';
import { CallCard } from './Calls';
import { Card, ConfirmDialog, Empty, ErrorCard, Pill, RefreshButton, Skeleton, TimeAgo } from './common';
import { useSocialFeedback } from './feedback';
import { BackButton } from './Threads';

type MeTab = 'posts' | 'replies' | 'calls' | 'rooms' | 'blocked';

/** A paged list that loads more on request and can be refreshed. */
function usePaged<T>(loader: (page: number) => Promise<Paged<T>>) {
    const [items, setItems] = useState<T[] | null>(null);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const load = useCallback(
        async (next: number) => {
            setBusy(true);
            setError(null);
            try {
                const result = await loader(next);
                setItems((cur) => (next === 1 ? result.items : [...(cur ?? []), ...result.items]));
                setHasMore(result.hasMore);
                setPage(next);
            } catch (err) {
                setError((err as Error).message);
            } finally {
                setBusy(false);
            }
        },
        [loader]
    );
    useEffect(() => {
        void load(1);
    }, [load]);
    return { items, setItems, hasMore, error, busy, reload: () => load(1), more: () => load(page + 1) };
}

const PostRow = ({ post, onOpenThread }: { post: Post; onOpenThread: (threadId: number) => void }) => (
    <button type="button" onClick={() => onOpenThread(post.threadId)} className="min-h-[56px] w-full rounded-2xl border border-border/70 bg-white p-3 text-left shadow-sm">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="font-semibold text-foreground">{post.removed ? 'Removed by the author' : post.author?.username ?? 'Fan'}</span>
            <TimeAgo iso={post.createdAt} />
        </div>
        <p className="mt-1 line-clamp-3 text-sm">
            {post.isHidden ? 'Hidden by a moderator' : post.removed ? 'Removed by the author' : post.blockedAuthor ? 'Hidden: you blocked this fan' : post.body}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
            {post.upvotes} up · {post.replyCount} replies{post.parentId ? ' · a reply' : ''}
        </p>
    </button>
);

/** Me: my posts, replies to me (marked seen when opened), my Calls, my rooms and the fans I've blocked. */
export const MePage = ({
    onBack,
    onOpenThread,
    onOpenRoom,
    onUnseenChanged
}: {
    onBack: () => void;
    onOpenThread: (threadId: number) => void;
    onOpenRoom: (roomId: number) => void;
    onUnseenChanged: (n: number) => void;
}) => {
    const [tab, setTab] = useState<MeTab>('replies');
    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Fan Zone" />
            <h2 className="px-1 text-lg font-semibold tracking-tight">Me</h2>
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {(
                    [
                        ['replies', 'Replies to me'],
                        ['posts', 'My posts'],
                        ['calls', 'My Calls'],
                        ['rooms', 'My rooms'],
                        ['blocked', 'Blocked fans']
                    ] as Array<[MeTab, string]>
                ).map(([key, label]) => (
                    <Pill key={key} active={tab === key} onClick={() => setTab(key)}>
                        {label}
                    </Pill>
                ))}
            </div>
            {tab === 'replies' && <Replies onOpenThread={onOpenThread} onUnseenChanged={onUnseenChanged} />}
            {tab === 'posts' && <MyPosts onOpenThread={onOpenThread} />}
            {tab === 'calls' && <MyCalls />}
            {tab === 'rooms' && <MyRooms onOpenRoom={onOpenRoom} />}
            {tab === 'blocked' && <Blocked />}
        </div>
    );
};

const Replies = ({ onOpenThread, onUnseenChanged }: { onOpenThread: (threadId: number) => void; onUnseenChanged: (n: number) => void }) => {
    const loader = useCallback((page: number) => socialApi.myReplies(page), []);
    const list = usePaged(loader);
    // Opening the list marks everything in it as seen.
    useEffect(() => {
        if (list.items && list.items.length > 0) {
            socialApi
                .markRepliesSeen()
                .then((r) => onUnseenChanged(r.unseenCount))
                .catch(() => undefined);
        }
    }, [list.items, onUnseenChanged]);
    return <PagedPosts list={list} empty="No replies yet. Post a take and fans will reply here." onOpenThread={onOpenThread} />;
};

const MyPosts = ({ onOpenThread }: { onOpenThread: (threadId: number) => void }) => {
    const loader = useCallback((page: number) => socialApi.myPosts(page), []);
    return <PagedPosts list={usePaged(loader)} empty="You haven’t posted yet. Open a match or thread and share your take." onOpenThread={onOpenThread} />;
};

const PagedPosts = ({ list, empty, onOpenThread }: { list: ReturnType<typeof usePaged<Post>>; empty: string; onOpenThread: (threadId: number) => void }) =>
    list.error ? (
        <ErrorCard message={list.error} onRetry={() => void list.reload()} />
    ) : list.items === null ? (
        <Skeleton rows={3} />
    ) : list.items.length === 0 ? (
        <Empty>{empty}</Empty>
    ) : (
        <div className="space-y-2">
            <div className="flex justify-end">
                <RefreshButton onClick={() => void list.reload()} busy={list.busy} />
            </div>
            {list.items.map((p) => (
                <PostRow key={p.id} post={p} onOpenThread={onOpenThread} />
            ))}
            {list.hasMore && (
                <Button variant="ghost" className="min-h-[44px] w-full" disabled={list.busy} onClick={() => void list.more()}>
                    Load more
                </Button>
            )}
        </div>
    );

const MyCalls = () => {
    const [status, setStatus] = useState<string | undefined>(undefined);
    const loader = useCallback((page: number) => socialApi.myCalls(status, page), [status]);
    const list = usePaged<Call>(loader);
    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                {[undefined, 'open', 'won', 'lost', 'void'].map((s) => (
                    <Pill key={s ?? 'all'} active={status === s} onClick={() => setStatus(s)}>
                        {s ?? 'All'}
                    </Pill>
                ))}
            </div>
            {list.error ? (
                <ErrorCard message={list.error} onRetry={() => void list.reload()} />
            ) : list.items === null ? (
                <Skeleton rows={2} />
            ) : list.items.length === 0 ? (
                <Empty>No Calls here. Make one on an upcoming match.</Empty>
            ) : (
                list.items.map((c) => <CallCard key={c.id} call={c} onChanged={(nc) => list.setItems((cur) => (cur ?? []).map((x) => (x.id === nc.id ? nc : x)))} showFixture />)
            )}
        </div>
    );
};

const MyRooms = ({ onOpenRoom }: { onOpenRoom: (roomId: number) => void }) => {
    const [rooms, setRooms] = useState<Room[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => {
        setError(null);
        socialApi.myRooms().then(setRooms).catch((err: Error) => setError(err.message));
    }, []);
    useEffect(load, [load]);
    if (error) return <ErrorCard message={error} onRetry={load} />;
    if (!rooms) return <Skeleton rows={2} />;
    if (rooms.length === 0) return <Empty>You’re not in any private rooms. Make one from a match’s live room, or join with a code.</Empty>;
    return (
        <div className="space-y-2">
            {rooms.map((r) => (
                <button key={r.id} type="button" onClick={() => onOpenRoom(r.id)} className="min-h-[56px] w-full rounded-2xl border border-border/70 bg-white p-3 text-left shadow-sm">
                    <p className="text-sm font-semibold">{r.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                        {r.homeTeam} v {r.awayTeam} · {r.closedAt ? 'Closed' : r.phase === 'open' ? 'Open now' : r.phase === 'closed' ? 'Closed' : 'Opens before kickoff'}
                        {r.isOwner ? ' · you own it' : ''}
                    </p>
                </button>
            ))}
        </div>
    );
};

const Blocked = () => {
    const { run } = useSocialFeedback();
    const [fans, setFans] = useState<BlockedFan[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => {
        setError(null);
        socialApi.blocks().then(setFans).catch((err: Error) => setError(err.message));
    }, []);
    useEffect(load, [load]);
    const unblock = async (fan: BlockedFan) => {
        const before = fans;
        setFans((cur) => (cur ?? []).filter((f) => f.userId !== fan.userId));
        const ok = await run(() => socialApi.unblock(fan.userId).then(() => true));
        if (ok) toast.success(`Unblocked ${fan.username}`);
        else setFans(before);
    };
    if (error) return <ErrorCard message={error} onRetry={load} />;
    if (!fans) return <Skeleton rows={2} />;
    if (fans.length === 0) return <Empty>You haven’t blocked anyone. Blocking is private: the fan isn’t told.</Empty>;
    return (
        <Card className="divide-y divide-border/70">
            {fans.map((f) => (
                <div key={f.userId} className="flex min-h-[56px] items-center justify-between px-4 py-2">
                    <div>
                        <p className="text-sm font-semibold">{f.username}</p>
                        <p className="text-[11px] text-muted-foreground">
                            Blocked <TimeAgo iso={f.blockedAt} />
                        </p>
                    </div>
                    <Button variant="outline" size="sm" className="min-h-[44px] rounded-full" onClick={() => void unblock(f)}>
                        Unblock
                    </Button>
                </div>
            ))}
        </Card>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// Moderator area (only when /me says isModerator)
// ---------------------------------------------------------------------------------------------------------------

export const ModerationPage = ({ onBack, onOpenThread }: { onBack: () => void; onOpenThread: (threadId: number) => void }) => {
    const { run } = useSocialFeedback();
    const [tab, setTab] = useState<'open' | 'actioned' | 'dismissed' | 'log'>('open');
    const [reveal, setReveal] = useState(false);
    const [confirmReveal, setConfirmReveal] = useState(false);
    const [resolving, setResolving] = useState<{ report: ModReport; action: 'hide' | 'dismiss' } | null>(null);
    const [manual, setManual] = useState<{ type: ReportTarget; id: string; hide: boolean } | null>(null);
    const [reason, setReason] = useState('');
    const reportLoader = useCallback((page: number) => socialApi.modReports(tab === 'log' ? 'open' : tab, reveal, page), [tab, reveal]);
    const reports = usePaged<ModReport>(reportLoader);
    const logLoader = useCallback((page: number) => socialApi.modActions(page), []);
    const log = usePaged<ModAction>(logLoader);

    const resolve = async () => {
        if (!resolving) return;
        const updated = await run(() => socialApi.resolveReport(resolving.report.id, resolving.action, reason.trim()));
        if (updated) {
            toast.success(resolving.action === 'hide' ? 'Hidden and resolved' : 'Dismissed');
            reports.setItems((cur) => (cur ?? []).filter((r) => r.id !== resolving.report.id));
            void log.reload();
        }
        setResolving(null);
        setReason('');
    };

    const hideManually = async () => {
        if (!manual) return;
        const ok = await run(() => socialApi.modHide(manual.type, Number(manual.id), manual.hide, reason.trim()));
        if (ok) {
            toast.success(manual.hide ? 'Hidden' : 'Unhidden');
            void log.reload();
        }
        setManual(null);
        setReason('');
    };

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Fan Zone" />
            <h2 className="px-1 text-lg font-semibold tracking-tight">Moderation</h2>
            <div className="flex flex-wrap gap-2">
                {(['open', 'actioned', 'dismissed', 'log'] as const).map((t) => (
                    <Pill key={t} active={tab === t} onClick={() => setTab(t)}>
                        {t === 'log' ? 'Moderation log' : t[0].toUpperCase() + t.slice(1)}
                    </Pill>
                ))}
                <Button variant="outline" size="sm" className="ml-auto min-h-[44px] rounded-full" onClick={() => setManual({ type: 'post', id: '', hide: true })}>
                    Hide / unhide…
                </Button>
            </div>

            {tab === 'log' ? (
                log.error ? (
                    <ErrorCard message={log.error} onRetry={() => void log.reload()} />
                ) : log.items === null ? (
                    <Skeleton rows={3} />
                ) : log.items.length === 0 ? (
                    <Empty>No moderation actions yet.</Empty>
                ) : (
                    <Card className="divide-y divide-border/70">
                        {log.items.map((a) => (
                            <div key={a.id} className="px-4 py-2 text-sm">
                                <p>
                                    <span className="font-semibold">{a.moderator?.username ?? 'System'}</span> · {a.action.replace(/_/g, ' ')} {a.targetType} #{a.targetId}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {a.reason} · <TimeAgo iso={a.createdAt} />
                                </p>
                            </div>
                        ))}
                    </Card>
                )
            ) : (
                <>
                    <div className="flex items-center justify-between rounded-2xl bg-muted/50 px-3 py-2 text-xs">
                        <span>{reveal ? 'Reporters are shown (this was logged).' : 'Reporters are hidden.'}</span>
                        {!reveal && (
                            <button type="button" className="min-h-[44px] font-semibold text-primary" onClick={() => setConfirmReveal(true)}>
                                Reveal reporters
                            </button>
                        )}
                    </div>
                    {reports.error ? (
                        <ErrorCard message={reports.error} onRetry={() => void reports.reload()} />
                    ) : reports.items === null ? (
                        <Skeleton rows={3} />
                    ) : reports.items.length === 0 ? (
                        <Empty>Nothing here. Good news.</Empty>
                    ) : (
                        reports.items.map((r) => (
                            <Card key={r.id} className="p-4">
                                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                                    <span className="font-semibold uppercase">
                                        {r.targetType} #{r.targetId}
                                    </span>
                                    <TimeAgo iso={r.createdAt} />
                                </div>
                                <p className="mt-1 text-sm font-semibold">{r.reason.replace(/_/g, ' ')}</p>
                                {r.note && <p className="text-sm text-muted-foreground">“{r.note}”</p>}
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    {r.reportsOnTarget} {r.reportsOnTarget === 1 ? 'report' : 'reports'} on this · {r.targetHidden ? 'already hidden' : 'visible'}
                                    {r.reporter && ` · reported by ${r.reporter.username}`}
                                </p>
                                {r.targetType === 'thread' && (
                                    <button type="button" className="mt-1 min-h-[44px] text-xs font-semibold text-primary" onClick={() => onOpenThread(r.targetId)}>
                                        Open thread
                                    </button>
                                )}
                                {r.status === 'open' && (
                                    <div className="mt-2 flex gap-2">
                                        <Button size="sm" variant="destructive" className="min-h-[44px] flex-1 rounded-full" onClick={() => setResolving({ report: r, action: 'hide' })}>
                                            Hide
                                        </Button>
                                        <Button size="sm" variant="outline" className="min-h-[44px] flex-1 rounded-full" onClick={() => setResolving({ report: r, action: 'dismiss' })}>
                                            Dismiss
                                        </Button>
                                    </div>
                                )}
                            </Card>
                        ))
                    )}
                    {reports.hasMore && (
                        <Button variant="ghost" className="min-h-[44px] w-full" onClick={() => void reports.more()}>
                            Load more
                        </Button>
                    )}
                </>
            )}

            <ConfirmDialog
                open={confirmReveal}
                title="Reveal who reported?"
                body="Reporters’ names are private. Revealing them is recorded in the signed moderation log with your name. Only do this when you need to."
                confirmLabel="Reveal and log it"
                destructive
                onConfirm={() => {
                    setConfirmReveal(false);
                    setReveal(true);
                }}
                onCancel={() => setConfirmReveal(false)}
            />
            <ConfirmDialog
                open={resolving !== null}
                title={resolving?.action === 'hide' ? 'Hide this and resolve the report?' : 'Dismiss this report?'}
                body={
                    <span className="block space-y-2">
                        <span className="block">Every action is signed and listed in the moderation log. Give a short reason.</span>
                        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason" aria-label="Reason" />
                    </span>
                }
                confirmLabel={resolving?.action === 'hide' ? 'Hide' : 'Dismiss'}
                destructive={resolving?.action === 'hide'}
                onConfirm={() => (reason.trim() ? void resolve() : toast.info('Add a reason first.'))}
                onCancel={() => setResolving(null)}
            />
            <ConfirmDialog
                open={manual !== null}
                title="Hide or unhide"
                body={
                    <span className="block space-y-2">
                        <span className="flex gap-2">
                            {(['post', 'thread', 'room_message', 'room'] as ReportTarget[]).map((t) => (
                                <Pill key={t} active={manual?.type === t} onClick={() => setManual((m) => (m ? { ...m, type: t } : m))}>
                                    {t.replace('_', ' ')}
                                </Pill>
                            ))}
                        </span>
                        <Input value={manual?.id ?? ''} onChange={(e) => setManual((m) => (m ? { ...m, id: e.target.value.replace(/\D/g, '') } : m))} placeholder="Id" aria-label="Id" inputMode="numeric" />
                        <span className="flex gap-2">
                            <Pill active={manual?.hide === true} onClick={() => setManual((m) => (m ? { ...m, hide: true } : m))}>
                                Hide
                            </Pill>
                            <Pill active={manual?.hide === false} onClick={() => setManual((m) => (m ? { ...m, hide: false } : m))}>
                                Unhide
                            </Pill>
                        </span>
                        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason" aria-label="Reason" />
                    </span>
                }
                confirmLabel="Save"
                onConfirm={() => (manual?.id && reason.trim() ? void hideManually() : toast.info('Add an id and a reason.'))}
                onCancel={() => setManual(null)}
            />
        </div>
    );
};
