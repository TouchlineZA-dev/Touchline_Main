/**
 * Client for Fan Zone (touchline-api's social module, /api/v1/social).
 *
 * Hidden unless EXPO_PUBLIC_SOCIAL_ENABLED=true. Uses the same API as the rest of the app (EXPO_PUBLIC_API_BASE_URL)
 * and the signed-in Supabase session's access token.
 * Contract: touchline-api docs/social/endpoints.md, docs/social/live-rooms.md and docs/api/errors.md.
 */
import { AppConfig } from '../config/env';
import { supabase } from '../auth/supabaseClient';

// Dot notation: Expo only inlines EXPO_PUBLIC_ variables read as process.env.EXPO_PUBLIC_X.
export const SOCIAL_ENABLED = process.env.EXPO_PUBLIC_SOCIAL_ENABLED === 'true';

const SOCIAL_BASE_URL = `${AppConfig.apiBaseUrl}/social`;

/** The SignalR hub sits at the API's root (/hubs/live), next to /api/v1. */
export const SOCIAL_HUB_URL = `${AppConfig.apiBaseUrl.replace(/\/api\/v1$/, '')}/hubs/live`;

/**
 * The Supabase session's access token. Local testing only: in a development build, EXPO_PUBLIC_SOCIAL_DEV_TOKEN (a
 * token signed by your local API's secret) is used when there's no session. Release builds never read it.
 */
