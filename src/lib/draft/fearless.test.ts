import { describe, expect, it } from "vitest";
import type { ChampionId, FearlessRules, Game, GameNumber, Series } from "@/types/draft";
import { createEmptyDraft } from "./order";
import { buildFearlessPool, canAssign, isChampionAvailable } from "./fearless";

const HARD: FearlessRules = { scope: "series-wide", resetOnDecider: false };

/** Game where blue = c9; `picks`/`bans` fill slots in draft order for each type. */
function game(
  number: GameNumber,
  opts: { picks?: ChampionId[]; bans?: ChampionId[]; status?: Game["status"]; blue?: string } = {},
): Game {
  const blueTeamId = opts.blue ?? "c9";
  const redTeamId = blueTeamId === "c9" ? "tl" : "c9";
  const actions = createEmptyDraft({ blueTeamId, redTeamId });
  const pickSlots = actions.filter((a) => a.type === "pick");
  const banSlots = actions.filter((a) => a.type === "ban");
  (opts.picks ?? []).forEach((c, i) => (pickSlots[i].championId = c));
  (opts.bans ?? []).forEach((c, i) => (banSlots[i].championId = c));
  return { number, blueTeamId, redTeamId, actions, status: opts.status ?? "completed" };
}

function series(games: Game[], rules: FearlessRules = HARD): Series {
  return {
    id: "s1",
    name: "C9 vs TL",
    format: "bo5",
    teams: [
      { id: "c9", name: "Cloud9", shortName: "C9" },
      { id: "tl", name: "Team Liquid", shortName: "TL" },
    ],
    games,
    rules,
    status: "live",
    createdAt: "2026-12-11T00:00:00Z",
    updatedAt: "2026-12-11T00:00:00Z",
  };
}

describe("buildFearlessPool", () => {
  it("is empty for game 1", () => {
    const pool = buildFearlessPool(series([game(1, { picks: ["Ahri"] })]), 1);
    expect(pool.locks).toEqual([]);
  });

  it("locks every pick from earlier games, with who picked it and when", () => {
    // pick order: B R R B B R | R B B R → slot 6 blue(c9), slot 7 red(tl)
    const s = series([game(1, { picks: ["Ahri", "Azir"] }), game(2, { picks: ["Jinx"] })]);
    const pool = buildFearlessPool(s, 3);
    expect(pool.forGame).toBe(3);
    expect(pool.locks).toEqual([
      { championId: "Ahri", pickedBy: "c9", gameNumber: 1 },
      { championId: "Azir", pickedBy: "tl", gameNumber: 1 },
      { championId: "Jinx", pickedBy: "c9", gameNumber: 2 },
    ]);
  });

  it("ignores bans", () => {
    const pool = buildFearlessPool(series([game(1, { bans: ["Yone"] })]), 2);
    expect(pool.locks).toEqual([]);
  });

  it("ignores the target game and later games", () => {
    const s = series([game(1, { picks: ["Ahri"] }), game(2, { picks: ["Azir"] }), game(3, { picks: ["Jinx"] })]);
    expect(buildFearlessPool(s, 2).locks.map((l) => l.championId)).toEqual(["Ahri"]);
  });

  it("counts planned games (coaches plan ahead) but skips not-played games", () => {
    const s = series([
      game(1, { picks: ["Ahri"], status: "planned" }),
      game(2, { picks: ["Azir"], status: "not-played" }),
    ]);
    expect(buildFearlessPool(s, 3).locks.map((l) => l.championId)).toEqual(["Ahri"]);
  });

  it("uses game number, not array position", () => {
    const s = series([game(2, { picks: ["Azir"] }), game(1, { picks: ["Ahri"] })]);
    expect(buildFearlessPool(s, 3).locks.map((l) => l.championId)).toEqual(["Ahri", "Azir"]);
  });

  it("resets for game 5 when resetOnDecider is on", () => {
    const s = series(
      [1, 2, 3, 4].map((n) => game(n as GameNumber, { picks: [`C${n}`] })),
      { scope: "series-wide", resetOnDecider: true },
    );
    expect(buildFearlessPool(s, 5).locks).toEqual([]);
    expect(buildFearlessPool(s, 4).locks).toHaveLength(3);
  });
});

describe("isChampionAvailable", () => {
  const s1 = series([game(1, { picks: ["Ahri"] })]); // c9 picked Ahri

  it("series-wide: locked for both teams", () => {
    const pool = buildFearlessPool(s1, 2);
    expect(isChampionAvailable(pool, "Ahri", "c9")).toBe(false);
    expect(isChampionAvailable(pool, "Ahri", "tl")).toBe(false);
    expect(isChampionAvailable(pool, "Azir", "c9")).toBe(true);
  });

  it("per-team: locked only for the team that picked it", () => {
    const s = series(s1.games, { scope: "per-team", resetOnDecider: false });
    const pool = buildFearlessPool(s, 2);
    expect(isChampionAvailable(pool, "Ahri", "c9")).toBe(false);
    expect(isChampionAvailable(pool, "Ahri", "tl")).toBe(true);
  });
});

describe("canAssign", () => {
  const s = series([game(1, { picks: ["Ahri"] }), game(2, { picks: [], status: "drafting" })]);
  const pool = buildFearlessPool(s, 2);
  const g2 = s.games[1];

  it("accepts an open slot and an available champion", () => {
    expect(canAssign(g2, pool, 6, "Azir")).toEqual({ ok: true });
  });

  it("rejects fearless-locked champions for picks and bans", () => {
    expect(canAssign(g2, pool, 6, "Ahri")).toEqual({ ok: false, reason: "fearless-locked" });
    expect(canAssign(g2, pool, 0, "Ahri")).toEqual({ ok: false, reason: "fearless-locked" });
  });

  it("rejects a champion already picked or banned in this game", () => {
    const g = { ...g2, actions: g2.actions.map((a) => (a.slot === 0 ? { ...a, championId: "Azir" } : a)) };
    expect(canAssign(g, pool, 6, "Azir")).toEqual({ ok: false, reason: "used-this-game" });
  });

  it("allows re-assigning the same champion to the slot it already holds", () => {
    const g = { ...g2, actions: g2.actions.map((a) => (a.slot === 6 ? { ...a, championId: "Azir" } : a)) };
    expect(canAssign(g, pool, 6, "Azir")).toEqual({ ok: true });
  });

  it("rejects a pool built for a different game", () => {
    expect(canAssign(g2, buildFearlessPool(s, 3), 6, "Azir")).toEqual({ ok: false, reason: "pool-mismatch" });
  });
});
