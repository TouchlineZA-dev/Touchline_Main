import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { ChatsCircle, Shield, Trophy, UserCircle } from '@/components/football/icons';
import { isFinished } from '@/services/touchlineApi';
import type { ApiFixture, ApiStanding } from '@/services/touchlineApi';
import { checkSocialAvailability, getSocialToken, SOCIAL_TOKEN_EVENT, socialApi, SocialApiError } from '@/services/socialApi';
import { HallOfFamePage, MotwCard } from './Awards';
import { FixtureCalls } from './Calls';
import { Card, Empty, Loading, SocialFeedbackProvider } from './common';
import { roomFixtures } from './format';
import { Leaderboard, UserProfile } from './Leaderboard';
import { parseLink } from './links';
import type { FanZoneLink } from './links';
import { FixturePicker, FixtureRooms, RoomScreen } from './Live';
import { MatchList, MatchPage, TrackRecordPage } from './Match';
import { MePage, ModerationPage } from './Me';
import { NewThread, ThreadList, ThreadPage } from './Threads';

/** Where to open Fan Zone from elsewhere in the app ("Discuss" on a match or a team). */
export type FanZoneTarget = { kind: 'fixture'; fixtureId: number } | { kind: 'team'; teamId: number };

type Tab = 'matches' | 'threads' | 'calls' | 'leaderboard';

type View =
    | { name: 'home' }
    | { name: 'thread'; source: { threadId: number } | { fixtureId: number } | { teamId: number }; back: string }
    | { name: 'newThread' }
    | { name: 'match'; fixture: ApiFixture }
    | { name: 'rooms'; fixture: ApiFixture }
    | { name: 'room'; roomId: number }
    | { name: 'calls'; fixture: ApiFixture }
    | { name: 'trackRecord' }
    | { name: 'me' }
    | { name: 'mod' }
    | { name: 'awards' }
    | { name: 'user'; userId: number };

const TABS: Array<{ key: Tab; label: string }> = [
    { key: 'matches', label: 'Matches' },
    { key: 'threads', label: 'Threads' },
    { key: 'calls', label: 'Calls' },
    { key: 'leaderboard', label: 'Leaderboard' }
];

type FanZoneProps = {
    fixtures: ApiFixture[];
    standings?: ApiStanding[];
    season?: { id: number; name: string } | null;
    target: FanZoneTarget | null;
    onTargetHandled: () => void;
};

/** Where Fan Zone was, so a remount after the token changes reopens the same screen. */
let lastPlace: { tab: Tab; stack: View[] } | null = null;