export async function getSocialToken(): Promise<string | null> {
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) return data.session.access_token;
    } catch {
      // fall through
    }
  }
  if (__DEV__) {
    const dev = process.env.EXPO_PUBLIC_SOCIAL_DEV_TOKEN?.trim();
    if (dev) return dev;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// Errors (RFC 7807 problem details with a stable code)
// ---------------------------------------------------------------------------------------------------------------

/** Language and mute refusals that need a modal: a strike or a mute. */
const MODAL_CODES = new Set(['blocked_content', 'muted']);
/** Refusals shown under the text box, keeping what the fan typed. */
const INLINE_CODES = new Set(['keep_it_clean', 'keep_it_clean_cooldown', 'link_not_allowed']);

export class SocialApiError extends Error {
  constructor(
    public status: number,
    public code: string | null,
    public title: string | null,
    public detail: string | null,
    /** The agreed fan-facing wording, on language, link and mute refusals. */
    public fanMessage: string | null = null,
    public strike = false,
    public mutedUntil: string | null = null,
    public errors: string[] = [],
  ) {
    super(fanMessage || detail || title || `Request failed (${status})`);
    this.name = 'SocialApiError';
  }

  get isModal() {
    return this.code !== null && MODAL_CODES.has(this.code);
  }

  get isInline() {
    return this.code !== null && INLINE_CODES.has(this.code);
  }

  get isRateLimited() {
    return this.code === 'rate_limited' || this.status === 429;
  }

  get needsSignIn() {
    return this.status === 401 || this.code === 'profile_required';
  }
}

export class SignInRequiredError extends Error {
  constructor() {
    super('Sign in to join the conversation.');
    this.name = 'SignInRequiredError';
  }
}

/** Parses a problem-details body (REST) or the JSON a hub refusal carries. */
export function errorFromProblem(status: number, body: unknown): SocialApiError {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v : null);
  return new SocialApiError(
    typeof b.status === 'number' ? b.status : status,
    str(b.code),
    str(b.title),
    str(b.detail),
    str(b.message),
    b.strike === true,
    str(b.mutedUntil),
    Array.isArray(b.errors) ? b.errors.filter((e): e is string => typeof e === 'string') : [],
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Types (touchline-api docs/api/openapi-v1-social.json)
// ---------------------------------------------------------------------------------------------------------------

export interface Author { userId: number; username: string }

export interface Paged<T> { items: T[]; page: number; pageSize: number; hasMore: boolean }

export type ThreadKind = 'match' | 'team' | 'player' | 'open';

export interface Thread {
  id: number;
  kind: string;
  title: string | null;
  fixtureId: number | null;
  teamId: number | null;
  playerId: number | null;
  createdBy: Author | null;
  createdAt: string;
  postCount: number;
  lastPostAt: string | null;
  isHidden: boolean;
  verified: boolean | null;
}

export interface Call {
  id: number;
  postId: number;
  threadId: number;
  fixtureId: number;
  author: Author | null;
  template: string;
  params: Record<string, string>;
  description: string;
  confidence: number;
  reasoning: string | null;
  locksAt: string;
  createdAt: string;
  status: string;
  outcomeDetail: string | null;
  resolvedAt: string | null;
  points: number | null;
  agreeCount: number;
  disagreeCount: number;
  myVote: 'agree' | 'disagree' | null;
  isHidden: boolean;
  verified: boolean | null;
}

export interface Post {
  id: number;
  threadId: number;
  parentId: number | null;
  kind: string;
  body: string | null;
  author: Author | null;
  createdAt: string;
  editedAt: string | null;
  revisionCount: number;
  upvotes: number;
  replyCount: number;
  isHidden: boolean;
  upvotedByMe: boolean | null;
  call: Call | null;
  verified: boolean | null;
}

export interface Revision { revisionNo: number; body: string | null; createdAt: string; isHidden: boolean }

export interface Room {
  id: number;
  fixtureId: number;
  kind: string;
  name: string | null;
  isOwner: boolean;
  isMember: boolean;
  inviteCode: string | null;
  phase: string;
  kickoff: string | null;
  opensAt: string | null;
  closesAt: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  score: { home: number | null; away: number | null; stateId: number | null };
  isHidden: boolean;
}

export interface RoomMessage {
  id: number;
  roomId: number;
  body: string | null;
  author: Author | null;
  createdAt: string;
  isHidden: boolean;
  verified: boolean | null;
}

export interface FeedItem {
  id: number;
  fixtureId: number;
  kind: string;
  minute: number | null;
  extraMinute: number | null;
  text: string;
  createdAt: string;
}

export interface CallTemplate {
  id: string;
  title: string;
  description: string;
  parameters: { name: string; label: string; allowed: string[] }[];
}

export interface LeaderboardRow {
  rank: number;
  userId: number;
  username: string;
  score: number;
  won: number;
  lost: number;
  void: number;
  accuracy: number | null;
  tier: string;
}

export interface PeriodRecord { score: number; won: number; lost: number; void: number; accuracy: number | null; tier: string }

export interface Reputation { userId: number; username: string; season: PeriodRecord; week: PeriodRecord; allTime: PeriodRecord }

export type ReportTarget = 'thread' | 'post' | 'room_message' | 'room';

/** The reasons POST /reports accepts. */
export const REPORT_REASONS: { value: string; label: string }[] = [
  { value: 'abuse', label: 'Abuse or harassment' },
  { value: 'hate', label: 'Hate speech' },
  { value: 'spam', label: 'Spam' },
  { value: 'misinformation', label: 'Misinformation' },
  { value: 'personal_info', label: 'Personal information' },
  { value: 'other', label: 'Something else' },
];

/** How long a post can be edited after it's made (the API refuses later edits with edit_window_closed). */
export const EDIT_WINDOW_MS = 15 * 60_000;

// ---------------------------------------------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------------------------------------------

async function request<T>(path: string, init: RequestInit & { auth?: 'required' | 'optional' } = {}): Promise<T> {
  const { auth, ...options } = init;
  const headers: Record<string, string> = { Accept: 'application/json', ...((options.headers as Record<string, string>) ?? {}) };
  if (options.body) headers['Content-Type'] = 'application/json';

  // Reads send the token when there is one, so the answer is personalised (upvotedByMe, myVote, my rooms).
  if (auth) {
    const token = await getSocialToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    else if (auth === 'required') throw new SignInRequiredError();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AppConfig.requestTimeoutMs);
  let response: Response;
  try {
    response = await fetch(`${SOCIAL_BASE_URL}${path}`, { ...options, headers, signal: controller.signal });
  } catch (e) {
    const aborted = (e as Error)?.name === 'AbortError';
    throw new SocialApiError(0, null, null, aborted ? 'Fan Zone took too long to respond.' : 'Fan Zone can’t be reached right now.');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // not a problem-details body
    }
    throw errorFromProblem(response.status, body);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const json = (body: unknown) => JSON.stringify(body);
const qs = (params: Record<string, string | number | undefined | null>) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
};

/** 404 on health/live means the social module is off on this API (Fan Zone "coming soon"). */
export async function checkSocialAvailability(): Promise<'available' | 'coming_soon' | 'unreachable'> {
  try {
    const response = await fetch(`${SOCIAL_BASE_URL}/health/live`, { headers: { Accept: 'application/json' } });
    if (response.ok) return 'available';
    if (response.status === 404) return 'coming_soon';
    return 'unreachable';
  } catch {
    return 'unreachable';
  }
}

export const socialApi = {
  me: () => request<{ userId: number; username: string; isModerator: boolean }>('/me', { auth: 'required' }),

  threads: (opts: { kind?: ThreadKind; page?: number } = {}) =>
    request<Paged<Thread>>(`/threads${qs({ kind: opts.kind, page: opts.page })}`, { auth: 'optional' }),
  createThread: (title: string, body: string) =>
    request<{ thread: Thread; firstPost: Post }>('/threads', { method: 'POST', body: json({ title, body }), auth: 'required' }),
  thread: (id: number) => request<Thread>(`/threads/${id}`, { auth: 'optional' }),
  fixtureThread: (fixtureId: number) => request<Thread>(`/fixtures/${fixtureId}/thread`, { auth: 'optional' }),
  teamThread: (teamId: number) => request<Thread>(`/teams/${teamId}/thread`, { auth: 'optional' }),
  posts: (threadId: number, sort: 'new' | 'top') => request<Paged<Post>>(`/threads/${threadId}/posts${qs({ sort })}`, { auth: 'optional' }),
  replies: (postId: number) => request<Paged<Post>>(`/posts/${postId}/replies`, { auth: 'optional' }),
  createPost: (threadId: number, body: string, parentId?: number) =>
    request<Post>(`/threads/${threadId}/posts`, { method: 'POST', body: json({ body, parentId: parentId ?? null }), auth: 'required' }),
  editPost: (postId: number, body: string) => request<Post>(`/posts/${postId}`, { method: 'PATCH', body: json({ body }), auth: 'required' }),
  revisions: (postId: number) => request<Revision[]>(`/posts/${postId}/revisions`),
  vote: (postId: number, up: boolean) =>
    request<{ postId: number; upvotes: number; upvotedByMe: boolean }>(`/posts/${postId}/vote`, { method: 'PUT', body: json({ up }), auth: 'required' }),

  rooms: (fixtureId: number) => request<Room[]>(`/fixtures/${fixtureId}/rooms`, { auth: 'optional' }),
  createRoom: (fixtureId: number, name: string) =>
    request<Room>(`/fixtures/${fixtureId}/rooms`, { method: 'POST', body: json({ name }), auth: 'required' }),
  joinRoom: (code: string) => request<Room>('/rooms/join', { method: 'POST', body: json({ code }), auth: 'required' }),
  room: (roomId: number) => request<Room>(`/rooms/${roomId}`, { auth: 'optional' }),
  messages: (roomId: number) => request<RoomMessage[]>(`/rooms/${roomId}/messages`, { auth: 'optional' }),
  sendMessage: (roomId: number, body: string) =>
    request<RoomMessage>(`/rooms/${roomId}/messages`, { method: 'POST', body: json({ body }), auth: 'required' }),
  feed: (roomId: number) => request<FeedItem[]>(`/rooms/${roomId}/feed`, { auth: 'optional' }),

  templates: () => request<CallTemplate[]>('/calls/templates'),
  fixtureCalls: (fixtureId: number, sort: 'new' | 'contrarian') =>
    request<Paged<Call>>(`/fixtures/${fixtureId}/calls${qs({ sort })}`, { auth: 'optional' }),
  userCalls: (userId: number, status?: string) => request<Paged<Call>>(`/users/${userId}/calls${qs({ status })}`, { auth: 'optional' }),
  createCall: (payload: { fixtureId: number; template: string; params: Record<string, string>; confidence: number; reasoning?: string }) =>
    request<Call>('/calls', { method: 'POST', body: json({ ...payload, reasoning: payload.reasoning || null }), auth: 'required' }),
  voteCall: (callId: number, side: 'agree' | 'disagree') =>
    request<Call>(`/calls/${callId}/vote`, { method: 'PUT', body: json({ side }), auth: 'required' }),

  leaderboard: (period: 'season' | 'week') => request<Paged<LeaderboardRow>>(`/leaderboard${qs({ period })}`),
  reputation: (userId: number) => request<Reputation>(`/users/${userId}/reputation`),

  report: (targetType: ReportTarget, targetId: number, reason: string, note?: string) =>
    request<{ id: number; status: string }>('/reports', {
      method: 'POST',
      body: json({ targetType, targetId, reason, note: note || null }),
      auth: 'required',
    }),
};
