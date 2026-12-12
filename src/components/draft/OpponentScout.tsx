"use client";

import { useState } from "react";
import type { Champion } from "@/types/draft";
import type { ChampionStat, OpponentReport } from "@/lib/grid/types";
import { ChampionIcon } from "./ChampionIcon";
import { Btn } from "./SeriesBar";

const STORAGE_KEY = "fearless-draft:scout:v1";

export function loadStoredReport(): OpponentReport | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const r = raw ? (JSON.parse(raw) as OpponentReport) : null;
    return r && r.team && Array.isArray(r.picks) ? r : null;
  } catch {
    return null;
  }
}

function storeReport(r: OpponentReport | null) {
  try {
    if (r) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(r));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable: keep it in memory only
  }
}

export function OpponentScout(props: {
  defaultTeam: string;
  report: OpponentReport | null;
  onReport: (r: OpponentReport | null) => void;
  champions: Map<string, Champion>;
  version: string;
}) {
  const [team, setTeam] = useState(props.defaultTeam);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function scout(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/grid/opponent?${new URLSearchParams({ team, limit: String(limit) })}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
      storeReport(body);
      props.onReport(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scouting failed");
    } finally {
      setLoading(false);
    }
  }

  const r = props.report;
  return (
    <section aria-label="Opponent scouting" className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-3 text-sm">
      <form onSubmit={scout} className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-semibold">Scout opponent</h2>
        <input
          value={team}
          onChange={(e) => setTeam(e.target.value)}
          placeholder="Team name, e.g. Team Liquid"
          aria-label="Opponent team name"
          className="min-w-44 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1"
        />
        <label className="flex items-center gap-1 text-xs text-zinc-400">
          last
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="rounded border border-zinc-700 bg-zinc-900 px-1 py-1"
          >
            {[5, 10, 20].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          series
        </label>
        <Btn type="submit" disabled={loading || !team.trim()}>
          {loading ? "Scouting…" : "Scout"}
        </Btn>
        {r && (
          <Btn
            onClick={() => {
              storeReport(null);
              props.onReport(null);
            }}
          >
            Clear
          </Btn>
        )}
      </form>
      <p className="text-xs text-zinc-500">
        Official esports data from GRID, read on the server from a local copy of the hackathon data (or the GRID API).
      </p>
      {error && <p role="alert" className="text-amber-400">{error}</p>}

      {r && (
        <>
          <p className="text-zinc-300">
            <span className="font-semibold">{r.team.name}</span> — {r.gamesAnalyzed} game(s) with draft data from{" "}
            {r.series.length} series
            {r.series[0] && (
              <span className="text-zinc-500">
                {" "}
                (latest {new Date(r.series[0].startTimeScheduled).toLocaleDateString()}
                {r.series[0].tournament ? `, ${r.series[0].tournament.name}` : ""})
              </span>
            )}
            . Grid tiles show their pick counts.
          </p>
          {r.gamesAnalyzed === 0 ? (
            <p className="text-zinc-500">No draft data in these series yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <StatList title="They pick" stats={r.picks} {...props} />
              <StatList title="They ban" stats={r.bans} {...props} />
              <StatList title="Banned against them" stats={r.bannedAgainst} {...props} />
            </div>
          )}
          {r.unmatched.length > 0 && (
            <p className="text-xs text-zinc-500">Not matched to this patch&apos;s champions: {r.unmatched.join(", ")}</p>
          )}
        </>
      )}
    </section>
  );
}

function StatList(props: { title: string; stats: ChampionStat[]; champions: Map<string, Champion>; version: string }) {
  return (
    <div>
      <h3 className="mb-1 text-xs text-zinc-500">{props.title}</h3>
      {props.stats.length === 0 ? (
        <p className="text-xs text-zinc-600">—</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {props.stats.slice(0, 8).map((s) => {
            const c = props.champions.get(s.championId);
            return (
              <li key={s.championId} className="flex items-center gap-2">
                {c && <ChampionIcon version={props.version} id={c.id} name={c.name} size={20} />}
                <span className="flex-1 truncate">{s.name}</span>
                <span className="font-mono tabular-nums text-zinc-400">{s.count}×</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
