import type { Series } from "@/types/draft";

export const STORAGE_KEY = "fearless-draft:series:v1";

interface Stored {
  version: 1;
  series: Series;
}

/** Minimal shape check so a stale or hand-edited value can't crash the app. */
export function parseStoredSeries(raw: string | null): Series | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<Stored>;
    const s = data?.series;
    if (data?.version !== 1 || !s || s.format !== "bo5") return null;
    if (!Array.isArray(s.teams) || s.teams.length !== 2) return null;
    if (!Array.isArray(s.games) || s.games.length !== 5) return null;
    if (!s.games.every((g) => Array.isArray(g.actions) && g.actions.length === 20)) return null;
    return s;
  } catch {
    return null;
  }
}

export function serializeSeries(series: Series): string {
  return JSON.stringify({ version: 1, series } satisfies Stored);
}

export function loadSeries(): Series | null {
  try {
    return parseStoredSeries(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null; // storage blocked (private mode, sandboxed iframe)
  }
}

export function saveSeries(series: Series): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeSeries(series));
  } catch {
    // quota or blocked storage: the plan still works in memory
  }
}
