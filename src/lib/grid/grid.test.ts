import { describe, expect, it, vi } from "vitest";
import type { Champion } from "@/types/draft";
import { CENTRAL_DATA_URL, GridError, gridQuery, SERIES_STATE_URL } from "./client";
import { pickTeam, scoutOpponent } from "./scout";
import { buildChampionMatcher, summarizeDrafts } from "./scouting";
import type { GridDraftAction, GridSeriesState } from "./types";

// Synthetic test data — not real match results.
const CHAMPS: Champion[] = [
  { id: "Azir", key: "268", name: "Azir", tags: ["Mage"] },
  { id: "Kaisa", key: "145", name: "Kai'Sa", tags: ["Marksman"] },
  { id: "MonkeyKing", key: "62", name: "Wukong", tags: ["Fighter"] },
  { id: "Orianna", key: "61", name: "Orianna", tags: ["Mage"] },
];

let seq = 0;
const act = (type: "pick" | "ban", teamId: string, name: string): GridDraftAction => ({
  id: `a${++seq}`,
  type,
  sequenceNumber: String(seq),
  drafter: { id: teamId, type: "team" },
  draftable: { id: `d-${name}`, type: "character", name },
});

const TEAMS = [
  { id: "t1", name: "Test Alpha" },
  { id: "t2", name: "Test Beta" },
];

const STATE: GridSeriesState = {
  id: "s1",
  finished: true,
  teams: TEAMS,
  games: [
    {
      sequenceNumber: 1,
      teams: TEAMS,
      draftActions: [act("ban", "t2", "Azir"), act("ban", "t1", "Orianna"), act("pick", "t1", "Kai'Sa"), act("pick", "t2", "Wukong")],
    },
    {
      sequenceNumber: 2,
      teams: TEAMS,
      draftActions: [act("ban", "t2", "Azir"), act("pick", "t1", "Wukong"), act("pick", "t1", "Mystery Champ")],
    },
    { sequenceNumber: 3, teams: TEAMS, draftActions: [] },
  ],
};

describe("buildChampionMatcher", () => {
  it("matches display names and Data Dragon ids, ignoring punctuation and case", () => {
    const match = buildChampionMatcher(CHAMPS);
    expect(match("Kai'Sa")?.id).toBe("Kaisa");
    expect(match("WUKONG")?.id).toBe("MonkeyKing");
    expect(match("MonkeyKing")?.id).toBe("MonkeyKing");
    expect(match("Nobody")).toBeUndefined();
  });
});

describe("summarizeDrafts", () => {
  it("counts the team's picks, its bans, and bans against it", () => {
    const r = summarizeDrafts([STATE], "t1", CHAMPS);
    expect(r.gamesAnalyzed).toBe(2); // game 3 has no draft data
    expect(r.picks).toEqual([
      { championId: "Kaisa", name: "Kai'Sa", count: 1 },
      { championId: "MonkeyKing", name: "Wukong", count: 1 },
    ]);
    expect(r.bans).toEqual([{ championId: "Orianna", name: "Orianna", count: 1 }]);
    expect(r.bannedAgainst).toEqual([{ championId: "Azir", name: "Azir", count: 2 }]);
    expect(r.unmatched).toEqual(["Mystery Champ"]);
  });

  it("ignores games the team didn't play", () => {
    expect(summarizeDrafts([STATE], "someone-else", CHAMPS).gamesAnalyzed).toBe(0);
  });
});

describe("pickTeam", () => {
  const teams = [
    { id: "1", name: "Cloud9 Academy", nameShortened: "C9A" },
    { id: "2", name: "Cloud9", nameShortened: "C9" },
  ];
  it("prefers an exact name or short-name match", () => {
    expect(pickTeam(teams, "cloud9")?.id).toBe("2");
    expect(pickTeam(teams, "C9A")?.id).toBe("1");
  });
  it("falls back to the first result", () => {
    expect(pickTeam(teams, "cloud")?.id).toBe("1");
    expect(pickTeam([], "x")).toBeUndefined();
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("gridQuery", () => {
  it("POSTs the query with the x-api-key header", async () => {
    const f = vi.fn(async () => jsonResponse({ data: { ok: true } }));
    await expect(gridQuery(CENTRAL_DATA_URL, "query { ok }", { a: 1 }, "KEY", f)).resolves.toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CENTRAL_DATA_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("KEY");
    expect(JSON.parse(init.body as string)).toEqual({ query: "query { ok }", variables: { a: 1 } });
  });

  it("maps auth failures and GraphQL errors to GridError", async () => {
    await expect(gridQuery("u", "q", {}, "K", async () => jsonResponse({}, 401))).rejects.toMatchObject({
      name: "GridError",
      status: 401,
    });
    await expect(
      gridQuery("u", "q", {}, "K", async () => jsonResponse({ errors: [{ message: "bad field" }] })),
    ).rejects.toThrow("bad field");
  });
});

describe("scoutOpponent", () => {
  function fakeGrid() {
    return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const { query, variables } = JSON.parse(init!.body as string);
      if (url === CENTRAL_DATA_URL && query.includes("FindTeams")) {
        return jsonResponse({ data: { teams: { edges: [{ node: { id: "t1", name: "Test Alpha", nameShortened: "TA" } }] } } });
      }
      if (url === CENTRAL_DATA_URL && query.includes("TeamSeries")) {
        expect(variables).toMatchObject({ teamId: "t1", first: 2 });
        return jsonResponse({
          data: {
            allSeries: {
              edges: [
                { node: { id: "s1", startTimeScheduled: "2026-10-01T00:00:00Z", tournament: { name: "Test Cup" } } },
                { node: { id: "s-broken", startTimeScheduled: "2026-09-01T00:00:00Z", tournament: null } },
              ],
            },
          },
        });
      }
      if (url === SERIES_STATE_URL) {
        return variables.id === "s1" ? jsonResponse({ data: { seriesState: STATE } }) : jsonResponse({}, 500);
      }
      throw new Error(`unexpected call ${String(url)}`);
    });
  }

  it("builds a report and skips series that fail to load", async () => {
    const report = await scoutOpponent("test alpha", { limit: 2, apiKey: "K", champions: CHAMPS, fetchImpl: fakeGrid() });
    expect(report.team.id).toBe("t1");
    expect(report.series.map((s) => s.id)).toEqual(["s1", "s-broken"]);
    expect(report.gamesAnalyzed).toBe(2);
    expect(report.bannedAgainst[0]).toMatchObject({ championId: "Azir", count: 2 });
  });

  it("rejects a blank name and reports an unknown team", async () => {
    await expect(scoutOpponent("  ", { limit: 5, apiKey: "K", champions: CHAMPS })).rejects.toMatchObject({ status: 400 });
    const empty = vi.fn(async () => jsonResponse({ data: { teams: { edges: [] } } }));
    await expect(
      scoutOpponent("nobody", { limit: 5, apiKey: "K", champions: CHAMPS, fetchImpl: empty }),
    ).rejects.toBeInstanceOf(GridError);
  });
});
