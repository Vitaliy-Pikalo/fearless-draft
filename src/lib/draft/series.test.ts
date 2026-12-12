import { describe, expect, it } from "vitest";
import type { Series, Team } from "@/types/draft";
import {
  applyAction,
  createHistory,
  createSeries,
  findConflicts,
  findStaleAlternatives,
  pushAction,
  redo,
  sideChooserFor,
  undo,
  winsByTeam,
  type SeriesAction,
} from "./series";

const C9: Team = { id: "c9", name: "Cloud9", shortName: "C9" };
const TL: Team = { id: "tl", name: "Team Liquid", shortName: "TL" };
const T0 = "2026-12-11T00:00:00.000Z";
const T1 = "2026-12-11T01:00:00.000Z";

function fresh(): Series {
  return createSeries({ id: "s1", name: "C9 vs TL", teams: [C9, TL], game1BlueTeamId: "c9", now: T0 });
}

/** Apply and assert success. */
function ok(s: Series, a: SeriesAction): Series {
  const r = applyAction(s, a, T1);
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r.series;
}

describe("createSeries", () => {
  it("creates 5 planned games with empty drafts and hard-fearless defaults", () => {
    const s = fresh();
    expect(s.format).toBe("bo5");
    expect(s.status).toBe("planning");
    expect(s.rules).toEqual({ scope: "series-wide", resetOnDecider: false });
    expect(s.games.map((g) => g.number)).toEqual([1, 2, 3, 4, 5]);
    expect(s.games.every((g) => g.status === "planned" && g.actions.length === 20)).toBe(true);
    expect(s.games[0]).toMatchObject({ blueTeamId: "c9", redTeamId: "tl" });
    expect(s.createdAt).toBe(T0);
  });

  it("rejects a blue team that isn't in the series", () => {
    expect(() =>
      createSeries({ id: "s", name: "x", teams: [C9, TL], game1BlueTeamId: "fly", now: T0 }),
    ).toThrow();
  });
});

describe("assign / clear", () => {
  it("fills a slot and bumps updatedAt without mutating the input", () => {
    const s = fresh();
    const next = ok(s, { type: "assign", game: 1, slot: 6, championId: "Ahri" });
    expect(next.games[0].actions[6].championId).toBe("Ahri");
    expect(next.updatedAt).toBe(T1);
    expect(s.games[0].actions[6].championId).toBeNull();
  });

  it("enforces fearless locks from earlier games", () => {
    const s = ok(fresh(), { type: "assign", game: 1, slot: 6, championId: "Ahri" });
    expect(applyAction(s, { type: "assign", game: 2, slot: 6, championId: "Ahri" }, T1)).toEqual({
      ok: false,
      reason: "fearless-locked",
    });
  });

  it("rejects duplicates inside a game", () => {
    const s = ok(fresh(), { type: "assign", game: 1, slot: 0, championId: "Ahri" });
    expect(applyAction(s, { type: "assign", game: 1, slot: 6, championId: "Ahri" }, T1)).toMatchObject({
      ok: false,
      reason: "used-this-game",
    });
  });

  it("clears a slot", () => {
    let s = ok(fresh(), { type: "assign", game: 1, slot: 6, championId: "Ahri" });
    s = ok(s, { type: "clear", game: 1, slot: 6 });
    expect(s.games[0].actions[6].championId).toBeNull();
  });

  it("rejects edits to a not-played game", () => {
    let s = fresh();
    for (const g of [1, 2, 3] as const) s = ok(s, { type: "setResult", game: g, winnerTeamId: "c9" });
    expect(applyAction(s, { type: "assign", game: 4, slot: 0, championId: "Ahri" }, T1)).toEqual({
      ok: false,
      reason: "game-not-played",
    });
  });
});

describe("setSides", () => {
  it("swaps sides on an empty draft and records who chose", () => {
    const s = ok(fresh(), { type: "setSides", game: 2, blueTeamId: "tl", sideChosenBy: "tl" });
    const g2 = s.games[1];
    expect(g2).toMatchObject({ blueTeamId: "tl", redTeamId: "c9", sideChosenBy: "tl" });
    expect(g2.actions[0]).toMatchObject({ side: "blue", teamId: "tl" });
  });

  it("refuses to swap sides once champions are drafted", () => {
    const s = ok(fresh(), { type: "assign", game: 1, slot: 0, championId: "Ahri" });
    expect(applyAction(s, { type: "setSides", game: 1, blueTeamId: "tl" }, T1)).toEqual({
      ok: false,
      reason: "draft-not-empty",
    });
  });

  it("rejects an unknown team", () => {
    expect(applyAction(fresh(), { type: "setSides", game: 1, blueTeamId: "fly" }, T1)).toEqual({
      ok: false,
      reason: "unknown-team",
    });
  });
});

