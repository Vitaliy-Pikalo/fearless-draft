import type { Champion } from "@/types/draft";
import { findTeams, GridError, recentSeries, seriesState, type Fetch } from "./client";
import { summarizeDrafts } from "./scouting";
import type { GridSeriesState, GridTeam, OpponentReport } from "./types";

export const MAX_SERIES = 20;

/** Pick the best team match: exact name/short name first, else the first result. */
export function pickTeam(teams: GridTeam[], query: string): GridTeam | undefined {
  const q = query.trim().toLowerCase();
  return (
    teams.find((t) => t.name.toLowerCase() === q || t.nameShortened?.toLowerCase() === q) ?? teams[0]
  );
}

/** Team name → recent series → drafts → report. Series that fail to load are skipped. */
export async function scoutOpponent(
  teamQuery: string,
  opts: { limit: number; apiKey: string; champions: Champion[]; now?: Date; fetchImpl?: Fetch },
): Promise<OpponentReport> {
  const query = teamQuery.trim();
  if (!query) throw new GridError("Enter a team name", 400);
  const limit = Math.min(Math.max(1, Math.floor(opts.limit)), MAX_SERIES);

  const team = pickTeam(await findTeams(query, opts.apiKey, opts.fetchImpl), query);
  if (!team) throw new GridError(`No League of Legends team matching "${query}"`, 404);

  const series = await recentSeries(team.id, limit, opts.apiKey, opts.now, opts.fetchImpl);
  const states = await Promise.all(
    series.map((s) => seriesState(s.id, opts.apiKey, opts.fetchImpl).catch((): GridSeriesState | null => null)),
  );
  const summary = summarizeDrafts(
    states.filter((s): s is GridSeriesState => s !== null),
    team.id,
    opts.champions,
  );
  return { team, series, ...summary };
}
