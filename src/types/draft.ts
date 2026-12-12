/**
 * Core domain types for Fearless Draft Organizer.
 * Types only — no runtime logic lives here.
 */

// ---------- primitives ----------

/** Data Dragon champion id, e.g. "MonkeyKing". Stable across patches. */
export type ChampionId = string;
export type TeamId = string;
export type SeriesId = string;
/** ISO-8601 timestamp. */
export type IsoDateTime = string;

export type Side = "blue" | "red";
export type Role = "top" | "jungle" | "mid" | "bot" | "support";
export type GameNumber = 1 | 2 | 3 | 4 | 5;

export type ChampionTag = "Assassin" | "Fighter" | "Mage" | "Marksman" | "Support" | "Tank";

/** Shape of each entry in data/champions.json. */
export interface Champion {
  id: ChampionId;
  /** Numeric key as string, e.g. "62". Matches champion ids in match/GRID data. */
  key: string;
  name: string;
  tags: ChampionTag[];
}

// ---------- team ----------

export interface Player {
  id: string;
  handle: string;
  role: Role;
}

export interface Team {
  id: TeamId;
  name: string; // "Cloud9"
  shortName: string; // "C9"
  players?: Player[];
}

// ---------- draft ----------

export type DraftActionType = "pick" | "ban";

/** Standard tournament draft: 3 bans each, 3 picks each, 2 bans each, 2 picks each. */
export type DraftPhase = "ban1" | "pick1" | "ban2" | "pick2";

/** 0–19, position in the standard 20-action tournament draft order. */
export type DraftSlotIndex =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19;

export interface DraftAction {
  slot: DraftSlotIndex;
  phase: DraftPhase;
  type: DraftActionType;
  side: Side;
  teamId: TeamId;
  /** null = slot not filled yet, or a skipped ban. */
  championId: ChampionId | null;
  /** Picks only; intended role (planning aid, swaps can happen later). */
  role?: Role;
  /** Coach planning: alternatives considered for this slot, in priority order. */
  alternatives?: ChampionId[];
  note?: string;
}

// ---------- game ----------

export type GameStatus = "planned" | "drafting" | "drafted" | "completed" | "not-played";

export interface Game {
  number: GameNumber;
  blueTeamId: TeamId;
  redTeamId: TeamId;
  /** Team that chose sides (usually the loser of the previous game). */
  sideChosenBy?: TeamId;
  /** Up to 20 entries, ordered by slot. */
  actions: DraftAction[];
  status: GameStatus;
  winnerTeamId?: TeamId;
  /** Patch the game is played on, e.g. "16.24". */
  patch?: string;
}

// ---------- fearless ----------

/**
 * "series-wide": a champion picked by either team is unavailable to both teams
 *   for the rest of the series (pro "hard fearless").
 * "per-team": a champion is unavailable only to the team that picked it.
 */
export type FearlessScope = "series-wide" | "per-team";

export interface FearlessRules {
  scope: FearlessScope;
  /** If true, the pool resets for a deciding final game (some custom formats). */
  resetOnDecider: boolean;
}

/** One champion locked out of the series, and why. */
export interface FearlessLock {
  championId: ChampionId;
  pickedBy: TeamId;
  gameNumber: GameNumber;
}

/** Champions unavailable going into `forGame`. Derived from earlier games' picks. */
export interface FearlessPool {
  forGame: GameNumber;
  rules: FearlessRules;
  locks: FearlessLock[];
}

// ---------- series ----------

export type SeriesStatus = "planning" | "live" | "completed";

export interface Series {
  id: SeriesId;
  name: string; // "LTA North Final — C9 vs TL"
  format: "bo5";
  /** Exactly two teams. */
  teams: [Team, Team];
  /** Games 1–5; later games may stay "planned" or "not-played". */
  games: Game[];
  rules: FearlessRules;
  status: SeriesStatus;
  /** Patch the series is planned on (sets the champion list). */
  patch?: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}
