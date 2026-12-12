import type {
  ChampionId,
  DraftAction,
  DraftSlotIndex,
  FearlessRules,
  Game,
  GameNumber,
  IsoDateTime,
  Series,
  SeriesId,
  Team,
  TeamId,
} from "@/types/draft";
import { buildFearlessPool, canAssign, isChampionAvailable, type AssignResult } from "./fearless";
import { createEmptyDraft } from "./order";

export const DEFAULT_RULES: FearlessRules = { scope: "series-wide", resetOnDecider: false };
const WINS_TO_CLINCH = 3;
const GAME_NUMBERS: GameNumber[] = [1, 2, 3, 4, 5];

// ---------- creation ----------

export function createSeries(input: {
  id: SeriesId;
  name: string;
  teams: [Team, Team];
  game1BlueTeamId: TeamId;
  rules?: FearlessRules;
  patch?: string;
  now: IsoDateTime;
}): Series {
  const [a, b] = input.teams;
  if (input.game1BlueTeamId !== a.id && input.game1BlueTeamId !== b.id) {
    throw new Error(`game1BlueTeamId "${input.game1BlueTeamId}" is not one of the series teams`);
  }
  const blue = input.game1BlueTeamId;
  const red = blue === a.id ? b.id : a.id;

  // Games 2–5 start with game 1's sides; the side chooser sets them as the series goes.
  const games: Game[] = GAME_NUMBERS.map((number) => ({
    number,
    blueTeamId: blue,
    redTeamId: red,
    actions: createEmptyDraft({ blueTeamId: blue, redTeamId: red }),
    status: "planned",
  }));

  return {
    id: input.id,
    name: input.name,
    format: "bo5",
    teams: input.teams,
    games,
    rules: input.rules ?? DEFAULT_RULES,
    status: "planning",
    patch: input.patch,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

// ---------- actions ----------

export type SeriesAction =
  | { type: "assign"; game: GameNumber; slot: DraftSlotIndex; championId: ChampionId }
  | { type: "clear"; game: GameNumber; slot: DraftSlotIndex }
  | { type: "setSides"; game: GameNumber; blueTeamId: TeamId; sideChosenBy?: TeamId }
  | { type: "setResult"; game: GameNumber; winnerTeamId: TeamId }
  | { type: "clearResult"; game: GameNumber }
  | { type: "renameTeam"; teamId: TeamId; name: string; shortName: string }
  | { type: "setNote"; game: GameNumber; slot: DraftSlotIndex; note: string }
  | { type: "addAlternative"; game: GameNumber; slot: DraftSlotIndex; championId: ChampionId }
  | { type: "removeAlternative"; game: GameNumber; slot: DraftSlotIndex; championId: ChampionId };

export const MAX_ALTERNATIVES = 3;
export const MAX_NOTE_LENGTH = 280;

export type ActionError =
  | Extract<AssignResult, { ok: false }>["reason"]
  | "unknown-game"
  | "unknown-team"
  | "invalid-name"
  | "already-in-slot"
  | "game-not-played"
  | "draft-not-empty";

export type ActionResult = { ok: true; series: Series } | { ok: false; reason: ActionError };

const fail = (reason: ActionError): ActionResult => ({ ok: false, reason });

/** Pure reducer: returns a new Series, never mutates the input. */
export function applyAction(series: Series, action: SeriesAction, now: IsoDateTime): ActionResult {
  if (action.type === "renameTeam") {
    const name = action.name.trim();
    const shortName = action.shortName.trim();
    if (!series.teams.some((t) => t.id === action.teamId)) return fail("unknown-team");
    if (!name || !shortName) return fail("invalid-name");
    const teams = series.teams.map((t) => (t.id === action.teamId ? { ...t, name, shortName } : t)) as [
      Team,
      Team,
    ];
    return { ok: true, series: { ...series, teams, updatedAt: now } };
  }

  const game = series.games.find((g) => g.number === action.game);
  if (!game) return fail("unknown-game");
  if (game.status === "not-played") return fail("game-not-played");

  const teamIds = series.teams.map((t) => t.id);
  let updated: Game;

  switch (action.type) {
    case "assign": {
      const check = canAssign(game, buildFearlessPool(series, game.number), action.slot, action.championId);
      if (!check.ok) return fail(check.reason);
      updated = updateSlot(withSlot(game, action.slot, action.championId), action.slot, (a) =>
        withAlternatives(a, (a.alternatives ?? []).filter((c) => c !== action.championId)),
      );
      break;
    }
    case "setNote": {
      if (!game.actions.some((a) => a.slot === action.slot)) return fail("unknown-slot");
      const note = action.note.trim().slice(0, MAX_NOTE_LENGTH);
      updated = updateSlot(game, action.slot, (a) => {
        const { note: _old, ...rest } = a;
        void _old;
        return note ? { ...rest, note } : rest;
      });
      break;
    }
    case "addAlternative": {
      const target = game.actions.find((a) => a.slot === action.slot);
      if (!target) return fail("unknown-slot");
      if (target.championId === action.championId) return fail("already-in-slot");
      if (!isChampionAvailable(buildFearlessPool(series, game.number), action.championId, target.teamId)) {
        return fail("fearless-locked");
      }
      const current = target.alternatives ?? [];
      const next = current.includes(action.championId)
        ? current
        : [...current, action.championId].slice(0, MAX_ALTERNATIVES);
      updated = updateSlot(game, action.slot, (a) => withAlternatives(a, next));
      break;
    }
    case "removeAlternative": {
      if (!game.actions.some((a) => a.slot === action.slot)) return fail("unknown-slot");
      updated = updateSlot(game, action.slot, (a) =>
        withAlternatives(a, (a.alternatives ?? []).filter((c) => c !== action.championId)),
      );
      break;
    }
    case "clear": {
      if (!game.actions.some((a) => a.slot === action.slot)) return fail("unknown-slot");
      updated = withSlot(game, action.slot, null);
      break;
    }
    case "setSides": {
      if (!teamIds.includes(action.blueTeamId)) return fail("unknown-team");
      if (action.sideChosenBy !== undefined && !teamIds.includes(action.sideChosenBy)) return fail("unknown-team");
      const red = teamIds.find((id) => id !== action.blueTeamId)!;
      const sidesChange = action.blueTeamId !== game.blueTeamId;
      if (sidesChange && game.actions.some((a) => a.championId !== null)) return fail("draft-not-empty");
      updated = {
        ...game,
        blueTeamId: action.blueTeamId,
        redTeamId: red,
        sideChosenBy: action.sideChosenBy ?? game.sideChosenBy,
        actions: sidesChange ? createEmptyDraft({ blueTeamId: action.blueTeamId, redTeamId: red }) : game.actions,
      };
      break;
    }
    case "setResult": {
      if (!teamIds.includes(action.winnerTeamId)) return fail("unknown-team");
      updated = { ...game, winnerTeamId: action.winnerTeamId, status: "completed" };
      break;
    }
    case "clearResult": {
      const { winnerTeamId: _dropped, ...rest } = game;
      void _dropped;
      updated = { ...rest, status: "planned" };
      break;
    }
  }

  const games = series.games.map((g) => (g.number === updated.number ? updated : g));
  return { ok: true, series: normalize({ ...series, games, updatedAt: now }) };
}

function withSlot(game: Game, slot: DraftSlotIndex, championId: ChampionId | null): Game {
  return updateSlot(game, slot, (a) => ({ ...a, championId }));
}

function updateSlot(game: Game, slot: DraftSlotIndex, fn: (a: DraftAction) => DraftAction): Game {
  return { ...game, actions: game.actions.map((a) => (a.slot === slot ? fn(a) : a)) };
}

/** Sets alternatives, dropping the key entirely when the list is empty. */
function withAlternatives(a: DraftAction, alternatives: ChampionId[]): DraftAction {
  const { alternatives: _old, ...rest } = a;
  void _old;
  return alternatives.length ? { ...rest, alternatives } : rest;
}

/** Recompute game/series status from results: games after the clinching game are not-played. */
function normalize(series: Series): Series {
  const wins: Record<TeamId, number> = {};
  let clinchedAt: GameNumber | undefined;
  for (const g of sortedGames(series)) {
    if (g.status !== "completed" || !g.winnerTeamId) continue;
    wins[g.winnerTeamId] = (wins[g.winnerTeamId] ?? 0) + 1;
    if (wins[g.winnerTeamId] >= WINS_TO_CLINCH) {
      clinchedAt = g.number;
      break;
    }
  }

  const games = series.games.map((g): Game => {
    if (clinchedAt !== undefined && g.number > clinchedAt) {
      return g.status === "not-played" ? g : { ...g, status: "not-played" };
    }
    return g.status === "not-played" ? { ...g, status: "planned" } : g;
  });

  const anyCompleted = games.some((g) => g.status === "completed");
  const status = clinchedAt !== undefined ? "completed" : anyCompleted ? "live" : "planning";
  return { ...series, games, status };
}

// ---------- queries ----------

function sortedGames(series: Series): Game[] {
  return [...series.games].sort((a, b) => a.number - b.number);
}

export function winsByTeam(series: Series): Record<TeamId, number> {
  const wins = Object.fromEntries(series.teams.map((t) => [t.id, 0])) as Record<TeamId, number>;
  for (const g of series.games) {
    if (g.status === "completed" && g.winnerTeamId) wins[g.winnerTeamId] += 1;
  }
  return wins;
}

/** Who picks sides for `gameNumber`: the loser of the previous game, once it has a result. */
export function sideChooserFor(series: Series, gameNumber: GameNumber): TeamId | undefined {
  if (gameNumber === 1) return undefined;
  const prev = series.games.find((g) => g.number === gameNumber - 1);
  if (prev?.status !== "completed" || !prev.winnerTeamId) return undefined;
  return series.teams.find((t) => t.id !== prev.winnerTeamId)?.id;
}

export interface DraftConflict {
  game: GameNumber;
  slot: DraftSlotIndex;
  championId: ChampionId;
  reason: "fearless-locked";
}

/**
 * Champions already placed in a game that earlier games now lock (e.g. the coach planned
 * Ahri for game 3, then put Ahri in game 1). Edits don't auto-clear these; the UI flags them.
 */
export function findConflicts(series: Series): DraftConflict[] {
  return sortedGames(series)
    .filter((g) => g.status !== "not-played")
    .flatMap((g) => {
      const pool = buildFearlessPool(series, g.number);
      return g.actions.flatMap((a): DraftConflict[] => {
        if (a.championId === null) return [];
        const check = canAssign(g, pool, a.slot, a.championId);
        return !check.ok && check.reason === "fearless-locked"
          ? [{ game: g.number, slot: a.slot, championId: a.championId, reason: "fearless-locked" }]
          : [];
      });
    });
}

export interface StaleAlternative {
  game: GameNumber;
  slot: DraftSlotIndex;
  championId: ChampionId;
}

/** Backup picks that an earlier game has since locked (they can no longer be used). */
export function findStaleAlternatives(series: Series): StaleAlternative[] {
  return sortedGames(series)
    .filter((g) => g.status !== "not-played")
    .flatMap((g) => {
      const pool = buildFearlessPool(series, g.number);
      return g.actions.flatMap((a) =>
        (a.alternatives ?? [])
          .filter((c) => !isChampionAvailable(pool, c, a.teamId))
          .map((championId) => ({ game: g.number, slot: a.slot, championId })),
      );
    });
}

// ---------- undo / redo ----------

export interface SeriesHistory {
  past: Series[];
  present: Series;
  future: Series[];
  limit: number;
}

export function createHistory(series: Series, limit = 100): SeriesHistory {
  return { past: [], present: series, future: [], limit };
}

export function pushAction(
  history: SeriesHistory,
  action: SeriesAction,
  now: IsoDateTime,
): { ok: true; history: SeriesHistory } | { ok: false; reason: ActionError; history: SeriesHistory } {
  const r = applyAction(history.present, action, now);
  if (!r.ok) return { ok: false, reason: r.reason, history };
  const past = [...history.past, history.present].slice(-history.limit);
  return { ok: true, history: { ...history, past, present: r.series, future: [] } };
}

export function undo(history: SeriesHistory): SeriesHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    ...history,
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: SeriesHistory): SeriesHistory {
  if (history.future.length === 0) return history;
  const [next, ...rest] = history.future;
  return { ...history, past: [...history.past, history.present], present: next, future: rest };
}
