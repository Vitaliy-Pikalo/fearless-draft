import { type NextRequest } from "next/server";
import championData from "../../../../../data/champions.json";
import type { ChampionData } from "@/lib/champions";
import { GridError } from "@/lib/grid/client";
import { scoutOpponent } from "@/lib/grid/scout";

/**
 * GET /api/grid/opponent?team=<name>&limit=<1-20>
 * Server-side so GRID_API_KEY never reaches the browser.
 */
export async function GET(request: NextRequest) {
  const apiKey = process.env.GRID_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "GRID_API_KEY is not set. Add it to .env.local and restart the server." },
      { status: 503 },
    );
  }

  const params = request.nextUrl.searchParams;
  const team = params.get("team") ?? "";
  const limit = Number(params.get("limit") ?? 10);

  try {
    const report = await scoutOpponent(team, {
      limit: Number.isFinite(limit) ? limit : 10,
      apiKey,
      champions: (championData as ChampionData).champions,
    });
    return Response.json(report);
  } catch (err) {
    if (err instanceof GridError) {
      const status = err.status === 401 || err.status === 403 ? 502 : err.status;
      return Response.json({ error: err.message }, { status: status >= 400 && status < 600 ? status : 502 });
    }
    console.error("GRID scouting failed", err);
    return Response.json({ error: "Unexpected error while contacting GRID" }, { status: 500 });
  }
}
