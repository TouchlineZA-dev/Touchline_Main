import { AppConfig } from '../config/env';
import { supabase } from '../auth/supabaseClient';
import {
  ApiArticle,
  ApiFixture,
  ApiPlayer,
  ApiStanding,
  ChipRequest,
  CreateLeagueRequest,
  CreateTeamRequest,
  FantasySquadSnapshot,
  FantasyTeamSummary,
  JoinLeagueRequest,
  LeagueStandingRow,
  LeagueSummary,
  SaveSquadRequest,
} from './types';

class ApiClient {
  private baseUrl = AppConfig.apiBaseUrl;

  private async getAuthToken(): Promise<string | null> {
    try {
      const { data } = await supabase.auth.getSession();
      return data?.session?.access_token ?? null;
    } catch {
      return null;
    }
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = await this.getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      let errorMessage = `Request failed (${response.status})`;
      try {
        const errorData = await response.json();
        if (errorData?.detail) errorMessage = errorData.detail;
        else if (errorData?.error) errorMessage = errorData.error;
        else if (errorData?.title) errorMessage = errorData.title;
      } catch {
        // Fallback
      }
      throw new Error(errorMessage);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return response.json() as Promise<T>;
  }

  // --- Public Football Endpoints (/api/v1/...) ---

  async getNews(max = 20): Promise<{ articles: ApiArticle[] }> {
    return this.request<{ articles: ApiArticle[] }>(`/news/headlines?max=${max}`);
  }

  async getPlayers(): Promise<{ season: any; count: number; players: ApiPlayer[] }> {
    return this.request<{ season: any; count: number; players: ApiPlayer[] }>('/players');
  }

  async getFixtures(from?: string, to?: string): Promise<{ season: any; count: number; fixtures: ApiFixture[] }> {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request<{ season: any; count: number; fixtures: ApiFixture[] }>(`/fixtures${query}`);
  }

  async getStandings(): Promise<{ standings: ApiStanding[] }> {
    return this.request<{ standings: ApiStanding[] }>('/standings');
  }

  // --- Authenticated ASP.NET Fantasy Endpoints (/api/v1/fantasy/...) ---

  async getTeam(): Promise<FantasyTeamSummary> {
    return this.request<FantasyTeamSummary>('/fantasy/team');
  }

  async createTeam(payload: CreateTeamRequest): Promise<FantasyTeamSummary> {
    return this.request<FantasyTeamSummary>('/fantasy/team', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getTeamSnapshot(): Promise<FantasySquadSnapshot> {
    return this.request<FantasySquadSnapshot>('/fantasy/team/snapshot');
  }

  async saveSquad(payload: SaveSquadRequest): Promise<any> {
    return this.request('/fantasy/team/squad', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async saveLineup(payload: SaveSquadRequest, ifMatchEtag?: string): Promise<any> {
    const headers: Record<string, string> = {};
    if (ifMatchEtag) headers['If-Match'] = ifMatchEtag;

    return this.request('/fantasy/team/lineup', {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    });
  }

  async activateChip(payload: ChipRequest): Promise<any> {
    return this.request('/fantasy/team/chips', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getMyLeagues(): Promise<LeagueSummary[]> {
    return this.request<LeagueSummary[]>('/fantasy/leagues');
  }

  async createLeague(payload: CreateLeagueRequest): Promise<LeagueSummary> {
    return this.request<LeagueSummary>('/fantasy/leagues', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async joinLeague(payload: JoinLeagueRequest): Promise<any> {
    return this.request('/fantasy/leagues/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getLeagueStandings(leagueId: string | number, gameweek?: number): Promise<{ standings: LeagueStandingRow[] }> {
    const query = gameweek ? `?gameweek=${gameweek}` : '';
    return this.request<{ standings: LeagueStandingRow[] }>(`/fantasy/leagues/${leagueId}/standings${query}`);
  }
}

export const api = new ApiClient();
