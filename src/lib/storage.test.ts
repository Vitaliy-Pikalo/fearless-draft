import { describe, expect, it } from "vitest";
import { createSeries } from "@/lib/draft/series";
import { parseStoredSeries, serializeSeries } from "./storage";

const series = createSeries({
  id: "s1",
  name: "C9 vs TL",
  teams: [
    { id: "c9", name: "Cloud9", shortName: "C9" },
    { id: "tl", name: "Team Liquid", shortName: "TL" },
  ],
  game1BlueTeamId: "c9",
  now: "2026-12-11T00:00:00.000Z",
});

describe("storage", () => {
  it("round-trips a series", () => {
    expect(parseStoredSeries(serializeSeries(series))).toEqual(series);
  });

  it("returns null for missing, corrupt, or wrong-version data", () => {
    expect(parseStoredSeries(null)).toBeNull();
    expect(parseStoredSeries("{not json")).toBeNull();
    expect(parseStoredSeries(JSON.stringify({ version: 2, series }))).toBeNull();
    expect(parseStoredSeries(JSON.stringify({ version: 1, series: { ...series, games: [] } }))).toBeNull();
  });
});
