"use client";

import type { Game, Series, TeamId } from "@/types/draft";
import { sideChooserFor, type SeriesAction } from "@/lib/draft/series";
import { Btn } from "./SeriesBar";

export function GameControls(props: {
  series: Series;
  game: Game;
  teamName: (id: TeamId) => string;
  dispatch: (action: SeriesAction) => unknown;
}) {
  const { series, game, teamName, dispatch } = props;
  if (game.status === "not-played") return null;

  const chooser = sideChooserFor(series, game.number);
  const [a, b] = series.teams;

  return (
    <section aria-label="Game controls" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-zinc-800 p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="text-zinc-400">Sides:</span>
        <span>
          <span className="text-sky-400">{teamName(game.blueTeamId)}</span> blue ·{" "}
          <span className="text-rose-400">{teamName(game.redTeamId)}</span> red
        </span>
        <Btn
          onClick={() => dispatch({ type: "setSides", game: game.number, blueTeamId: game.redTeamId, sideChosenBy: chooser })}
          title="Swap sides (only while the draft is empty)"
        >
          Swap
        </Btn>
        {chooser && <span className="text-xs text-zinc-500">{teamName(chooser)} chooses (lost G{game.number - 1})</span>}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-zinc-400">Result:</span>
        {[a, b].map((t) => (
          <Btn
            key={t.id}
            onClick={() => dispatch({ type: "setResult", game: game.number, winnerTeamId: t.id })}
            aria-pressed={game.winnerTeamId === t.id}
            className={game.winnerTeamId === t.id ? "border-emerald-500 bg-emerald-950" : ""}
          >
            {t.shortName} won
          </Btn>
        ))}
        {game.winnerTeamId && (
          <Btn onClick={() => dispatch({ type: "clearResult", game: game.number })}>Clear</Btn>
        )}
      </div>
    </section>
  );
}
