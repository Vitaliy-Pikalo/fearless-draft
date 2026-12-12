/** Subset of GRID Series State / Central Data responses this app reads. */

export interface GridDraftAction {
  id: string;
  /** "pick" | "ban" (GRID returns a string). */
  type: string;
  sequenceNumber: string;
  drafter: { id: string; type: string };
  draftable: { id: string; type: string; name: string };
}

export interface GridGameState {
  sequenceNumber: number;
  finished?: boolean;
  teams: { id: string; name: string; won?: boolean }[];
  draftActions: GridDraftAction[];
}

export interface GridSeriesState {
  id: string;
  finished?: boolean;
  teams: { id: string; name: string; won?: boolean }[];
  games: GridGameState[];
}

export interface GridTeam {
  id: string;
  name: string;
  nameShortened?: string | null;
}

export interface GridSeriesSummary {
  id: string;
  startTimeScheduled: string;
  tournament?: { name: string } | null;
}

/** What the scouting API route returns to the browser. */
export interface OpponentReport {
  team: GridTeam;
  series: GridSeriesSummary[];
  gamesAnalyzed: number;
  picks: ChampionStat[];
  bans: ChampionStat[];
  bannedAgainst: ChampionStat[];
  /** Draftable names that didn't match a Data Dragon champion. */
  unmatched: string[];
}

export interface ChampionStat {
  championId: string;
  name: string;
  count: number;
}
