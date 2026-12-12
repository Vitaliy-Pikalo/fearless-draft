import type { GridSeriesState, GridSeriesSummary, GridTeam } from "./types";

// Riot Games Open Access / GRID endpoints (auth: x-api-key header).
export const CENTRAL_DATA_URL = "https://api-op.grid.gg/central-data/graphql";
export const SERIES_STATE_URL = "https://api-op.grid.gg/live-data-feed/series-state/graphql";
/** GRID title id for League of Legends. */
export const LOL_TITLE_ID = "3";

export class GridError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GridError";
  }
}

export type Fetch = typeof fetch;

export async function gridQuery<T>(
  url: string,
  query: string,
  variables: Record<string, unknown>,
  apiKey: string,
  fetchImpl: Fetch = fetch,
): Promise<T> {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new GridError("GRID rejected the API key", res.status);
  if (!res.ok) throw new GridError(`GRID request failed (${res.status})`, res.status);
  const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length) throw new GridError(`GRID error: ${body.errors[0].message}`, 502);
  if (!body.data) throw new GridError("GRID returned no data", 502);
  return body.data;
}

const TEAMS_QUERY = /* GraphQL */ `
  query FindTeams($name: String!) {
    teams(filter: { name: { contains: $name }, titleId: "${LOL_TITLE_ID}" }, first: 5) {
      edges { node { id name nameShortened } }
    }
  }
`;

const SERIES_QUERY = /* GraphQL */ `
  query TeamSeries($teamId: ID!, $first: Int!, $before: String!) {
    allSeries(
      filter: {
        titleIds: { in: ["${LOL_TITLE_ID}"] }
        teamIds: { in: [$teamId] }
        startTimeScheduled: { lte: $before }
      }
      orderBy: StartTimeScheduled
      orderDirection: DESC
      first: $first
    ) {
      edges { node { id startTimeScheduled tournament { name } } }
    }
  }
`;

const SERIES_STATE_QUERY = /* GraphQL */ `
  query SeriesDraft($id: ID!) {
    seriesState(id: $id) {
      id
      finished
      teams { id name won }
      games {
        sequenceNumber
        finished
        teams { id name won }
        draftActions {
          id
          type
          sequenceNumber
          drafter { id type }
          draftable { id type name }
        }
      }
    }
  }
`;

export async function findTeams(name: string, apiKey: string, fetchImpl?: Fetch): Promise<GridTeam[]> {
  const data = await gridQuery<{ teams: { edges: { node: GridTeam }[] } }>(
    CENTRAL_DATA_URL,
    TEAMS_QUERY,
    { name },
    apiKey,
    fetchImpl,
  );
  return data.teams.edges.map((e) => e.node);
}

export async function recentSeries(
  teamId: string,
  limit: number,
  apiKey: string,
  now: Date = new Date(),
  fetchImpl?: Fetch,
): Promise<GridSeriesSummary[]> {
  const data = await gridQuery<{ allSeries: { edges: { node: GridSeriesSummary }[] } }>(
    CENTRAL_DATA_URL,
    SERIES_QUERY,
    { teamId, first: limit, before: now.toISOString() },
    apiKey,
    fetchImpl,
  );
  return data.allSeries.edges.map((e) => e.node);
}

export async function seriesState(id: string, apiKey: string, fetchImpl?: Fetch): Promise<GridSeriesState | null> {
  const data = await gridQuery<{ seriesState: GridSeriesState | null }>(
    SERIES_STATE_URL,
    SERIES_STATE_QUERY,
    { id },
    apiKey,
    fetchImpl,
  );
  return data.seriesState;
}