export const FanZone = ({
    fixtures,
    standings = [],
    season = null,
    target,
    onTargetHandled,
    resume = false
}: FanZoneProps & { resume?: boolean }) => {
    const [availability, setAvailability] = useState<'checking' | 'available' | 'coming_soon' | 'unreachable'>('checking');
    const [tab, setTab] = useState<Tab>(() => (resume && lastPlace ? lastPlace.tab : 'matches'));
    const [stack, setStack] = useState<View[]>(() => (resume && lastPlace ? lastPlace.stack : [{ name: 'home' }]));
    const [myUserId, setMyUserId] = useState<number | null>(null);
    const [isModerator, setIsModerator] = useState(false);
    const [unseen, setUnseen] = useState(0);

    useEffect(() => {
        lastPlace = { tab, stack };
    }, [tab, stack]);

    useEffect(() => {
        let active = true;
        void checkSocialAvailability().then((a) => active && setAvailability(a));
        // Who "me" is to the social API (Edit/Remove on my posts, Me, the moderator area). Only with a token.
        void getSocialToken().then((token) => {
            if (!token) return;
            socialApi
                .me()
                .then((me) => {
                    if (!active) return;
                    setMyUserId(me.userId);
                    setIsModerator(me.isModerator);
                })
                .catch(() => undefined);
            socialApi
                .myReplies(1)
                .then((r) => active && setUnseen(r.unseenCount))
                .catch(() => undefined);
        });
        return () => {
            active = false;
        };
    }, []);

    const push = (view: View) => setStack((current) => [...current, view]);
    const pop = () => setStack((current) => (current.length > 1 ? current.slice(0, -1) : current));
    const view = stack[stack.length - 1];

    // "Discuss" from a match or team view opens the match page or the team thread on top of Fan Zone.
    useEffect(() => {
        if (!target) return;
        if (target.kind === 'fixture') {
            const fixture = fixtures.find((f) => f.id === target.fixtureId);
            setStack(fixture ? [{ name: 'home' }, { name: 'match', fixture }] : [{ name: 'home' }, { name: 'thread', source: { fixtureId: target.fixtureId }, back: 'Fan Zone' }]);
        } else {
            setStack([{ name: 'home' }, { name: 'thread', source: { teamId: target.teamId }, back: 'Fan Zone' }]);
        }
        onTargetHandled();
    }, [target, onTargetHandled, fixtures]);

    // Deep links: #/fanzone/thread/12, #/fanzone/post/12/345, #/fanzone/match/678, #/fanzone/room?code=...
    const openLink = useCallback(
        async (link: FanZoneLink) => {
            if (link.kind === 'thread' || link.kind === 'post') {
                setStack([{ name: 'home' }, { name: 'thread', source: { threadId: link.kind === 'post' ? link.threadId : link.id }, back: 'Fan Zone' }]);
            } else if (link.kind === 'match') {
                const fixture = fixtures.find((f) => f.id === link.id);
                setStack(fixture ? [{ name: 'home' }, { name: 'match', fixture }] : [{ name: 'home' }, { name: 'thread', source: { fixtureId: link.id }, back: 'Fan Zone' }]);
            } else if (link.kind === 'room') {
                if (!(await getSocialToken())) {
                    toast.info('Sign in on the app to join this private room.');
                    return;
                }
                try {
                    const room = await socialApi.joinRoom(link.code);
                    setStack([{ name: 'home' }, { name: 'room', roomId: room.id }]);
                } catch (err) {
                    toast.error(err instanceof SocialApiError && err.code === 'room_not_found' ? 'That invite code doesn’t match a room.' : (err as Error).message);
                }
            }
        },
        [fixtures]
    );

    useEffect(() => {
        if (availability !== 'available') return;
        const handle = () => {
            const link = parseLink(window.location.hash);
            if (!link) return;
            if (link.kind === 'home') setStack([{ name: 'home' }]);   // #/fanzone goes back to Fan Zone home
            else void openLink(link);
        };
        if (!resume) handle();   // after a token change, stay where the fan was
        window.addEventListener('hashchange', handle);
        return () => window.removeEventListener('hashchange', handle);
    }, [availability, openLink, resume]);

    const callFixtures = useMemo(() => roomFixtures(fixtures).filter((f) => !isFinished(f)), [fixtures]);
    const clubs = useMemo(() => standings.map((s) => ({ id: s.teamId, name: s.team })), [standings]);
    const onUnseenChanged = useCallback((n: number) => setUnseen(n), []);

    if (availability === 'checking') return <Loading label="Opening Fan Zone…" />;
    if (availability === 'coming_soon') {
        return (
            <Card className="mx-auto max-w-sm p-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <ChatsCircle size={32} />
                </div>
                <h2 className="mt-4 text-xl font-semibold tracking-tight">Fan Zone is coming soon</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Threads, match Calls and live chat with other fans are on their way. Check back soon.</p>
            </Card>
        );
    }
    if (availability === 'unreachable') {
        return <Empty>Fan Zone can’t be reached right now. Please try again in a moment.</Empty>;
    }

    const content = () => {
        switch (view.name) {
            case 'thread':
                return <ThreadPage source={view.source} onBack={pop} backLabel={view.back} myUserId={myUserId} onOpenUser={(userId) => push({ name: 'user', userId })} />;
            case 'newThread':
                return <NewThread onBack={pop} onCreated={(threadId) => setStack([{ name: 'home' }, { name: 'thread', source: { threadId }, back: 'Threads' }])} />;
            case 'match':
                return (
                    <MatchPage
                        fixture={view.fixture}
                        standings={standings}
                        myUserId={myUserId}
                        onBack={pop}
                        onOpenRooms={() => push({ name: 'rooms', fixture: view.fixture })}
                        onOpenCalls={() => push({ name: 'calls', fixture: view.fixture })}
                        onOpenUser={(userId) => push({ name: 'user', userId })}
                        onOpenTrackRecord={() => push({ name: 'trackRecord' })}
                    />
                );
            case 'trackRecord':
                return <TrackRecordPage onBack={pop} />;
            case 'rooms':
                return <FixtureRooms fixture={view.fixture} onBack={pop} onOpenRoom={(roomId) => push({ name: 'room', roomId })} />;
            case 'room':
                return <RoomScreen roomId={view.roomId} onBack={pop} myUserId={myUserId} />;
            case 'calls':
                return <FixtureCalls fixture={view.fixture} onBack={pop} />;
            case 'user':
                return <UserProfile userId={view.userId} onBack={pop} backLabel="Back" myUserId={myUserId} />;
            case 'me':
                return (
                    <MePage
                        onBack={pop}
                        onOpenThread={(threadId) => push({ name: 'thread', source: { threadId }, back: 'Me' })}
                        onOpenRoom={(roomId) => push({ name: 'room', roomId })}
                        onUnseenChanged={onUnseenChanged}
                    />
                );
            case 'mod':
                return <ModerationPage onBack={pop} onOpenThread={(threadId) => push({ name: 'thread', source: { threadId }, back: 'Moderation' })} />;
            case 'awards':
                return <HallOfFamePage onBack={pop} seasons={season ? [season] : []} />;
            case 'home':
            default:
                return (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-lg font-semibold tracking-tight">Fan Zone</h2>
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => push({ name: 'awards' })}
                                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                                    aria-label="Hall of Fame"
                                >
                                    <Trophy size={20} />
                                </button>
                                {isModerator && (
                                    <button
                                        type="button"
                                        onClick={() => push({ name: 'mod' })}
                                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                                        aria-label="Moderation"
                                    >
                                        <Shield size={20} />
                                    </button>
                                )}
                                {myUserId !== null && (
                                    <button
                                        type="button"
                                        onClick={() => push({ name: 'me' })}
                                        className="relative flex min-h-[44px] items-center gap-1 rounded-full border border-border/70 px-3 text-xs font-semibold"
                                        aria-label={unseen > 0 ? `Me, ${unseen} new replies` : 'Me'}
                                    >
                                        <UserCircle size={18} /> Me
                                        {unseen > 0 && (
                                            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                                                {unseen > 99 ? '99+' : unseen}
                                            </span>
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-4 gap-1 rounded-full border border-border/70 bg-white/95 p-1 shadow-sm" role="tablist">
                            {TABS.map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === t.key}
                                    onClick={() => setTab(t.key)}
                                    className={
                                        tab === t.key
                                            ? 'min-h-[36px] rounded-full bg-primary px-1 py-1.5 text-[11px] font-semibold text-primary-foreground'
                                            : 'min-h-[36px] rounded-full px-1 py-1.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground'
                                    }
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        {tab === 'matches' && (
                            <>
                                <MotwCard onOpenAwards={() => push({ name: 'awards' })} />
                                <MatchList fixtures={fixtures} onOpen={(fixture) => push({ name: 'match', fixture })} />
                            </>
                        )}
                        {tab === 'threads' && <ThreadList onOpen={(threadId) => push({ name: 'thread', source: { threadId }, back: 'Threads' })} onNew={() => push({ name: 'newThread' })} />}
                        {tab === 'calls' && (
                            <div className="space-y-3">
                                {myUserId !== null && (
                                    <button
                                        type="button"
                                        onClick={() => push({ name: 'me' })}
                                        className="min-h-[44px] w-full rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-left text-sm font-semibold text-primary"
                                    >
                                        My Calls
                                    </button>
                                )}
                                <FixturePicker fixtures={callFixtures} onPick={(fixture) => push({ name: 'calls', fixture })} emptyText="No upcoming matches to make a Call on right now." />
                            </div>
                        )}
                        {tab === 'leaderboard' && <Leaderboard onOpenUser={(userId) => push({ name: 'user', userId })} clubs={clubs} />}
                    </div>
                );
        }
    };

    return <SocialFeedbackProvider>{content()}</SocialFeedbackProvider>;
};

// Local testing only: the test-fan switcher. Production builds replace import.meta.env.DEV with false and drop it.
const DevFanSwitcher = import.meta.env.DEV ? lazy(() => import('./DevFanSwitcher')) : null;

/** Fan Zone, remounted (so every list and badge reloads) when the social token changes, on the same screen. */
const FanZoneWithSession = (props: FanZoneProps) => {
    const [version, setVersion] = useState(0);
    useEffect(() => {
        const onChange = () => setVersion((v) => v + 1);
        window.addEventListener(SOCIAL_TOKEN_EVENT, onChange);
        return () => window.removeEventListener(SOCIAL_TOKEN_EVENT, onChange);
    }, []);
    return (
        <>
            <FanZone key={version} {...props} resume={version > 0} />
            {DevFanSwitcher && (
                <Suspense fallback={null}>
                    <DevFanSwitcher />
                </Suspense>
            )}
        </>
    );
};

export default FanZoneWithSession;
