import type { DraftSlotIndex, GameNumber, Series, Team } from "@/types/draft";
import { MAX_ALTERNATIVES, MAX_NOTE_LENGTH, applyAction, createSeries } from "./draft/series";

type TeamData = [string, string, string];
type SlotData = string | null;
type SlotExtra = [number, string[] | null, string | null];
type GameData = [string, string | null, SlotData[], SlotExtra[], string | null];
type ShareData = [
  1,
  string,
  string,
  [TeamData, TeamData],
  [0 | 1, 0 | 1],
  string | null,
  GameData[],
  string,
];

const GAME_NUMBERS: GameNumber[] = [1, 2, 3, 4, 5];
const SLOTS = 20;
const MAX_CODE_LENGTH = 100_000;

/** Encode only the editable plan data, not the derived Series state. */
export function encodeSeries(series: Series): string {
  const teams = series.teams.map((team) => [team.id, team.name, team.shortName]) as [TeamData, TeamData];
  const games: GameData[] = series.games.map((game) => {
    const champions = Array.from({ length: SLOTS }, (_, slot) =>
      game.actions.find((action) => action.slot === slot)?.championId ?? null,
    );
    const extras: SlotExtra[] = game.actions.flatMap((action) => {
      const alternatives = action.alternatives?.length ? action.alternatives : null;
      const note = action.note || null;
      return alternatives || note ? [[action.slot, alternatives, note]] : [];
    });
    return [game.blueTeamId, game.sideChosenBy ?? null, champions, extras, game.winnerTeamId ?? null];
  });
  const data: ShareData = [
    1,
    series.id,
    series.name,
    teams,
    [series.rules.scope === "per-team" ? 1 : 0, series.rules.resetOnDecider ? 1 : 0],
    series.patch ?? null,
    games,
    "54321",
  ];
  return encodeBase64Url(JSON.stringify(data));
}

/** Decode a shared plan by replaying every edit through the domain reducer. */
export function decodeSeries(code: string, now: string): Series | null {
  try {
    if (typeof code !== "string" || code.length === 0 || code.length > MAX_CODE_LENGTH || !isString(now)) return null;
    if (!/^[A-Za-z0-9_-]+$/.test(code) || code.length % 4 === 1) return null;
    const json = decodeBase64Url(code);
    if (json === null) return null;

    const parsed: unknown = JSON.parse(json);
    if (!isShareData(parsed)) return null;
    const [, id, name, teams, rules, patch, games, gameOrder] = parsed;
    if (new Set(teams.map(([teamId]) => teamId)).size !== 2) return null;
    const teamIds = teams.map(([teamId]) => teamId);
    if (games.some(([blue, chooser]) => !teamIds.includes(blue) || (chooser !== null && !teamIds.includes(chooser)))) {
      return null;
    }
    if (games.some(([, , , , winner]) => winner !== null && !teamIds.includes(winner))) return null;
    if (new Set(gameOrder).size !== 5) return null;

    let series = createSeries({
      id,
      name,
      teams: teams.map(([teamId, teamName, shortName]) => ({
        id: teamId,
        name: teamName,
        shortName,
      })) as [Team, Team],
      game1BlueTeamId: games[0][0],
      rules: { scope: rules[0] === 0 ? "series-wide" : "per-team", resetOnDecider: rules[1] === 1 },
      ...(patch === null ? {} : { patch }),
      now,
    });

    const apply = (action: Parameters<typeof applyAction>[1]): boolean => {
      const result = applyAction(series, action, now);
      if (!result.ok) return false;
      series = result.series;
      return true;
    };

    for (const digit of gameOrder) {
      const gameNumber = Number(digit) as GameNumber;
      const [blueTeamId, sideChosenBy, champions, extras] = games[gameNumber - 1];
      const currentGame = series.games[gameNumber - 1];
      if (
        blueTeamId !== currentGame.blueTeamId ||
        (sideChosenBy !== null && sideChosenBy !== currentGame.sideChosenBy)
      ) {
        if (
          !apply({
            type: "setSides",
            game: gameNumber as GameNumber,
            blueTeamId,
            ...(sideChosenBy === null ? {} : { sideChosenBy }),
          })
        ) {
          return null;
        }
      }

      for (let slot = 0; slot < champions.length; slot += 1) {
        const championId = champions[slot];
        if (championId !== null && !apply({ type: "assign", game: gameNumber as GameNumber, slot: slot as DraftSlotIndex, championId })) {
          return null;
        }
      }
      for (const [slot, alternatives, note] of extras) {
        if (alternatives) {
          for (const championId of alternatives) {
            if (!apply({ type: "addAlternative", game: gameNumber as GameNumber, slot: slot as DraftSlotIndex, championId })) {
              return null;
            }
          }
        }
        if (note !== null && !apply({ type: "setNote", game: gameNumber as GameNumber, slot: slot as DraftSlotIndex, note })) {
          return null;
        }
      }
    }

    for (const gameNumber of GAME_NUMBERS) {
      const winnerTeamId = games[gameNumber - 1][4];
      if (winnerTeamId !== null && !apply({ type: "setResult", game: gameNumber, winnerTeamId })) return null;
    }
    return series;
  } catch {
    return null;
  }
}

function isShareData(value: unknown): value is ShareData {
  if (!Array.isArray(value) || value.length !== 8 || value[0] !== 1) return false;
  const [, id, name, teams, rules, patch, games, gameOrder] = value;
  if (!isString(id) || !isString(name) || !isTeams(teams)) return false;
  if (
    !Array.isArray(rules) || rules.length !== 2 || !isBit(rules[0]) || !isBit(rules[1]) ||
    !(patch === null || isString(patch))
  ) {
    return false;
  }
  if (!Array.isArray(games) || games.length !== 5 || !games.every(isGameData)) return false;
  return typeof gameOrder === "string" && /^[1-5]{5}$/.test(gameOrder);
}

function isTeams(value: unknown): value is [TeamData, TeamData] {
  return Array.isArray(value) && value.length === 2 && value.every(
    (team) => Array.isArray(team) && team.length === 3 && team.every(isString),
  );
}

function isGameData(value: unknown): value is GameData {
  if (!Array.isArray(value) || value.length !== 5) return false;
  const [blue, chooser, champions, extras, winner] = value;
  if (!isString(blue) || !(chooser === null || isString(chooser))) return false;
  if (!Array.isArray(champions) || champions.length !== SLOTS || !champions.every((item) => item === null || isString(item))) {
    return false;
  }
  if (!Array.isArray(extras) || !extras.every(isSlotExtra)) return false;
  if (new Set(extras.map(([slot]) => slot)).size !== extras.length) return false;
  return winner === null || isString(winner);
}

function isSlotExtra(value: unknown): value is SlotExtra {
  if (!Array.isArray(value) || value.length !== 3) return false;
  const [slot, alternatives, note] = value;
  if (!Number.isInteger(slot) || (slot as number) < 0 || (slot as number) >= SLOTS) return false;
  if (
    alternatives !== null &&
    (!Array.isArray(alternatives) || alternatives.length === 0 || alternatives.length > MAX_ALTERNATIVES ||
      !alternatives.every(isString) || new Set(alternatives).size !== alternatives.length)
  ) {
    return false;
  }
  return note === null || (isString(note) && note.length <= MAX_NOTE_LENGTH && note.trim() === note);
}

function isBit(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodeBase64Url(value: string): string | null {
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}