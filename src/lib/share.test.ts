import { describe, expect, it } from "vitest";
import { exampleSeries } from "@/lib/draft/example";
import { applyAction, createSeries } from "@/lib/draft/series";
import { decodeSeries, encodeSeries } from "./share";

const NOW = "2026-12-11T00:00:00.000Z";

function rewriteGameOrder(code: string, order: string): string {
  const binary = atob(code.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (code.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const payload = JSON.parse(new TextDecoder().decode(bytes)) as unknown[];
  payload[7] = order;
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))));
  return encoded.replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

describe("share plans", () => {
  it("round-trips the example plan", () => {
    const series = exampleSeries(NOW);
    const code = encodeSeries(series);
    const decoded = decodeSeries(code, NOW);

    expect(decoded).toEqual({ ...series, createdAt: NOW, updatedAt: NOW });
    expect(code.length).toBeLessThan(2_000);
  });

  it("returns null for garbage input", () => {
    expect(decodeSeries("not-a-share-code", NOW)).toBeNull();
  });

  it("round-trips side choices and game results", () => {
    const teams = [
      { id: "team-a", name: "Team A", shortName: "A" },
      { id: "team-b", name: "Team B", shortName: "B" },
    ] as const;
    const base = createSeries({
      id: "share-side-result",
      name: "Side and result",
      teams: [teams[0], teams[1]],
      game1BlueTeamId: teams[0].id,
      now: NOW,
    });
    const sideChange = applyAction(base, { type: "setSides", game: 2, blueTeamId: teams[1].id, sideChosenBy: teams[1].id }, NOW);
    expect(sideChange.ok).toBe(true);
    if (!sideChange.ok) return;
    const result = applyAction(sideChange.series, { type: "setResult", game: 1, winnerTeamId: teams[0].id }, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const decoded = decodeSeries(encodeSeries(result.series), NOW);

    expect(decoded?.games[1]).toMatchObject({ blueTeamId: "team-b", redTeamId: "team-a", sideChosenBy: "team-b" });
    expect(decoded?.games[0]).toMatchObject({ status: "completed", winnerTeamId: "team-a" });
  });

  it("returns null when the replay violates a Fearless lock", () => {
    const series = exampleSeries(NOW);
    const games = series.games.map((game) => ({ ...game, actions: [...game.actions] }));
    games[0].actions[6] = { ...games[0].actions[6], championId: "Ahri" };
    games[2].actions[6] = { ...games[2].actions[6], championId: null };
    const code = encodeSeries({ ...series, games });

    expect(decodeSeries(rewriteGameOrder(code, "12345"), NOW)).toBeNull();
  });
});