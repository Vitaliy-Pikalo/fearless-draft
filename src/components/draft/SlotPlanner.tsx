"use client";

import type { Champion, ChampionId, DraftAction, Game, TeamId } from "@/types/draft";
import { MAX_ALTERNATIVES, MAX_NOTE_LENGTH, type SeriesAction } from "@/lib/draft/series";
import { ChampionIcon } from "./ChampionIcon";

export type GridMode = "pick" | "backup";

export function SlotPlanner(props: {
  game: Game;
  action: DraftAction | null;
  mode: GridMode;
  onModeChange: (m: GridMode) => void;
  champions: Map<string, Champion>;
  version: string;
  teamName: (id: TeamId) => string;
  staleBackups: Set<ChampionId>;
  dispatch: (action: SeriesAction) => unknown;
}) {
  const { action: a, game } = props;
  if (!a || game.status === "not-played") return null;

  const label = `${a.type === "ban" ? "Ban" : "Pick"} #${a.slot + 1}`;
  const main = a.championId ? props.champions.get(a.championId) : undefined;
  const backups = a.alternatives ?? [];

  return (
    <section aria-label="Slot plan" className="flex flex-col gap-3 rounded-lg border border-zinc-800 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">
          {label} <span className={a.side === "blue" ? "text-sky-400" : "text-rose-400"}>· {props.teamName(a.teamId)}</span>
        </h2>
        <span className="text-zinc-500">{main ? main.name : "empty"}</span>
        <div role="radiogroup" aria-label="What clicking a champion does" className="ml-auto flex overflow-hidden rounded border border-zinc-700">
          {(["pick", "backup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={props.mode === m}
              onClick={() => props.onModeChange(m)}
              className={`px-3 py-1 text-xs ${props.mode === m ? "bg-zinc-100 text-zinc-900" : "hover:bg-zinc-800"}`}
            >
              {m === "pick" ? `Click sets ${a.type}` : "Click adds backup"}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-xs text-zinc-500">
          Backups if the main {a.type} is taken ({backups.length}/{MAX_ALTERNATIVES}, in priority order)
        </h3>
        {backups.length === 0 ? (
          <p className="text-xs text-zinc-600">None yet — switch to “Click adds backup” and pick from the grid.</p>
        ) : (
          <ol className="flex flex-wrap gap-2">
            {backups.map((id, i) => {
              const c = props.champions.get(id);
              const stale = props.staleBackups.has(id);
              return (
                <li
                  key={id}
                  className={`flex items-center gap-1 rounded border py-0.5 pl-0.5 pr-1 ${stale ? "border-red-500" : "border-zinc-700"}`}
                  title={stale ? `${c?.name ?? id} is now locked by an earlier game` : undefined}
                >
                  <span className="w-4 text-center text-xs text-zinc-500">{i + 1}</span>
                  {c && <ChampionIcon version={props.version} id={c.id} name={c.name} size={24} />}
                  <span className={stale ? "text-red-400 line-through" : ""}>{c?.name ?? id}</span>
                  {!stale && (
                    <button
                      type="button"
                      onClick={() => props.dispatch({ type: "assign", game: game.number, slot: a.slot, championId: id })}
                      className="ml-1 rounded px-1 text-xs text-emerald-400 hover:bg-zinc-800"
                      aria-label={`Use ${c?.name ?? id} as the ${a.type}`}
                    >
                      use
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => props.dispatch({ type: "removeAlternative", game: game.number, slot: a.slot, championId: id })}
                    className="rounded px-1 text-xs text-zinc-400 hover:bg-zinc-800"
                    aria-label={`Remove backup ${c?.name ?? id}`}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-zinc-500">Note</span>
        <textarea
          key={`${game.number}:${a.slot}:${a.note ?? ""}`}
          defaultValue={a.note ?? ""}
          maxLength={MAX_NOTE_LENGTH}
          rows={2}
          placeholder="e.g. flex — hide role until last pick; ban Azir if they first-pick Orianna"
          onBlur={(e) =>
            e.target.value.trim() !== (a.note ?? "") &&
            props.dispatch({ type: "setNote", game: game.number, slot: a.slot, note: e.target.value })
          }
          className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1"
        />
      </label>
    </section>
  );
}
