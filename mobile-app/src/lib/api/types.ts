// Client API interfaces aligned with Touchline.Api (ASP.NET Core 10)
// Source: https://github.com/TouchlineZA-dev/touchline-api.git

export interface ApiPlayer {
  id: number;
  sportmonksPlayerId?: number;
  name: string;
  position: 'GK' | 'DEF' | 'MID' | 'ATT';
  team: string | null;
  teamId?: number | null;
  teamCrest?: string | null;
  price: number;
  rating?: number;
}

export interface ApiFixture {
  id: number;
  sportmonksFixtureId?: number;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: number | null;
  awayTeamId?: number | null;
  homeCrest?: string | null;
  awayCrest?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  kickoff?: string | null;
  status: string;
  stateId?: number | null;
}

export interface ApiStanding {
  position: number;
  team: string;
  teamId?: number;
  crest?: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

export interface ApiArticle {
  title: string;
  url: string;
  imageUrl?: string | null;
  publishedAt?: string | null;
  summary?: string;
  source?: string;
  tag?: string;
}

// --- Fantasy DTOs (Touchline.Api.Models) ---

export interface FantasyPickRequest {
  playerId: number;
  slot: number; // 0..10 starting, 11..14 bench
  isCaptain: boolean;
  isViceCaptain: boolean;
  isBench: boolean;
}

export interface SaveSquadRequest {
  formation: string; // e.g., '4-4-2', '4-3-3'
  picks: FantasyPickRequest[];
}

export interface CreateTeamRequest {
  teamName: string;
}

export interface FantasyTeamSummary {
  id: number;
  name: string;
  budgetRemaining: number;
  totalPoints: number;
  gameweekPoints: number;
}

export interface FantasySquadSnapshot {
  team: FantasyTeamSummary;
  formation: string;
  squad: {
    version: number;
    picks: {
      playerId: number;
      slot: number;
      isCaptain: boolean;
      isViceCaptain: boolean;
      isBench: boolean;
      player: ApiPlayer;
    }[];
  } | null;
  activeChip?: string | null;
  usedChips: string[];
}

export interface ChipRequest {
  chip: 'bench_boost' | 'triple_captain' | 'wildcard';
}

export interface CreateLeagueRequest {
  name: string;
}

export interface JoinLeagueRequest {
  code: string;
}

export interface LeagueSummary {
  id: number | string;
  name: string;
  code?: string;
  rank: number;
  memberCount: number;
  isOwner: boolean;
}

export interface LeagueStandingRow {
  rank: number;
  teamName: string;
  managerName: string;
  totalPoints: number;
  gameweekPoints: number;
}
