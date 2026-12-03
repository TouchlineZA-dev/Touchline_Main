import { useCallback, useEffect, useState } from 'react';

import { ArrowFatUp, CaretLeft, ChatCircle, Flag, PencilSimple, Plus } from '@/components/football/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { EDIT_WINDOW_MS, socialApi, SocialApiError } from '@/services/socialApi';
import type { Post, ReportTarget, Revision, Thread, ThreadKind } from '@/services/socialApi';
import { Card, Empty, ErrorCard, InlineRefusal, Loading, Pill, VerifiedTick } from './common';
import { useSocialFeedback } from './feedback';
import { relativeTime } from './format';
import { ReportDialog } from './ReportDialog';

const KINDS: Array<{ key: ThreadKind | undefined; label: string }> = [
    { key: undefined, label: 'All' },
    { key: 'match', label: 'Matches' },
    { key: 'team', label: 'Teams' },
    { key: 'player', label: 'Players' },
    { key: 'open', label: 'Open' }
];

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

// ---------------------------------------------------------------------------------------------------------------
// Thread list
// ---------------------------------------------------------------------------------------------------------------

export const ThreadList = ({ onOpen, onNew }: { onOpen: (threadId: number) => void; onNew: () => void }) => {
    const [kind, setKind] = useState<ThreadKind | undefined>(undefined);
    const [threads, setThreads] = useState<Thread[]>([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(
        async (nextPage: number) => {
            setLoading(true);
            setError(null);
            try {
                const result = await socialApi.threads({ kind, page: nextPage });
                setThreads((current) => (nextPage === 1 ? result.items : [...current, ...result.items]));
                setHasMore(result.hasMore);
                setPage(nextPage);
            } catch (err) {
                setError(errorText(err));
            } finally {
                setLoading(false);
            }
        },
        [kind]
    );

    useEffect(() => {
        void load(1);
    }, [load]);

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
                <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {KINDS.map((k) => (
                        <Pill key={k.label} active={kind === k.key} onClick={() => setKind(k.key)}>
                            {k.label}
                        </Pill>
                    ))}
                </div>
                <Button size="sm" className="shrink-0 rounded-full" onClick={onNew}>
                    <Plus size={14} weight="bold" />
                    New
                </Button>
            </div>

            {error ? (
                <ErrorCard message={`Could not load threads: ${error}`} onRetry={() => void load(1)} />
            ) : loading && threads.length === 0 ? (
                <Loading label="Loading threads…" />
            ) : threads.length === 0 ? (
                <Empty>No threads here yet. Start one!</Empty>
            ) : (
                <div className="space-y-2">
                    {threads.map((thread) => (
                        <button
                            key={thread.id}
                            type="button"
                            onClick={() => onOpen(thread.id)}
                            className="w-full rounded-2xl border border-border/70 bg-white p-3 text-left shadow-sm transition-transform duration-200 hover:-translate-y-0.5"
                        >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold uppercase tracking-wide text-primary">{thread.kind}</span>
                                <span>{relativeTime(thread.lastPostAt ?? thread.createdAt)}</span>
                            </div>
                            <div className="mt-2 flex items-start gap-1.5">
                                <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{thread.isHidden ? 'Hidden by a moderator' : thread.title}</h3>
                                <VerifiedTick verified={thread.verified} />
                            </div>
                            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                <ChatCircle size={14} />
                                {thread.postCount} {thread.postCount === 1 ? 'post' : 'posts'}
                                {thread.createdBy && <span>· by {thread.createdBy.username}</span>}
                            </p>
                        </button>
                    ))}
                    {hasMore && (
                        <Button variant="ghost" className="w-full" disabled={loading} onClick={() => void load(page + 1)}>
                            {loading ? 'Loading…' : 'Load more'}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
};

// ---------------------------------------------------------------------------------------------------------------
// New thread
// ---------------------------------------------------------------------------------------------------------------

export const NewThread = ({ onBack, onCreated }: { onBack: () => void; onCreated: (threadId: number) => void }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [sending, setSending] = useState(false);

    const submit = async () => {
        if (!(await ensureCanWrite())) return;
        setSending(true);
        setInline(null);
        const created = await run(() => socialApi.createThread(title.trim(), body.trim()), { onInline: setInline });
        setSending(false);
        if (created) onCreated(created.thread.id);
    };

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label="Threads" />
            <Card className="space-y-3 p-4">
                <h2 className="text-sm font-semibold tracking-tight">Start a thread</h2>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Title" />
                <div>
                    <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={5} placeholder="What's on your mind?" />
                    <InlineRefusal error={inline} />
                </div>
                <Button className="w-full" disabled={!title.trim() || !body.trim() || sending} onClick={submit}>
                    {sending ? 'Posting…' : 'Post thread'}
                </Button>
            </Card>
        </div>
    );
};

export const BackButton = ({ onClick, label }: { onClick: () => void; label: string }) => (
    <button type="button" onClick={onClick} className="flex items-center gap-1 text-xs font-semibold text-primary">
        <CaretLeft size={14} weight="bold" />
        {label}
    </button>
);

// ---------------------------------------------------------------------------------------------------------------
// Thread page
// ---------------------------------------------------------------------------------------------------------------

type ThreadSource = { threadId: number } | { fixtureId: number } | { teamId: number };

export const ThreadPage = ({ source, onBack, backLabel, myUserId }: { source: ThreadSource; onBack: () => void; backLabel: string; myUserId: number | null }) => {
    const { run, ensureCanWrite } = useSocialFeedback();
    const [thread, setThread] = useState<Thread | null>(null);
    const [posts, setPosts] = useState<Post[]>([]);
    const [sort, setSort] = useState<'new' | 'top'>('new');
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [body, setBody] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [sending, setSending] = useState(false);
    const [reportTarget, setReportTarget] = useState<{ type: ReportTarget; id: number } | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const t =
                'threadId' in source
                    ? await socialApi.thread(source.threadId)
                    : 'fixtureId' in source
                      ? await socialApi.fixtureThread(source.fixtureId)
                      : await socialApi.teamThread(source.teamId);
            setThread(t);
            setPosts((await socialApi.posts(t.id, sort)).items);
        } catch (err) {
            // A match or team thread nobody signed in has opened yet: anonymous visitors can't create it.
            if (err instanceof SocialApiError && err.code === 'thread_not_found' && !('threadId' in source)) {
                setError('No one has started this discussion yet. Sign in and be the first!');
            } else {
                setError(errorText(err));
            }
        } finally {
            setLoading(false);
        }
    }, [source, sort]);

    useEffect(() => {
        void load();
    }, [load]);

    const submit = async () => {
        if (!thread || !(await ensureCanWrite())) return;
        setSending(true);
        setInline(null);
        const post = await run(() => socialApi.createPost(thread.id, body.trim()), { onInline: setInline });
        setSending(false);
        if (post) {
            setBody('');
            // Show the body the API returns: softened words may have been replaced.
            setPosts((current) => [post, ...current.filter((p) => p.id !== post.id)]);
        }
    };

    const replacePost = (post: Post) => setPosts((current) => current.map((p) => (p.id === post.id ? { ...p, ...post } : p)));

    return (
        <div className="space-y-3">
            <BackButton onClick={onBack} label={backLabel} />
            {error ? (
                <ErrorCard message={error} onRetry={() => void load()} />
            ) : loading && !thread ? (
                <Loading label="Loading discussion…" />
            ) : thread ? (
                <>
                    <Card className="p-4">
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">{thread.kind}</span>
                        <div className="mt-2 flex items-start gap-1.5">
                            <h2 className="text-base font-semibold leading-snug">{thread.isHidden ? 'Hidden by a moderator' : thread.title}</h2>
                            <VerifiedTick verified={thread.verified} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                            <span>{thread.postCount} posts</span>
                            <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => setReportTarget({ type: 'thread', id: thread.id })}>
                                <Flag size={14} /> Report
                            </button>
                        </div>
                    </Card>

                    <Card className="p-3">
                        <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={3} placeholder="Add your take" />
                        <InlineRefusal error={inline} />
                        <div className="mt-2 flex justify-end">
                            <Button size="sm" className="rounded-full" disabled={!body.trim() || sending || thread.isHidden} onClick={submit}>
                                {sending ? 'Posting…' : 'Post'}
                            </Button>
                        </div>
                    </Card>

                    <div className="flex gap-2">
                        <Pill active={sort === 'new'} onClick={() => setSort('new')}>
                            New
                        </Pill>
                        <Pill active={sort === 'top'} onClick={() => setSort('top')}>
                            Top
                        </Pill>
                    </div>

                    {posts.length === 0 ? (
                        <Empty>No posts yet.</Empty>
                    ) : (
                        <div className="space-y-2">
                            {posts.map((post) => (
                                <PostCard
                                    key={post.id}
                                    post={post}
                                    myUserId={myUserId}
                                    threadId={thread.id}
                                    onChanged={replacePost}
                                    onReport={(type, id) => setReportTarget({ type, id })}
                                    run={run}
                                    ensureCanWrite={ensureCanWrite}
                                />
                            ))}
                        </div>
                    )}
                </>
            ) : null}
            <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
        </div>
    );
};

type Feedback = ReturnType<typeof useSocialFeedback>;

const PostCard = ({
    post,
    myUserId,
    threadId,
    onChanged,
    onReport,
    run,
    ensureCanWrite,
    isReply = false
}: {
    post: Post;
    myUserId: number | null;
    threadId: number;
    onChanged: (post: Post) => void;
    onReport: (type: ReportTarget, id: number) => void;
    run: Feedback['run'];
    ensureCanWrite: Feedback['ensureCanWrite'];
    isReply?: boolean;
}) => {
    const [editing, setEditing] = useState(false);
    const [editBody, setEditBody] = useState(post.body ?? '');
    const [editInline, setEditInline] = useState<SocialApiError | null>(null);
    const [replies, setReplies] = useState<Post[] | null>(null);
    const [showReply, setShowReply] = useState(false);
    const [replyBody, setReplyBody] = useState('');
    const [replyInline, setReplyInline] = useState<SocialApiError | null>(null);
    const [revisions, setRevisions] = useState<Revision[] | null>(null);
    const [busy, setBusy] = useState(false);

    const mine = myUserId !== null && post.author?.userId === myUserId;
    const canEdit = mine && !post.isHidden && post.kind !== 'call' && Date.now() - Date.parse(post.createdAt) < EDIT_WINDOW_MS;

    const vote = async () => {
        if (!(await ensureCanWrite())) return;
        const result = await run(() => socialApi.vote(post.id, !post.upvotedByMe));
        if (result) onChanged({ ...post, upvotes: result.upvotes, upvotedByMe: result.upvotedByMe });
    };

    const saveEdit = async () => {
        setBusy(true);
        setEditInline(null);
        const updated = await run(() => socialApi.editPost(post.id, editBody.trim()), { onInline: setEditInline });
        setBusy(false);
        if (updated) {
            onChanged(updated);
            setEditing(false);
        }
    };

    const loadReplies = async () => {
        const result = await run(() => socialApi.replies(post.id));
        if (result) setReplies(result.items);
    };

    const sendReply = async () => {
        if (!(await ensureCanWrite())) return;
        setBusy(true);
        setReplyInline(null);
        const reply = await run(() => socialApi.createPost(threadId, replyBody.trim(), post.id), { onInline: setReplyInline });
        setBusy(false);
        if (reply) {
            setReplyBody('');
            setShowReply(false);
            setReplies((current) => [...(current ?? []), reply]);
            onChanged({ ...post, replyCount: post.replyCount + 1 });
        }
    };

    const showRevisions = async () => {
        const result = await run(() => socialApi.revisions(post.id));
        if (result) setRevisions(result);
    };

    if (post.isHidden) {
        return (
            <div className={cn('rounded-2xl border border-dashed border-border/70 p-3 text-xs italic text-muted-foreground', isReply && 'ml-6')}>
                Hidden by a moderator
            </div>
        );
    }

    return (
        <div className={cn('rounded-2xl border border-border/70 bg-white p-3 shadow-sm', isReply && 'ml-6 bg-background shadow-none')}>
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1 font-semibold text-foreground">
                    {post.author?.username ?? 'Fan'}
                    <VerifiedTick verified={post.verified} />
                </span>
                <span>
                    {relativeTime(post.createdAt)}
                    {post.editedAt && (
                        <button type="button" className="ml-1 underline-offset-2 hover:underline" onClick={showRevisions}>
                            · edited
                        </button>
                    )}
                </span>
            </div>

            {post.call && (
                <div className="mt-2 rounded-xl bg-primary/5 px-3 py-2 text-xs">
                    <p className="font-semibold text-primary">Call · {post.call.description}</p>
                    <p className="text-muted-foreground">
                        {post.call.confidence}% confident · {post.call.agreeCount} agree · {post.call.disagreeCount} disagree · {post.call.status}
                    </p>
                </div>
            )}

            {editing ? (
                <div className="mt-2">
                    <Textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} maxLength={4000} rows={3} />
                    <InlineRefusal error={editInline} />
                    <div className="mt-2 flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                            Cancel
                        </Button>
                        <Button size="sm" disabled={!editBody.trim() || busy} onClick={saveEdit}>
                            Save
                        </Button>
                    </div>
                </div>
            ) : (
                post.body && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{post.body}</p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <button type="button" onClick={vote} className={cn('flex items-center gap-1 hover:text-foreground', post.upvotedByMe && 'font-semibold text-primary')} aria-label="Upvote">
                    <ArrowFatUp size={14} weight={post.upvotedByMe ? 'fill' : 'regular'} />
                    {post.upvotes}
                </button>
                {!isReply && (
                    <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => (replies ? setReplies(null) : void loadReplies())}>
                        <ChatCircle size={14} />
                        {post.replyCount > 0 ? `${post.replyCount} ${post.replyCount === 1 ? 'reply' : 'replies'}` : 'Replies'}
                    </button>
                )}
                {!isReply && (
                    <button type="button" className="hover:text-foreground" onClick={() => setShowReply((v) => !v)}>
                        Reply
                    </button>
                )}
                {canEdit && !editing && (
                    <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => setEditing(true)}>
                        <PencilSimple size={14} /> Edit
                    </button>
                )}
                <button type="button" className="ml-auto flex items-center gap-1 hover:text-foreground" onClick={() => onReport('post', post.id)}>
                    <Flag size={14} /> Report
                </button>
            </div>

            {showReply && (
                <div className="mt-2">
                    <Textarea value={replyBody} onChange={(e) => setReplyBody(e.target.value)} maxLength={4000} rows={2} placeholder={`Reply to ${post.author?.username ?? 'this post'}`} />
                    <InlineRefusal error={replyInline} />
                    <div className="mt-2 flex justify-end">
                        <Button size="sm" className="rounded-full" disabled={!replyBody.trim() || busy} onClick={sendReply}>
                            Reply
                        </Button>
                    </div>
                </div>
            )}

            {replies && (
                <div className="mt-2 space-y-2">
                    {replies.map((reply) => (
                        <PostCard
                            key={reply.id}
                            post={reply}
                            myUserId={myUserId}
                            threadId={threadId}
                            isReply
                            onChanged={(p) => setReplies((current) => (current ?? []).map((r) => (r.id === p.id ? { ...r, ...p } : r)))}
                            onReport={onReport}
                            run={run}
                            ensureCanWrite={ensureCanWrite}
                        />
                    ))}
                </div>
            )}

            <Dialog open={revisions !== null} onOpenChange={(open) => !open && setRevisions(null)}>
                <DialogContent className="max-h-[80vh] w-[min(92vw,28rem)] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-left">Edit history</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-2">
                        {(revisions ?? []).map((r) => (
                            <div key={r.revisionNo} className="rounded-2xl border border-border/70 p-3">
                                <p className="text-[11px] text-muted-foreground">
                                    {r.revisionNo === 0 ? 'Original' : `Edit ${r.revisionNo}`} · {relativeTime(r.createdAt)}
                                </p>
                                <p className="mt-1 whitespace-pre-wrap text-sm">{r.isHidden ? 'Hidden by a moderator' : r.body}</p>
                            </div>
                        ))}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};
