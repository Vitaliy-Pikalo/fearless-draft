/**
 * Opponent scouting from the hackathon's official GRID data files
 * (github.com/cloud9esports/stl-hackathon-2026-grid-starter), read from a LOCAL clone.
 *
 * The data is licensed for the hackathon only and must never be committed, bundled or
 * deployed: this module reads it from disk at request time and returns aggregate counts.
 * Picks come from meta/rosters.csv; bans are streamed from each series' event feed.
 */
import type { Champion } from "@/types/draft";
import { parseCsv } from "./csv";
import { buildChampionMatcher } from "./scouting";
import type { ChampionStat, GridSeriesSummary, GridTeam, OpponentReport } from "./types";

export const DEFAULT_DATA_DIR = "../stl-hackathon-2026-grid-starter";
const TITLE = "lol";

export interface LocalDataIO {
  /** Read a text file relative to the data dir (e.g. "meta/teams.csv"); null if missing. */
  readText(relPath: string): Promise<string | null>;
  /** Stream the JSON lines of a series event feed relative to the data dir. */
  readFeedLines(relPath: string): AsyncIterable<string>;
}

type Row = Record<string, string>;

export class LocalDataError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "LocalDataError";
  }
}

const lower = (s: string) => s.trim().toLowerCase();

/** Exact name or alias first, then substring; ties go to the team with more series. */
export function findLocalTeam(teams: Row[], query: string): GridTeam | undefined {
  const q = lower(query);
  if (!q) return undefined;
  const lol = teams.filter((t) => t.title === TITLE);
  const names = (t: Row) => [t.name, ...(t.other_names ? t.other_names.split(";") : [])].map(lower).filter(Boolean);
  const bySeries = (a: Row, b: Row) => Number(b.series_count || 0) - Number(a.series_count || 0);
  const exact = lol.filter((t) => names(t).includes(q)).sort(bySeries)[0];
  const partial = lol.filter((t) => names(t).some((n) => n.includes(q))).sort(bySeries)[0];
  const hit = exact ?? partial;
  return hit ? { id: hit.team_id, name: hit.name } : undefined;
}

export interface TeamGames {
  series: GridSeriesSummary[];
  /** game_id → series_id for the selected series. */
  gameIds: Set<string>;
}

/** The team's most recent `limit` series (by first game start), newest first. */
export function recentTeamGames(games: Row[], seriesIndex: Row[], teamId: string, limit: number): TeamGames {
  const mine = games.filter((g) => g.title === TITLE && (g.team1_id === teamId || g.team2_id === teamId));
  const firstStart = new Map<string, string>();
  for (const g of mine) {
    const prev = firstStart.get(g.series_id);
    if (!prev || g.started_at < prev) firstStart.set(g.series_id, g.started_at);
  }
  const event = new Map(seriesIndex.map((s) => [s.series_id, s.event]));
  const series = [...firstStart.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, limit)
    .map(([id, start]) => ({ id, startTimeScheduled: start, tournament: event.get(id) ? { name: event.get(id)! } : null }));
  const chosen = new Set(series.map((s) => s.id));
  return { series, gameIds: new Set(mine.filter((g) => chosen.has(g.series_id)).map((g) => g.game_id)) };
}

/** Champion names the team played in the given games (one per player per game). */
export function teamPicks(rosters: Row[], teamId: string, gameIds: Set<string>): string[] {
  return rosters
    .filter((r) => r.title === TITLE && r.team_id === teamId && gameIds.has(r.game_id) && r.character_name)
    .map((r) => r.character_name);
}

/** Ban events from one feed: bans by `teamId`, and bans by its opponent. */
export async function feedBans(
  lines: AsyncIterable<string>,
  teamId: string,
): Promise<{ bans: string[]; against: string[]; teamInFeed: boolean }> {
  const bans: string[] = [];
  const against: string[] = [];
  let teamInFeed = false;
  for await (const line of lines) {
    // Cheap pre-filter: most lines are in-game events; JSON-parse only draft lines.
    if (!line.includes("banned-character")) continue;
    let env: { events?: { type: string; actor?: { id?: string }; target?: { state?: { name?: string }; id?: string } }[] };
    try {
      env = JSON.parse(line);
    } catch {
      continue;
    }
    for (const e of env.events ?? []) {
      if (e.type !== "team-banned-character") continue;
      const name = e.target?.state?.name;
      if (!name) continue;
      if (e.actor?.id === teamId) {
        teamInFeed = true;
        bans.push(name);
      } else {
        against.push(name);
      }
    }
  }
  return { bans, against, teamInFeed };
}

function tally(names: string[], champions: Champion[], unmatched: Set<string>): ChampionStat[] {
  const match = buildChampionMatcher(champions);
  const counts = new Map<string, ChampionStat>();
  for (const n of names) {
    const c = match(n);
    if (!c) {
      unmatched.add(n);
      continue;
    }
    const s = counts.get(c.id) ?? { championId: c.id, name: c.name, count: 0 };
    s.count += 1;
    counts.set(c.id, s);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export async function scoutLocal(
  teamQuery: string,
  opts: { limit: number; champions: Champion[]; io: LocalDataIO },
): Promise<OpponentReport> {
  const query = teamQuery.trim();
  if (!query) throw new LocalDataError("Enter a team name", 400);
  const limit = Math.min(Math.max(1, Math.floor(opts.limit)), 20);

  const [teamsCsv, gamesCsv, rostersCsv, seriesCsv] = await Promise.all(
    ["meta/teams.csv", "meta/games.csv", "meta/rosters.csv", "lol/series.csv"].map((p) => opts.io.readText(p)),
  );
  if (!teamsCsv || !gamesCsv || !rostersCsv) {
    throw new LocalDataError("Hackathon data not found (meta/*.csv missing)", 503);
  }

  const team = findLocalTeam(parseCsv(teamsCsv), query);
  if (!team) throw new LocalDataError(`No League of Legends team matching "${query}" in the hackathon data`, 404);

  const seriesIndex = seriesCsv ? parseCsv(seriesCsv) : [];
  const { series, gameIds } = recentTeamGames(parseCsv(gamesCsv), seriesIndex, team.id, limit);
  const picks = teamPicks(parseCsv(rostersCsv), team.id, gameIds);

  const files = new Map(seriesIndex.map((s) => [s.series_id, s.file]));
  const bans: string[] = [];
  const against: string[] = [];
  for (const s of series) {
    const file = files.get(s.id) ?? `lol/events_${s.id}_grid.jsonl.zst`;
    try {
      const r = await feedBans(opts.io.readFeedLines(file), team.id);
      bans.push(...r.bans);
      against.push(...r.against);
    } catch {
      // A missing or unreadable feed only drops that series' bans; picks still count.
    }
  }

  const unmatched = new Set<string>();
  return {
    team,
    series,
    gamesAnalyzed: gameIds.size,
    picks: tally(picks, opts.champions, unmatched),
    bans: tally(bans, opts.champions, unmatched),
    bannedAgainst: tally(against, opts.champions, unmatched),
    unmatched: [...unmatched].sort(),
  };
}
