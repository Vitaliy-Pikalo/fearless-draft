import type { Champion, FearlessPool, TeamId } from "@/types/draft";
import { ChampionIcon } from "./ChampionIcon";

export function LockedPool(props: {
  pool: FearlessPool;
  champions: Map<string, Champion>;
  version: string;
  teamName: (id: TeamId) => string;
}) {
  const { pool } = props;
  if (pool.locks.length === 0) {
    return (
      <p className="rounded-lg border border-zinc-800 p-3 text-sm text-zinc-500">
        {pool.forGame === 1
          ? "Game 1: every champion is available."
          : pool.rules.resetOnDecider && pool.forGame === 5
            ? "Decider reset: every champion is available again."
            : `Nothing locked yet for G${pool.forGame}.`}
      </p>
    );
  }

  const byGame = Map.groupBy(pool.locks, (l) => l.gameNumber);
  return (
    <section aria-label="Fearless locks" className="rounded-lg border border-zinc-800 p-3">
      <h2 className="mb-2 text-sm font-semibold">
        Locked for G{pool.forGame}{" "}
        <span className="font-normal text-zinc-500">
          ({pool.locks.length}, {pool.rules.scope === "series-wide" ? "both teams" : "per team"})
        </span>
      </h2>
      <div className="flex flex-col gap-2">
        {[...byGame].map(([gameNumber, locks]) => (
          <div key={gameNumber} className="flex flex-wrap items-center gap-1">
            <span className="w-8 text-xs text-zinc-500">G{gameNumber}</span>
            {locks.map((l) => {
              const c = props.champions.get(l.championId);
              const label = `${c?.name ?? l.championId} (${props.teamName(l.pickedBy)})`;
              return (
                <span key={l.championId} title={label} className="flex items-center gap-1 rounded bg-zinc-900 py-0.5 pl-0.5 pr-2 text-xs">
                  {c && <ChampionIcon version={props.version} id={c.id} name={c.name} size={20} />}
                  {c?.name ?? l.championId}
                  <span className="text-zinc-500">{props.teamName(l.pickedBy)}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
