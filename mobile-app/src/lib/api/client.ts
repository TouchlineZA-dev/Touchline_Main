import { AppConfig } from '../config/env';
import { supabase } from '../auth/supabaseClient';
import {
  ApiArticle,
  ApiFixture,
  ApiPlayer,
  ApiTeam,
  FantasyTeam,
  Gameweek,
  LeagueStandings,
  LeagueSummary,
  Me,
  NewsCategory,
  PlayerRankings,
  Season,
  SeasonRef,
  Snapshot,
  Squad,
  SquadRequest,
  TransferQuote,
  TransferReceipt,
  TeamPoints,
} from './types';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions extends RequestInit {
  auth?: boolean;
  baseUrl?: string;
}

class ApiClient {
  private async getAuthToken(): Promise<string | null> {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      return data?.session?.access_token ?? null;
    } catch {
      return null;
    }
  }

  private async request<T>(path: string, { auth = false, baseUrl = AppConfig.apiBaseUrl, ...options }: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };
    if (options.body) headers['Content-Type'] = 'application/json';

    if (auth) {
      const token = await this.getAuthToken();
      if (!token) throw new ApiError('Sign in to continue.', 401);
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AppConfig.requestTimeoutMs);

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, { ...options, headers, signal: controller.signal });
    } catch (e) {
      const aborted = (e as Error)?.name === 'AbortError';
      throw new ApiError(
        aborted ? 'The server took too long to respond.' : `Can't reach the server at ${baseUrl}.`,
        0,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        // ASP.NET returns ProblemDetails ({ title, detail }); the news service returns { error }.
        const body = await response.json();
        message = body?.detail || body?.error?.message || body?.error || body?.title || message;
      } catch {
        // keep generic message
      }
      throw new ApiError(String(message), response.status);
    }

    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }

  // --- Public football endpoints ---
  getCurrentSeason() {
    return this.request<Season>('/seasons/current');
  }

  getTeams() {
    return this.request<{ count: number; teams: ApiTeam[] }>('/teams');
  }

  getPlayers() {
    return this.request<{ season: SeasonRef; count: number; players: ApiPlayer[] }>('/players');
  }

  getFixtures(range: { from?: Date; to?: Date } = {}) {
    const params = new URLSearchParams();
    if (range.from) params.set('from', range.from.toISOString());
    if (range.to) params.set('to', range.to.toISOString());
    const qs = params.toString();
    return this.request<{ season: SeasonRef; count: number; fixtures: ApiFixture[] }>(`/fixtures${qs ? `?${qs}` : ''}`);
  }

  getGameweeks(seasonId?: number) {
    return this.request<{ count: number; gameweeks: Gameweek[] }>(`/gameweeks${seasonId ? `?seasonId=${seasonId}` : ''}`);
  }

  getPlayerRankings() {
    return this.request<PlayerRankings>('/player-rankings');
  }

  // --- News service ---
  getNews(opts: { limit?: number; category?: string } = {}) {
    const params = new URLSearchParams({ page: '1', pageSize: String(opts.limit ?? 20) });
    if (opts.category) params.set('category', opts.category);
    return this.request<{
      articles: Array<{
        id: string; title: string; summary: string; source: { name: string }; url: string;
        publishedAtUtc: string | null; imageUrl: string | null; categories: string[];
        clubs: Array<{ id: number; name: string }>;
      }>;
    }>(`/news?${params}`).then(({ articles }) => ({
      articles: articles.map((article): ApiArticle => ({
        id: article.id,
        title: article.title,
        summary: article.summary,
        source: article.source?.name ?? 'Touchline',
        publishedAt: article.publishedAtUtc ?? '',
        url: article.url,
        imageUrl: article.imageUrl,
        category: article.categories?.[0] ?? 'general',
        teams: article.clubs?.map((club) => club.name) ?? [],
      })),
    }));
  }

  getClubNews(clubId: number) {
    const params = new URLSearchParams({ clubId: String(clubId), page: '1', pageSize: '20' });
    return this.request<{ articles: Array<{
      id: string; title: string; summary: string; source: { name: string }; url: string;
      publishedAtUtc: string | null; imageUrl: string | null; categories: string[];
      clubs: Array<{ id: number; name: string }>;
    }> }>(`/news?${params}`).then(({ articles }) => ({
      articles: articles.map((article) => ({
        id: article.id,
        title: article.title,
        summary: article.summary,
        source: article.source?.name ?? 'Touchline',
        publishedAt: article.publishedAtUtc ?? '',
        url: article.url,
        imageUrl: article.imageUrl,
        category: article.categories?.[0] ?? 'PSL',
        teams: article.clubs?.map((club) => club.name) ?? [],
      })),
    }));
  }

  getNewsCategories() {
    return this.request<{ categories: Array<{ id: string; name: string; count: number }> }>('/news/categories')
      .then(({ categories }) => ({
        categories: categories.map((category): NewsCategory => ({
          id: category.id,
          name: category.name,
          slug: category.id,
        })),
      }));
  }

  // --- Authenticated endpoints ---
  getMe() {
    return this.request<Me>('/me', { auth: true });
  }

  updateMe(payload: { favouriteClubId: number }) {
    return this.request<Me>('/me', { auth: true, method: 'PATCH', body: JSON.stringify(payload) });
  }

  getFantasyTeam() {
    return this.request<FantasyTeam>('/fantasy/team', { auth: true });
  }

  createFantasyTeam(name: string) {
    return this.request<FantasyTeam>('/fantasy/team', { auth: true, method: 'POST', body: JSON.stringify({ name }) });
  }

  getSnapshot() {
    return this.request<Snapshot>('/fantasy/team/snapshot', { auth: true });
  }

  getSquad(gameweek?: number) {
    return this.request<Squad>(`/fantasy/team/squad${gameweek ? `?gameweek=${gameweek}` : ''}`, { auth: true });
  }

  saveSquad(payload: SquadRequest) {
    return this.request<Squad>('/fantasy/team/squad', { auth: true, method: 'PUT', body: JSON.stringify(payload) });
  }

  saveLineup(payload: SquadRequest, version?: number) {
    const headers = version && version > 0 ? { 'If-Match': `"v${version}"` } : undefined;
    return this.request<Squad>('/fantasy/team/lineup', {
      auth: true,
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    });
  }

  previewTransfers(payload: { gameweekId: number; out: number[]; in: number[] }) {
    return this.request<TransferQuote>('/fantasy/team/transfers/preview', {
      auth: true,
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  confirmTransfers(payload: {
    gameweekId: number;
    out: number[];
    in: number[];
    squadVersion: number;
    priceRevision: number;
    quotedAtUtc: string;
    saleProceeds: number;
    purchaseCost: number;
  }, idempotencyKey: string) {
    return this.request<TransferReceipt>('/fantasy/team/transfers/confirm', {
      auth: true,
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload),
    });
  }

  getPoints(gameweek?: number) {
    return this.request<TeamPoints>(`/fantasy/team/points${gameweek ? `?gameweek=${gameweek}` : ''}`, { auth: true });
  }

  activateChip(chip: string, gameweek?: number) {
    return this.request<Squad>('/fantasy/team/chips', { auth: true, method: 'POST', body: JSON.stringify({ chip, gameweek }) });
  }

  getMyLeagues() {
    return this.request<{ leagues: Array<Partial<LeagueSummary> & Pick<LeagueSummary, 'id' | 'name'>> }>('/fantasy/leagues', { auth: true })
      .then(({ leagues }) => leagues.map((league) => ({
        id: league.id,
        name: league.name,
        isOverall: league.isOverall ?? false,
        isOwner: league.isOwner ?? false,
        joinCode: league.joinCode ?? null,
        members: league.members ?? 0,
        myRank: league.myRank ?? null,
        provisional: league.provisional ?? false,
      })));
  }

  createLeague(name: string) {
    return this.request<{ league: LeagueSummary }>('/fantasy/leagues', { auth: true, method: 'POST', body: JSON.stringify({ name }) })
      .then((result) => result.league);
  }

  joinLeague(code: string) {
    return this.request<{ membership: unknown }>('/fantasy/leagues/join', { auth: true, method: 'POST', body: JSON.stringify({ code }) });
  }

  getLeagueStandings(leagueId: string, gameweek?: number) {
    const query = gameweek ? `?gameweek=${gameweek}` : '';
    return this.request<{ gameweek: number | null; standings: Array<Partial<LeagueStandings['rows'][number]> & { teamId?: string | number; teamName: string; rank: number; totalPoints: number; gameweekPoints: number }> }>(`/fantasy/leagues/${encodeURIComponent(leagueId)}/standings${query}`, { auth: true })
      .then(({ gameweek: week, standings }) => ({
        leagueId,
        name: '',
        gameweek: week,
        provisional: false,
        rows: standings.map((row) => ({
          rank: row.rank,
          fantasyTeamId: row.fantasyTeamId ?? row.teamId ?? 0,
          teamName: row.teamName,
          username: row.username ?? '',
          points: gameweek ? row.gameweekPoints : row.totalPoints,
          overallPoints: row.totalPoints,
          provisional: row.provisional ?? false,
        })),
      }));
  }
}

export const api = new ApiClient();
