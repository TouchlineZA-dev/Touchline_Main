import { useEffect, useMemo, useState } from 'react';

import { ChatsCircle } from '@/components/football/icons';
import { isFinished } from '@/services/touchlineApi';
import type { ApiFixture } from '@/services/touchlineApi';
import { checkSocialAvailability, getSocialToken, socialApi } from '@/services/socialApi';
import { UserCalls, FixtureCalls } from './Calls';
import { Card, Empty, Loading, SocialFeedbackProvider } from './common';
import { roomFixtures } from './format';
import { Leaderboard, UserProfile } from './Leaderboard';
import { FixturePicker, FixtureRooms, RoomScreen } from './Live';
import { BackButton, NewThread, ThreadList, ThreadPage } from './Threads';

/** Where to open Fan Zone from elsewhere in the app ("Discuss" on a match or a team). */
export type FanZoneTarget = { kind: 'fixture'; fixtureId: number } | { kind: 'team'; teamId: number };

type Tab = 'threads' | 'live' | 'calls' | 'leaderboard';

type View =
    | { name: 'home' }
    | { name: 'thread'; source: { threadId: number } | { fixtureId: number } | { teamId: number }; back: string }
    | { name: 'newThread' }
    | { name: 'rooms'; fixture: ApiFixture }
    | { name: 'room'; roomId: number }
    | { name: 'calls'; fixture: ApiFixture }
    | { name: 'myCalls' }
    | { name: 'user'; userId: number };

const TABS: Array<{ key: Tab; label: string }> = [
    { key: 'threads', label: 'Threads' },
    { key: 'live', label: 'Live' },
    { key: 'calls', label: 'Calls' },
    { key: 'leaderboard', label: 'Leaderboard' }
];

export const FanZone = ({
    fixtures,
    target,
    onTargetHandled
}: {
    fixtures: ApiFixture[];
    target: FanZoneTarget | null;
    onTargetHandled: () => void;
}) => {
    const [availability, setAvailability] = useState<'checking' | 'available' | 'coming_soon' | 'unreachable'>('checking');
    const [tab, setTab] = useState<Tab>('threads');
    const [stack, setStack] = useState<View[]>([{ name: 'home' }]);
    const [myUserId, setMyUserId] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        void checkSocialAvailability().then((a) => active && setAvailability(a));
        // Who "me" is to the social API, for Edit on my posts and My Calls. Only with a token.
        void getSocialToken().then((token) => {
            if (token) socialApi.me().then((me) => active && setMyUserId(me.userId)).catch(() => undefined);
        });
        return () => {
            active = false;
        };
    }, []);

    // "Discuss" from a match or team view opens that thread on top of Fan Zone.
    useEffect(() => {
        if (!target) return;
        const source = target.kind === 'fixture' ? { fixtureId: target.fixtureId } : { teamId: target.teamId };
        setStack([{ name: 'home' }, { name: 'thread', source, back: 'Fan Zone' }]);
        onTargetHandled();
    }, [target, onTargetHandled]);

    const push = (view: View) => setStack((current) => [...current, view]);
    const pop = () => setStack((current) => (current.length > 1 ? current.slice(0, -1) : current));
    const view = stack[stack.length - 1];

    const liveFixtures = useMemo(() => roomFixtures(fixtures), [fixtures]);
    const callFixtures = useMemo(() => roomFixtures(fixtures).filter((f) => !isFinished(f)), [fixtures]);

    if (availability === 'checking') return <Loading label="Opening Fan Zone…" />;
    if (availability === 'coming_soon') {
        return (
            <Card className="mx-auto max-w-sm p-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <ChatsCircle size={32} />
                </div>
                <h2 className="mt-4 text-xl font-semibold tracking-tight">Fan Zone is coming soon</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    Threads, match Calls and live chat with other fans are on their way. Check back soon.
                </p>
            </Card>
        );
    }
    if (availability === 'unreachable') {
        return <Empty>Fan Zone can’t be reached right now. Please try again in a moment.</Empty>;
    }

    const content = () => {
        switch (view.name) {
            case 'thread':
                return <ThreadPage source={view.source} onBack={pop} backLabel={view.back} myUserId={myUserId} />;
            case 'newThread':
                return (
                    <NewThread
                        onBack={pop}
                        onCreated={(threadId) => setStack([{ name: 'home' }, { name: 'thread', source: { threadId }, back: 'Threads' }])}
                    />
                );
            case 'rooms':
                return <FixtureRooms fixture={view.fixture} onBack={pop} onOpenRoom={(roomId) => push({ name: 'room', roomId })} />;
            case 'room':
                return <RoomScreen roomId={view.roomId} onBack={pop} />;
            case 'calls':
                return <FixtureCalls fixture={view.fixture} onBack={pop} />;
            case 'user':
                return <UserProfile userId={view.userId} onBack={pop} backLabel="Leaderboard" />;
            case 'myCalls':
                return myUserId === null ? null : (
                    <div className="space-y-3">
                        <BackButton onClick={pop} label="Calls" />
                        <UserCalls userId={myUserId} emptyText="You haven't made any Calls yet." />
                    </div>
                );
            case 'home':
            default:
                return (
                    <div className="space-y-4">
                        <div className="grid grid-cols-4 gap-1 rounded-full border border-border/70 bg-white/95 p-1 shadow-sm">
                            {TABS.map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => setTab(t.key)}
                                    className={
                                        tab === t.key
                                            ? 'rounded-full bg-primary px-1 py-1.5 text-[11px] font-semibold text-primary-foreground'
                                            : 'rounded-full px-1 py-1.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground'
                                    }
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        {tab === 'threads' && (
                            <ThreadList onOpen={(threadId) => push({ name: 'thread', source: { threadId }, back: 'Threads' })} onNew={() => push({ name: 'newThread' })} />
                        )}
                        {tab === 'live' && (
                            <FixturePicker
                                fixtures={liveFixtures}
                                onPick={(fixture) => push({ name: 'rooms', fixture })}
                                emptyText="No matches around right now. Rooms open three hours before kickoff."
                            />
                        )}
                        {tab === 'calls' && (
                            <div className="space-y-3">
                                {myUserId !== null && (
                                    <button
                                        type="button"
                                        onClick={() => push({ name: 'myCalls' })}
                                        className="w-full rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-left text-sm font-semibold text-primary"
                                    >
                                        My Calls
                                    </button>
                                )}
                                <FixturePicker
                                    fixtures={callFixtures}
                                    onPick={(fixture) => push({ name: 'calls', fixture })}
                                    emptyText="No upcoming matches to make a Call on right now."
                                />
                            </div>
                        )}
                        {tab === 'leaderboard' && <Leaderboard onOpenUser={(userId) => push({ name: 'user', userId })} />}
                    </div>
                );
        }
    };

    return <SocialFeedbackProvider>{content()}</SocialFeedbackProvider>;
};

export default FanZone;
