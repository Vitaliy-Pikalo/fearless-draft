import { type NextRequest } from "next/server";
import championData from "../../../../../data/champions.json";
import type { ChampionData } from "@/lib/champions";
import { GridError } from "@/lib/grid/client";
import { LocalDataError, scoutLocal } from "@/lib/grid/localData";
import { hasLocalData, nodeDataIO, resolveDataDir } from "@/lib/grid/localDataNode";
import { scoutOpponent } from "@/lib/grid/scout";

/**
 * GET /api/grid/opponent?team=<name>&limit=<1-20>
 *
 * Source, in order:
 * 1. A local clone of the hackathon's GRID data repo (STL_DATA_DIR, default
 *    ../stl-hackathon-2026-grid-starter). Read on the server; never bundled or deployed.
 * 2. The GRID Open Access API, when GRID_API_KEY is set.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const team = params.get("team") ?? "";
  const rawLimit = Number(params.get("limit") ?? 10);
  const limit = Number.isFinite(rawLimit) ? rawLimit : 10;
  const champions = (championData as ChampionData).champions;

  try {
    const dataDir = resolveDataDir();
    if (hasLocalData(dataDir)) {
      const report = await scoutLocal(team, { limit, champions, io: nodeDataIO(dataDir) });
      return Response.json({ ...report, source: "local" });
    }

    const apiKey = process.env.GRID_API_KEY;
    if (apiKey) {
      const report = await scoutOpponent(team, { limit, apiKey, champions });
      return Response.json({ ...report, source: "api" });
    }

    return Response.json(
      {
        error:
          "Scouting runs on a local copy of the hackathon's GRID data. Clone github.com/cloud9esports/stl-hackathon-2026-grid-starter next to this project (see README), or set GRID_API_KEY.",
      },
      { status: 503 },
    );
  } catch (err) {
    if (err instanceof LocalDataError || err instanceof GridError) {
      const status = err.status === 401 || err.status === 403 ? 502 : err.status;
      return Response.json({ error: err.message }, { status: status >= 400 && status < 600 ? status : 502 });
    }
    console.error("Scouting failed", err);
    return Response.json({ error: "Unexpected error while scouting" }, { status: 500 });
  }
}
