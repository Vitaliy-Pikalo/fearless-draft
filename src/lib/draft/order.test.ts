import { describe, expect, it } from "vitest";
import { DRAFT_ORDER, createEmptyDraft, nextOpenSlot } from "./order";

describe("DRAFT_ORDER", () => {
  it("has 20 slots numbered 0–19", () => {
    expect(DRAFT_ORDER).toHaveLength(20);
    expect(DRAFT_ORDER.map((s) => s.slot)).toEqual([...Array(20).keys()]);
  });

  it("follows the standard tournament draft sequence", () => {
    const seq = DRAFT_ORDER.map((s) => `${s.type[0]}${s.side[0]}`).join(" ");
    expect(seq).toBe(
      // ban1: B R B R B R | pick1: B R R B B R | ban2: R B R B | pick2: R B B R
      "bb br bb br bb br pb pr pr pb pb pr br bb br bb pr pb pb pr",
    );
  });

  it("gives each side 5 bans and 5 picks", () => {
    for (const side of ["blue", "red"] as const) {
      const mine = DRAFT_ORDER.filter((s) => s.side === side);
      expect(mine.filter((s) => s.type === "ban")).toHaveLength(5);
      expect(mine.filter((s) => s.type === "pick")).toHaveLength(5);
    }
  });

  it("labels phases", () => {
    const phases = DRAFT_ORDER.map((s) => s.phase);
    expect(phases.slice(0, 6).every((p) => p === "ban1")).toBe(true);
    expect(phases.slice(6, 12).every((p) => p === "pick1")).toBe(true);
    expect(phases.slice(12, 16).every((p) => p === "ban2")).toBe(true);
    expect(phases.slice(16, 20).every((p) => p === "pick2")).toBe(true);
  });
});

describe("createEmptyDraft", () => {
  it("maps sides to team ids and leaves every slot empty", () => {
    const actions = createEmptyDraft({ blueTeamId: "c9", redTeamId: "tl" });
    expect(actions).toHaveLength(20);
    expect(actions.every((a) => a.championId === null)).toBe(true);
    expect(actions[0]).toMatchObject({ slot: 0, side: "blue", teamId: "c9", type: "ban" });
    expect(actions[7]).toMatchObject({ slot: 7, side: "red", teamId: "tl", type: "pick" });
  });
});

describe("nextOpenSlot", () => {
  it("returns the first unfilled slot, or null when the draft is full", () => {
    const actions = createEmptyDraft({ blueTeamId: "c9", redTeamId: "tl" });
    expect(nextOpenSlot(actions)).toBe(0);
    actions[0].championId = "Ahri";
    actions[1].championId = "Azir";
    expect(nextOpenSlot(actions)).toBe(2);
    actions.forEach((a, i) => (a.championId = `C${i}`));
    expect(nextOpenSlot(actions)).toBeNull();
  });
});
