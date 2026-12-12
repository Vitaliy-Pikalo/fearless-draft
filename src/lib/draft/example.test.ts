import { describe, expect, it } from "vitest";
import championData from "../../../data/champions.json";
import { buildFearlessPool } from "./fearless";
import { EXAMPLE_SERIES_ID, exampleSeries } from "./example";
import { findConflicts } from "./series";

const T = "2026-12-12T00:00:00.000Z";
const ids = new Set(championData.champions.map((c) => c.id));

describe("exampleSeries", () => {
  const s = exampleSeries(T);

  it("is a planning-stage Bo5 with no results", () => {
    expect(s.id).toBe(EXAMPLE_SERIES_ID);
    expect(s.status).toBe("planning");
    expect(s.games.every((g) => g.winnerTeamId === undefined)).toBe(true);
  });

  it("uses only champions from data/champions.json", () => {
    const used = s.games.flatMap((g) => g.actions.flatMap((a) => [a.championId, ...(a.alternatives ?? [])]));
    expect(used.filter((c): c is string => c !== null).filter((c) => !ids.has(c))).toEqual([]);
  });

  it("has a full game 1, a partial game 2 with backups and a note", () => {
    expect(s.games[0].actions.every((a) => a.championId)).toBe(true);
    const g2 = s.games[1].actions.find((a) => a.slot === 6)!;
    expect(g2.alternatives?.length).toBeGreaterThan(0);
    expect(g2.note).toBeTruthy();
    expect(buildFearlessPool(s, 2).locks).toHaveLength(10);
  });

  it("shows one deliberate conflict in game 3", () => {
    expect(findConflicts(s)).toEqual([{ game: 3, slot: 6, championId: "Jayce", reason: "fearless-locked" }]);
  });
});
