"use client";

import { useMemo, useState } from "react";
import type { Champion, ChampionTag, FearlessPool, Game, TeamId } from "@/types/draft";
import { CHAMPION_TAGS, filterChampions } from "@/lib/champions";
import { isChampionAvailable } from "@/lib/draft/fearless";
import { ChampionIcon } from "./ChampionIcon";

export function ChampionGrid(props: {
  champions: Champion[];
  version: string;
  pool: FearlessPool;
  game: Game;
  /** Team owning the selected slot; per-team Fearless locks depend on it. */
  forTeamId: TeamId | null;
  teamName: (id: TeamId) => string;
  /** "backup": champions already in this draft stay clickable (a backup can be a planned ban). */
  mode: "pick" | "backup";
  /** Scouted opponent pick counts (GRID), shown as a badge on tiles. */
  scoutPicks?: Map<string, number>;
  scoutTeam?: string;
  onPick: (championId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<ChampionTag | null>(null);
  const [hideLocked, setHideLocked] = useState(false);

  const usedThisGame = useMemo(
    () => new Set(props.game.actions.map((a) => a.championId).filter((id): id is string => id !== null)),
    [props.game.actions],
  );
  const lockInfo = useMemo(() => new Map(props.pool.locks.map((l) => [l.championId, l])), [props.pool.locks]);

  const visible = filterChampions(props.champions, query, tag).filter(
    (c) => !hideLocked || (isFree(c.id) && (props.mode === "backup" || !usedThisGame.has(c.id))),
  );

  function isFree(id: string) {
    // With no slot selected, show series-wide locks so the grid is still informative.
    return props.forTeamId
      ? isChampionAvailable(props.pool, id, props.forTeamId)
      : !lockInfo.has(id);
  }

  return (
    <section
      aria-label="Champions"
      className={`flex flex-col gap-2 rounded-lg border p-3 ${props.mode === "backup" ? "border-amber-600" : "border-zinc-800"}`}
    >
      {props.mode === "backup" && (
        <p className="text-xs text-amber-400">Backup mode: clicking a champion adds it as a backup for the selected slot.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search champions"
          aria-label="Search champions"
          className="min-w-40 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm"
        />
        <label className="flex items-center gap-1 text-xs text-zinc-400">
          <input type="checkbox" checked={hideLocked} onChange={(e) => setHideLocked(e.target.checked)} />
          Hide unavailable
        </label>
      </div>
      <div role="group" aria-label="Filter by role tag" className="flex flex-wrap gap-1">
        {CHAMPION_TAGS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tag === t}
            onClick={() => setTag(tag === t ? null : t)}
            className={`rounded px-2 py-0.5 text-xs ${tag === t ? "bg-zinc-100 text-zinc-900" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"}`}
          >
            {t}
          </button>
        ))}
      </div>

      <ul className="grid max-h-[460px] grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2 overflow-y-auto pr-1">
        {visible.map((c) => {
          const lock = lockInfo.get(c.id);
          const locked = !isFree(c.id);
          const used = props.mode === "pick" && usedThisGame.has(c.id);
          const scouted = props.scoutPicks?.get(c.id);
          const title = locked && lock
            ? `${c.name} — picked by ${props.teamName(lock.pickedBy)} in G${lock.gameNumber}`
            : used
              ? `${c.name} — already in this draft`
              : scouted
                ? `${c.name} — ${props.scoutTeam ?? "opponent"} picked ${scouted}× recently`
                : c.name;
          return (
            <li key={c.id}>
              <button
                type="button"
                disabled={locked || used}
                onClick={() => props.onPick(c.id)}
                title={title}
                aria-label={title}
                className="relative flex w-full flex-col items-center gap-0.5 rounded p-1 text-[11px] hover:bg-zinc-800 disabled:cursor-not-allowed"
              >
                {scouted ? (
                  <span className="absolute right-0 top-0 z-10 rounded bg-amber-500 px-1 text-[10px] font-semibold text-zinc-950">
                    {scouted}
                  </span>
                ) : null}
                <ChampionIcon
                  version={props.version}
                  id={c.id}
                  name={c.name}
                  className={locked ? "opacity-30 grayscale" : used ? "opacity-40" : ""}
                />
                <span className={`w-full truncate text-center ${locked ? "text-zinc-600 line-through" : ""}`}>
                  {c.name}
                </span>
                {locked && lock && <span className="text-[10px] text-zinc-500">G{lock.gameNumber}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-zinc-500">
        {visible.length} shown · {props.pool.locks.length} locked by Fearless for G{props.game.number}
      </p>
    </section>
  );
}
