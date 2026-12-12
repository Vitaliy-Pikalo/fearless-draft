import type { ChampionId, DraftSlotIndex, GameNumber, IsoDateTime, Series, Team } from "@/types/draft";
import { applyAction, createSeries, type SeriesAction } from "./series";

/** A made-up planning example (not real match data) shown to first-time visitors. */
export const EXAMPLE_SERIES_ID = "example-series";

const TEAMS: [Team, Team] = [
  { id: "team-a", name: "Cloud9", shortName: "C9" },
  { id: "team-b", name: "Opponent", shortName: "OPP" },
];

const assign = (game: GameNumber, slot: DraftSlotIndex, championId: ChampionId): SeriesAction => ({
  type: "assign",
  game,
  slot,
  championId,
});

// Game 1, slots 0–19 in tournament order (C9 on blue).
const GAME1: ChampionId[] = [
  "Kalista", "Rell", "Yone", "Skarner", "Corki", "Ambessa", // ban phase 1
  "Orianna", "Viego", "Kaisa", "Rumble", "Rakan", "Nautilus", // pick phase 1
  "Jax", "Renekton", "Leona", "Alistar", // ban phase 2
  "Taliyah", "Xayah", "Sejuani", "Jayce", // pick phase 2
];

const STEPS: SeriesAction[] = [
  // Game 3 planned first, then game 1 spends Jayce: shows a conflict flag in game 3.
  assign(3, 6, "Jayce"),
  { type: "addAlternative", game: 3, slot: 6, championId: "Gnar" },
  { type: "addAlternative", game: 3, slot: 6, championId: "Poppy" },
  { type: "setNote", game: 3, slot: 6, note: "Jayce is now spent in G1 — swap to a backup." },
  ...GAME1.map((c, i) => assign(1, i as DraftSlotIndex, c)),
  // Game 2, partly planned.
  assign(2, 0, "Azir"),
  assign(2, 1, "Ashe"),
  assign(2, 6, "Ahri"),
  { type: "addAlternative", game: 2, slot: 6, championId: "Syndra" },
  { type: "addAlternative", game: 2, slot: 6, championId: "Aurora" },
  { type: "setNote", game: 2, slot: 6, note: "Blind-safe mid. Keep the Azir ban unless they show it in G1." },
];

export function exampleSeries(now: IsoDateTime): Series {
  let series = createSeries({
    id: EXAMPLE_SERIES_ID,
    name: "Example Bo5 plan",
    teams: TEAMS,
    game1BlueTeamId: TEAMS[0].id,
    now,
  });
  for (const step of STEPS) {
    const r = applyAction(series, step, now);
    if (!r.ok) throw new Error(`example step ${JSON.stringify(step)} failed: ${r.reason}`);
    series = r.series;
  }
  return series;
}
