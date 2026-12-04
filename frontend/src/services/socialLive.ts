/**
 * Live room connection (touchline-api docs/social/live-rooms.md).
 *
 * Signed in: the SignalR hub at /hubs/live, token in the access_token query string (accessTokenFactory), JoinRoom
 * again after every reconnect. Signed out (the hub refuses connections without a token), or when the hub can't be
 * reached: polling the public REST routes for messages and the feed.
 */
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';

import { errorFromProblem, getSocialToken, SocialApiError, SOCIAL_HUB_URL, socialApi } from './socialApi';
import type { FeedItem, Room, RoomMessage } from './socialApi';

export type LiveMode = 'connecting' | 'realtime' | 'polling';

export interface LiveHandlers {
    onSnapshot: (data: { room: Room; messages: RoomMessage[]; feed: FeedItem[] }) => void;
    onMessage: (message: RoomMessage) => void;
    onFeed: (item: FeedItem, score?: Room['score']) => void;
    onMessageHidden: (messageId: number) => void;
    /** The author removed a message (no text is sent). */
    onMessageRemoved?: (messageId: number) => void;
    /** The owner renamed or closed the private room. */
    onRoomUpdated?: (update: { name: string | null; closed: boolean }) => void;
    onRoomHidden: () => void;
    onMode: (mode: LiveMode) => void;
}

const POLL_MS = 5000;

/**
 * A HubException carries "code: explanation", or for language, link and mute refusals the same JSON body REST
 * returns. Both come back as a SocialApiError.
 */
export const hubError = (err: unknown): SocialApiError => {
    const text = err instanceof Error ? err.message : String(err);
    const json = /HubException: (\{.*\})\s*$/s.exec(text);
    if (json) {
        try {
            return errorFromProblem(400, JSON.parse(json[1]));
        } catch {
            // fall through
        }
    }
    const coded = /HubException: (\w+): (.*)$/s.exec(text);
    if (coded) return new SocialApiError(coded[1] === 'rate_limited' ? 429 : 400, coded[1], null, coded[2]);
    return new SocialApiError(0, null, null, 'The live chat connection dropped. Try again.');
};

export class LiveRoomClient {
    private connection: HubConnection | null = null;
    private pollTimer: ReturnType<typeof setInterval> | null = null;
    private stopped = false;
    private lastMessageId = 0;
    private lastFeedId = 0;

    constructor(private roomId: number, private handlers: LiveHandlers) {}

    get mode(): LiveMode {
        if (this.connection?.state === HubConnectionState.Connected) return 'realtime';
        return this.pollTimer ? 'polling' : 'connecting';
    }

    async start() {
        this.handlers.onMode('connecting');
        const token = await getSocialToken();
        if (token) {
            try {
                await this.startHub();
                return;
            } catch {
                await this.stopHub();
            }
        }
        if (!this.stopped) await this.startPolling();
    }

    async stop() {
        this.stopped = true;
        if (this.pollTimer) clearInterval(this.pollTimer);
        this.pollTimer = null;
        await this.stopHub();
    }

    /** Sends over the hub when connected, otherwise over REST. Errors come back as SocialApiError. */
    async send(body: string): Promise<RoomMessage> {
        if (this.connection?.state === HubConnectionState.Connected) {
            try {
                return await this.connection.invoke<RoomMessage>('SendMessage', this.roomId, body);
            } catch (err) {
                throw hubError(err);
            }
        }
        const message = await socialApi.sendMessage(this.roomId, body);
        this.handlers.onMessage(message);
        this.lastMessageId = Math.max(this.lastMessageId, message.id);
        return message;
    }

    private async startHub() {
        const connection = new HubConnectionBuilder()
            .withUrl(SOCIAL_HUB_URL, { accessTokenFactory: async () => (await getSocialToken()) ?? '' })
            .withAutomaticReconnect()
            .configureLogging(LogLevel.Warning)
            .build();
        connection.on('message', (m: RoomMessage) => this.handlers.onMessage(m));
        connection.on('feed', (f: { item: FeedItem; score?: Room['score'] }) => this.handlers.onFeed(f.item, f.score));
        connection.on('message_hidden', (h: { messageId: number }) => this.handlers.onMessageHidden(h.messageId));
        connection.on('room_hidden', () => this.handlers.onRoomHidden());
        connection.on('message_removed', (r: { messageId: number }) => this.handlers.onMessageRemoved?.(r.messageId));
        connection.on('room_updated', (u: { name: string | null; closed: boolean }) => this.handlers.onRoomUpdated?.(u));
        connection.onreconnecting(() => this.handlers.onMode('connecting'));
        // Groups don't survive a new connection: join again and refill any gap from the snapshot.
        connection.onreconnected(() => {
            void this.join().then(() => this.handlers.onMode('realtime')).catch(() => undefined);
        });
        connection.onclose(() => {
            if (!this.stopped) void this.startPolling();
        });
        this.connection = connection;
        await connection.start();
        await this.join();
        this.handlers.onMode('realtime');
    }

    private async join() {
        if (!this.connection) return;
        try {
            const snapshot = await this.connection.invoke<{ room: Room; messages: RoomMessage[]; feed: FeedItem[] }>('JoinRoom', this.roomId);
            this.handlers.onSnapshot(snapshot);
        } catch (err) {
            const error = hubError(err);
            if (error.code === 'room_hidden') this.handlers.onRoomHidden();
            throw error;
        }
    }

    private async stopHub() {
        const connection = this.connection;
        this.connection = null;
        if (connection) {
            try {
                await connection.stop();
            } catch {
                // already closed
            }
        }
    }

    private async startPolling() {
        if (this.pollTimer || this.stopped) return;
        this.handlers.onMode('polling');
        await this.pollOnce(true);
        this.pollTimer = setInterval(() => void this.pollOnce(false), POLL_MS);
    }

    private async pollOnce(first: boolean) {
        try {
            const [room, messages, feed] = await Promise.all([
                socialApi.room(this.roomId),
                socialApi.messages(this.roomId),
                socialApi.feed(this.roomId)
            ]);
            if (this.stopped) return;
            if (room.isHidden) {
                this.handlers.onRoomHidden();
                return;
            }
            if (first) {
                this.handlers.onSnapshot({ room, messages, feed });
            } else {
                // Messages come newest first; deliver the new ones oldest first.
                [...messages].reverse().filter((m) => m.id > this.lastMessageId).forEach((m) => this.handlers.onMessage(m));
                // A moderator may have hidden a message we already show.
                messages.filter((m) => m.isHidden && m.id <= this.lastMessageId).forEach((m) => this.handlers.onMessageHidden(m.id));
                // ...or the author removed one.
                messages.filter((m) => m.removed && m.id <= this.lastMessageId).forEach((m) => this.handlers.onMessageRemoved?.(m.id));
                if (room.closedAt) this.handlers.onRoomUpdated?.({ name: room.name, closed: true });
                feed.filter((f) => f.id > this.lastFeedId).forEach((f) => this.handlers.onFeed(f, room.score));
            }
            this.lastMessageId = Math.max(this.lastMessageId, ...messages.map((m) => m.id), 0);
            this.lastFeedId = Math.max(this.lastFeedId, ...feed.map((f) => f.id), 0);
        } catch {
            // Keep polling; the next pass may succeed.
        }
    }
}