describe("results", () => {
  it("tracks wins and series status", () => {
    let s = ok(fresh(), { type: "setResult", game: 1, winnerTeamId: "c9" });
    expect(s.status).toBe("live");
    expect(s.games[0].status).toBe("completed");
    s = ok(s, { type: "setResult", game: 2, winnerTeamId: "tl" });
    expect(winsByTeam(s)).toEqual({ c9: 1, tl: 1 });
  });

  it("ends the series at 3 wins and marks later games not-played", () => {
    let s = fresh();
    for (const g of [1, 2, 3] as const) s = ok(s, { type: "setResult", game: g, winnerTeamId: "c9" });
    expect(s.status).toBe("completed");
    expect(s.games.map((g) => g.status)).toEqual(["completed", "completed", "completed", "not-played", "not-played"]);
  });

  it("rejects a result for a game after the series is decided", () => {
    let s = fresh();
    for (const g of [1, 2, 3] as const) s = ok(s, { type: "setResult", game: g, winnerTeamId: "c9" });
    expect(applyAction(s, { type: "setResult", game: 4, winnerTeamId: "tl" }, T1)).toEqual({
      ok: false,
      reason: "game-not-played",
    });
  });

  it("clearing a result reopens later games", () => {
    let s = fresh();
    for (const g of [1, 2, 3] as const) s = ok(s, { type: "setResult", game: g, winnerTeamId: "c9" });
    s = ok(s, { type: "clearResult", game: 3 });
    expect(s.status).toBe("live");
    expect(s.games.map((g) => g.status)).toEqual(["completed", "completed", "planned", "planned", "planned"]);
  });
});

describe("planning: notes and alternatives", () => {
  it("sets and clears a slot note (trimmed; empty removes it)", () => {
    let s = ok(fresh(), { type: "setNote", game: 1, slot: 6, note: "  flex pick, hide role  " });
    expect(s.games[0].actions[6].note).toBe("flex pick, hide role");
    s = ok(s, { type: "setNote", game: 1, slot: 6, note: "   " });
    expect(s.games[0].actions[6]).not.toHaveProperty("note");
  });

  it("caps note length", () => {
    const s = ok(fresh(), { type: "setNote", game: 1, slot: 6, note: "x".repeat(500) });
    expect(s.games[0].actions[6].note).toHaveLength(280);
  });

  it("adds alternatives in priority order, without duplicates, max 3", () => {
    let s = fresh();
    for (const c of ["Azir", "Orianna", "Azir", "Taliyah", "Syndra"]) {
      s = ok(s, { type: "addAlternative", game: 1, slot: 6, championId: c });
    }
    expect(s.games[0].actions[6].alternatives).toEqual(["Azir", "Orianna", "Taliyah"]);
  });

  it("rejects an alternative that is fearless-locked for that team", () => {
    const s = ok(fresh(), { type: "assign", game: 1, slot: 6, championId: "Azir" });
    expect(applyAction(s, { type: "addAlternative", game: 2, slot: 6, championId: "Azir" }, T1)).toEqual({
      ok: false,
      reason: "fearless-locked",
    });
  });

  it("rejects the slot's own champion as its alternative", () => {
    const s = ok(fresh(), { type: "assign", game: 1, slot: 6, championId: "Azir" });
    expect(applyAction(s, { type: "addAlternative", game: 1, slot: 6, championId: "Azir" }, T1)).toEqual({
      ok: false,
      reason: "already-in-slot",
    });
  });

  it("removes an alternative", () => {
    let s = ok(fresh(), { type: "addAlternative", game: 1, slot: 6, championId: "Azir" });
    s = ok(s, { type: "addAlternative", game: 1, slot: 6, championId: "Orianna" });
    s = ok(s, { type: "removeAlternative", game: 1, slot: 6, championId: "Azir" });
    expect(s.games[0].actions[6].alternatives).toEqual(["Orianna"]);
    s = ok(s, { type: "removeAlternative", game: 1, slot: 6, championId: "Orianna" });
    expect(s.games[0].actions[6]).not.toHaveProperty("alternatives");
  });

  it("assigning a champion drops it from that slot's alternatives", () => {
    let s = ok(fresh(), { type: "addAlternative", game: 1, slot: 6, championId: "Azir" });
    s = ok(s, { type: "addAlternative", game: 1, slot: 6, championId: "Orianna" });
    s = ok(s, { type: "assign", game: 1, slot: 6, championId: "Azir" });
    expect(s.games[0].actions[6]).toMatchObject({ championId: "Azir", alternatives: ["Orianna"] });
  });
});

