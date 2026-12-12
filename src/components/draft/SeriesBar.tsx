"use client";

import { useState } from "react";
import type { GameNumber, Series, TeamId } from "@/types/draft";
import { winsByTeam } from "@/lib/draft/series";
import { encodeSeries } from "@/lib/share";

const STATUS_LABEL = {
  planned: "plan",
  drafting: "drafting",
  drafted: "drafted",
  completed: "done",
  "not-played": "—",
} as const;

export function SeriesBar(props: {
  series: Series;
  gameNo: GameNumber;
  conflictGames: Set<GameNumber>;
  canUndo: boolean;
  canRedo: boolean;
  onSelectGame: (n: GameNumber) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onLoadExample: () => void;
  showArt: boolean;
  onToggleArt: () => void;
  onRename: (teamId: TeamId, shortName: string) => void;
}) {
  const { series } = props;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const wins = winsByTeam(series);
  const [a, b] = series.teams;

  const sharePlan = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/#plan=${encodeSeries(series)}`);
      setCopyState("copied");
    } catch {
      setCopyState("failed"); // clipboard blocked (permissions, insecure origin)
    }
    window.setTimeout(() => setCopyState("idle"), 2500);
  };

  return (
    <header className="flex flex-col gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-lg font-semibold">Fearless Draft Organizer</h1>

        <div className="flex items-center gap-2 text-sm">
          <TeamNameInput key={`${a.id}:${a.shortName}`} value={a.shortName} label="Team A" onCommit={(v) => props.onRename(a.id, v)} />
          <span className="font-mono text-lg tabular-nums">
            {wins[a.id]} – {wins[b.id]}
          </span>
          <TeamNameInput key={`${b.id}:${b.shortName}`} value={b.shortName} label="Team B" onCommit={(v) => props.onRename(b.id, v)} />
          {series.status === "completed" && <span className="rounded bg-emerald-900 px-2 py-0.5 text-xs">Series over</span>}
        </div>

        <div className="flex gap-1">
          <Btn onClick={sharePlan} title="Copy a link that opens this plan on another device" aria-live="polite">
            {copyState === "copied" ? "Link copied" : copyState === "failed" ? "Copy failed" : "Share"}
          </Btn>
          <Btn onClick={props.onUndo} disabled={!props.canUndo} title="Undo (Ctrl+Z)">Undo</Btn>
          <Btn onClick={props.onRedo} disabled={!props.canRedo} title="Redo (Ctrl+Y)">Redo</Btn>
          <Btn
            onClick={props.onToggleArt}
            aria-pressed={props.showArt}
            title="Show Riot champion icons instead of name tiles"
          >
            {props.showArt ? "Icons: on" : "Icons: off"}
          </Btn>
          <Btn onClick={props.onLoadExample} title="Load a made-up example plan">Load example</Btn>
          <Btn onClick={props.onReset} title="Start a new series">New series</Btn>
        </div>
      </div>

      <nav aria-label="Games" className="flex gap-1">
        {series.games.map((g) => {
          const active = g.number === props.gameNo;
          return (
            <button
              key={g.number}
              type="button"
              onClick={() => props.onSelectGame(g.number)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-20 flex-col items-center rounded px-3 py-1 text-sm ${
                active ? "bg-zinc-100 text-zinc-900" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              } ${g.status === "not-played" ? "opacity-40" : ""}`}
            >
              <span className="font-semibold">G{g.number}</span>
              <span className="text-[10px] uppercase tracking-wide opacity-70">
                {g.winnerTeamId ? `${series.teams.find((t) => t.id === g.winnerTeamId)?.shortName} won` : STATUS_LABEL[g.status]}
              </span>
              {props.conflictGames.has(g.number) && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500" aria-label="has conflicts" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

function TeamNameInput({ value, label, onCommit }: { value: string; label: string; onCommit: (v: string) => void }) {
  return (
    <input
      aria-label={`${label} name`}
      defaultValue={value}
      maxLength={8}
      onBlur={(e) => e.target.value.trim() !== value && onCommit(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="w-20 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-center font-semibold uppercase"
    />
  );
}

export function Btn({
  children,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded border border-zinc-700 px-3 py-1 text-sm hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}
