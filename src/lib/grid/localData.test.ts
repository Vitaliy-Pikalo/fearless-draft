import { describe, expect, it } from "vitest";
import type { Champion } from "@/types/draft";
import { parseCsv } from "./csv";
import { feedBans, findLocalTeam, recentTeamGames, scoutLocal, type LocalDataIO } from "./localData";

// Synthetic test data in the same column layout as the hackathon files. Not real match data.

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, embedded commas/newlines, CRLF and a BOM", () => {
    const rows = parseCsv('﻿a,b,c\r\n1,"x, y","he said ""hi"""\r\n2,"line1\nline2",\r\n');
    expect(rows).toEqual([
      { a: "1", b: "x, y", c: 'he said "hi"' },
      { a: "2", b: "line1\nline2", c: "" },
    ]);
  });
  it("returns [] for empty input", () => {
    expect(parseCsv("")).toEqual([]);
  });
});

const TEAMS = parseCsv(
  [
    "title,team_id,name,other_names,series_count",
    "lol,10,Test Alpha,TA;Alpha Esports,30",
    "lol,11,Test Alpha Academy,,5",
    "lol,12,Test Beta,,25",
    "val,99,Test Alpha,,40",
  ].join("\n"),
);

describe("findLocalTeam", () => {
  it("prefers exact names and aliases, LoL only", () => {
    expect(findLocalTeam(TEAMS, "test alpha")).toEqual({ id: "10", name: "Test Alpha" });
    expect(findLocalTeam(TEAMS, "alpha esports")?.id).toBe("10");
  });
  it("falls back to substring, choosing the team with more series", () => {
    expect(findLocalTeam(TEAMS, "alpha")?.id).toBe("10");
    expect(findLocalTeam(TEAMS, "academy")?.id).toBe("11");
    expect(findLocalTeam(TEAMS, "nobody")).toBeUndefined();
  });
});

const GAMES = parseCsv(
  [
    "title,series_id,game_id,game_number,started_at,team1_id,team2_id",
    "lol,s1,g1,1,2026-01-01T10:00:00Z,10,12",
    "lol,s1,g2,2,2026-01-01T11:00:00Z,12,10",
    "lol,s2,g3,1,2026-02-01T10:00:00Z,10,11",
    "lol,s3,g4,1,2026-03-01T10:00:00Z,11,12",
  ].join("\n"),
);
const SERIES = parseCsv(["series_id,event,file", "s1,Test Cup,lol/events_s1_grid.jsonl.zst", "s2,Test League,lol/events_s2_grid.jsonl.zst"].join("\n"));

describe("recentTeamGames", () => {
  it("returns the team's latest series first and their game ids", () => {
    const r = recentTeamGames(GAMES, SERIES, "10", 5);
    expect(r.series.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(r.series[0].tournament?.name).toBe("Test League");
    expect([...r.gameIds].sort()).toEqual(["g1", "g2", "g3"]);
  });
  it("respects the limit", () => {
    const r = recentTeamGames(GAMES, SERIES, "10", 1);
    expect(r.series.map((s) => s.id)).toEqual(["s2"]);
    expect([...r.gameIds]).toEqual(["g3"]);
  });
});

const ban = (team: string, name: string) =>
  JSON.stringify({ events: [{ type: "team-banned-character", actor: { type: "team", id: team }, target: { type: "character", state: { name } } }] });

async function* lines(xs: string[]) {
  for (const x of xs) yield x;
}

describe("feedBans", () => {
  it("splits bans by the team and by its opponent, skipping other events", async () => {
    const r = await feedBans(
      lines([ban("10", "Azir"), '{"events":[{"type":"team-picked-character"}]}', ban("12", "Kai'Sa"), "not json banned-character", ban("10", "Wukong")]),
      "10",
    );
    expect(r).toEqual({ bans: ["Azir", "Wukong"], against: ["Kai'Sa"], teamInFeed: true });
  });
});

const CHAMPS: Champion[] = [
  { id: "Azir", key: "268", name: "Azir", tags: ["Mage"] },
  { id: "Kaisa", key: "145", name: "Kai'Sa", tags: ["Marksman"] },
  { id: "KSante", key: "897", name: "K'Sante", tags: ["Tank"] },
  { id: "MonkeyKing", key: "62", name: "Wukong", tags: ["Fighter"] },
];

describe("scoutLocal", () => {
  const files: Record<string, string> = {
    "meta/teams.csv": "title,team_id,name,other_names,series_count\nlol,10,Test Alpha,,30\nlol,12,Test Beta,,25\n",
    "meta/games.csv": "title,series_id,game_id,game_number,started_at,team1_id,team2_id\nlol,s1,g1,1,2026-01-01T10:00:00Z,10,12\n",
    "meta/rosters.csv":
      "title,series_id,game_id,team_id,character_name\nlol,s1,g1,10,K'Sante\nlol,s1,g1,10,Azir\nlol,s1,g1,12,Kai'Sa\nlol,s1,g1,10,Brand New Champ\n",
    "lol/series.csv": "series_id,event,file\ns1,Test Cup,lol/events_s1_grid.jsonl.zst\n",
  };
  const io: LocalDataIO = {
    readText: async (p) => files[p] ?? null,
    readFeedLines: (p) => {
      if (p !== "lol/events_s1_grid.jsonl.zst") throw new Error("missing");
      return lines([ban("10", "Wukong"), ban("12", "Azir"), ban("12", "Azir")]);
    },
  };

  it("builds a report from rosters (picks) and feeds (bans)", async () => {
    const r = await scoutLocal("test alpha", { limit: 10, champions: CHAMPS, io });
    expect(r.team).toEqual({ id: "10", name: "Test Alpha" });
    expect(r.gamesAnalyzed).toBe(1);
    expect(r.picks.map((p) => p.championId)).toEqual(["Azir", "KSante"]);
    expect(r.bans).toEqual([{ championId: "MonkeyKing", name: "Wukong", count: 1 }]);
    expect(r.bannedAgainst).toEqual([{ championId: "Azir", name: "Azir", count: 2 }]);
    expect(r.unmatched).toEqual(["Brand New Champ"]);
  });

  it("errors clearly when data or the team is missing", async () => {
    await expect(scoutLocal("x", { limit: 5, champions: CHAMPS, io: { ...io, readText: async () => null } })).rejects.toMatchObject({ status: 503 });
    await expect(scoutLocal("nobody", { limit: 5, champions: CHAMPS, io })).rejects.toMatchObject({ status: 404 });
    await expect(scoutLocal(" ", { limit: 5, champions: CHAMPS, io })).rejects.toMatchObject({ status: 400 });
  });
});