describe("findStaleAlternatives", () => {
  it("flags backups that an earlier game now locks", () => {
    let s = ok(fresh(), { type: "addAlternative", game: 3, slot: 6, championId: "Azir" });
    s = ok(s, { type: "assign", game: 1, slot: 7, championId: "Azir" });
    expect(findStaleAlternatives(s)).toEqual([{ game: 3, slot: 6, championId: "Azir" }]);
  });
});

describe("renameTeam", () => {
  it("renames a team and keeps its id", () => {
    const r = applyAction(fresh(), { type: "renameTeam", teamId: "tl", name: "FlyQuest", shortName: "FLY" }, T1);
    expect(r.ok && r.series.teams[1]).toEqual({ id: "tl", name: "FlyQuest", shortName: "FLY" });
  });

  it("rejects an unknown team or blank names", () => {
    expect(applyAction(fresh(), { type: "renameTeam", teamId: "x", name: "A", shortName: "A" }, T1)).toEqual({
      ok: false,
      reason: "unknown-team",
    });
    expect(applyAction(fresh(), { type: "renameTeam", teamId: "tl", name: " ", shortName: "A" }, T1)).toEqual({
      ok: false,
      reason: "invalid-name",
    });
  });
});

describe("sideChooserFor", () => {
  it("is the loser of the previous game, undefined for game 1 or an unfinished previous game", () => {
    const s = ok(fresh(), { type: "setResult", game: 1, winnerTeamId: "c9" });
    expect(sideChooserFor(s, 1)).toBeUndefined();
    expect(sideChooserFor(s, 2)).toBe("tl");
    expect(sideChooserFor(s, 3)).toBeUndefined();
  });
});

describe("findConflicts", () => {
  it("flags a later-game champion that an earlier edit has now locked", () => {
    let s = ok(fresh(), { type: "assign", game: 3, slot: 6, championId: "Ahri" });
    s = ok(s, { type: "assign", game: 1, slot: 7, championId: "Ahri" }); // allowed: game 1 doesn't see game 3
    expect(findConflicts(s)).toEqual([{ game: 3, slot: 6, championId: "Ahri", reason: "fearless-locked" }]);
  });

  it("is empty for a clean series", () => {
    expect(findConflicts(fresh())).toEqual([]);
  });
});

describe("history", () => {
  it("undoes and redoes, and a new action clears redo", () => {
    let h = createHistory(fresh());
    h = pushAction(h, { type: "assign", game: 1, slot: 0, championId: "Ahri" }, T1).history;
    h = pushAction(h, { type: "assign", game: 1, slot: 1, championId: "Azir" }, T1).history;
    h = undo(h);
    expect(h.present.games[0].actions[1].championId).toBeNull();
    h = redo(h);
    expect(h.present.games[0].actions[1].championId).toBe("Azir");
    h = undo(h);
    h = pushAction(h, { type: "assign", game: 1, slot: 1, championId: "Jinx" }, T1).history;
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
  });

  it("leaves history untouched on a rejected action", () => {
    const h = createHistory(fresh());
    const r = pushAction(h, { type: "setSides", game: 1, blueTeamId: "fly" }, T1);
    expect(r.ok).toBe(false);
    expect(r.history).toBe(h);
  });

  it("caps history length", () => {
    let h = createHistory(fresh(), 2);
    for (const slot of [0, 1, 2] as const) {
      h = pushAction(h, { type: "assign", game: 1, slot, championId: `C${slot}` }, T1).history;
    }
    expect(h.past).toHaveLength(2);
  });
});
