"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Champion, DraftSlotIndex, GameNumber, Series, Team } from "@/types/draft";
import type { ChampionData } from "@/lib/champions";
import { buildFearlessPool } from "@/lib/draft/fearless";
import { ACTION_ERROR_MESSAGES } from "@/lib/draft/messages";
import { nextOpenSlot } from "@/lib/draft/order";
import {
  createHistory,
  createSeries,
  findConflicts,
  findStaleAlternatives,
  pushAction,
  redo,
  undo,
  type SeriesAction,
  type SeriesHistory,
} from "@/lib/draft/series";
import { loadSeries, saveSeries } from "@/lib/storage";
import { decodeSeries } from "@/lib/share";
import { EXAMPLE_SERIES_ID, exampleSeries } from "@/lib/draft/example";
import { ChampionGrid } from "./ChampionGrid";
import { GameControls } from "./GameControls";
import { LockedPool } from "./LockedPool";
import { Btn, SeriesBar } from "./SeriesBar";
import { SlotPlanner, type GridMode } from "./SlotPlanner";
import { OpponentScout, loadStoredReport } from "./OpponentScout";
import { ArtModeContext } from "./ArtMode";
import { ART_MODE_KEY, parseStoredArtMode } from "@/lib/artMode";
import type { OpponentReport } from "@/lib/grid/types";
import { TeamColumn } from "./TeamColumn";

const DEFAULT_TEAMS: [Team, Team] = [
  { id: "team-a", name: "Cloud9", shortName: "C9" },
  { id: "team-b", name: "Opponent", shortName: "OPP" },
];

function newSeries(): Series {
  return createSeries({
    id: crypto.randomUUID(),
    name: "Bo5 Fearless series",
    teams: DEFAULT_TEAMS,
    game1BlueTeamId: DEFAULT_TEAMS[0].id,
    now: new Date().toISOString(),
  });
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export function DraftOrganizer({ data }: { data: ChampionData }) {
  const [history, setHistory] = useState<SeriesHistory>(() =>
    // First visit: start on the example plan so the features are visible right away.
    createHistory(loadSeries() ?? exampleSeries(new Date().toISOString())),
  );
  const [gameNo, setGameNo] = useState<GameNumber>(1);
  const [selectedSlot, setSelectedSlot] = useState<DraftSlotIndex | null>(0);
  const [error, setError] = useState<string | null>(null);
  const [incomingShare, setIncomingShare] = useState<Series | null>(() => {
    const hash = window.location.hash;
    return hash.startsWith("#plan=")
      ? decodeSeries(hash.slice("#plan=".length), new Date().toISOString())
      : null;
  });
  // A #plan= link that fails to decode (truncated, edited, or breaking a rule) gets a message instead of silence.
  const [badShareLink, setBadShareLink] = useState(
    () => window.location.hash.startsWith("#plan=") && incomingShare === null,
  );
  const [gridMode, setGridMode] = useState<GridMode>("pick");
  const [scoutReport, setScoutReport] = useState<OpponentReport | null>(() => loadStoredReport());
  const [showArt, setShowArt] = useState<boolean>(() => {
    try {
      return parseStoredArtMode(window.localStorage.getItem(ART_MODE_KEY));
    } catch {
      return false;
    }
  });
  const toggleArt = () => {
    setShowArt((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ART_MODE_KEY, next ? "1" : "0");
      } catch {
        // storage unavailable: the choice lasts for this visit only
      }
      return next;
    });
  };
  const scoutPicks = useMemo(
    () => new Map((scoutReport?.picks ?? []).map((p) => [p.championId, p.count])),
    [scoutReport],
  );

  const series = history.present;
  const game = series.games.find((g) => g.number === gameNo)!;
  const pool = useMemo(() => buildFearlessPool(series, gameNo), [series, gameNo]);
  const conflicts = useMemo(() => findConflicts(series), [series]);
  const stale = useMemo(() => findStaleAlternatives(series), [series]);
  const byId = useMemo(() => new Map<string, Champion>(data.champions.map((c) => [c.id, c])), [data.champions]);
  const teamName = useCallback((id: string) => series.teams.find((t) => t.id === id)?.shortName ?? id, [series.teams]);

  useEffect(() => saveSeries(series), [series]);

  const clearShareHash = () => {
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  };

  const keepSharedPlan = () => {
    if (!incomingShare) return;
    setHistory(createHistory(incomingShare));
    setGameNo(1);
    setSelectedSlot(nextOpenSlot(incomingShare.games[0].actions));
    setError(null);
    setIncomingShare(null);
    clearShareHash();
  };

  const discardSharedPlan = () => {
    setIncomingShare(null);
    clearShareHash();
  };

  const dismissBadShareLink = () => {
    setBadShareLink(false);
    clearShareHash();
  };

  const dispatch = useCallback(
    (action: SeriesAction): SeriesHistory | null => {
      const r = pushAction(history, action, new Date().toISOString());
      if (!r.ok) {
        setError(ACTION_ERROR_MESSAGES[r.reason]);
        return null;
      }
      setHistory(r.history);
      setError(null);
      return r.history;
    },
    [history],
  );

  const pick = (championId: string) => {
    if (selectedSlot === null) {
      setError("Select a draft slot first.");
      return;
    }
    if (gridMode === "backup") {
      dispatch({ type: "addAlternative", game: gameNo, slot: selectedSlot, championId });
      return;
    }
    const next = dispatch({ type: "assign", game: gameNo, slot: selectedSlot, championId });
    if (next) setSelectedSlot(nextOpenSlot(next.present.games.find((g) => g.number === gameNo)!.actions));
  };

  const clearSlot = useCallback(
    (slot: DraftSlotIndex) => {
      if (dispatch({ type: "clear", game: gameNo, slot })) setSelectedSlot(slot);
    },
    [dispatch, gameNo],
  );

  const selectGame = (n: GameNumber) => {
    setGameNo(n);
    setSelectedSlot(nextOpenSlot(series.games.find((g) => g.number === n)!.actions));
    setError(null);
  };

  const replaceSeries = (next: Series, question: string) => {
    if (!window.confirm(question)) return;
    setHistory(createHistory(next));
    setGameNo(1);
    setSelectedSlot(nextOpenSlot(next.games[0].actions));
    setError(null);
  };
  const resetSeries = () => replaceSeries(newSeries(), "Start a new series? The current plan will be lost.");
  const loadExample = () =>
    replaceSeries(exampleSeries(new Date().toISOString()), "Load the example plan? The current plan will be lost.");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        setHistory(undo);
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        setHistory(redo);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedSlot !== null) {
        e.preventDefault();
        clearSlot(selectedSlot);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedSlot, clearSlot]);

  const gameConflicts = conflicts.filter((c) => c.game === gameNo);
  const gameStale = stale.filter((c) => c.game === gameNo);
  const selectedAction = selectedSlot === null ? null : game.actions.find((a) => a.slot === selectedSlot)!;
  const selectedTeamId = selectedAction?.teamId ?? null;
  const columnProps = {
    game,
    champions: byId,
    version: data.version,
    selectedSlot,
    nextSlot: nextOpenSlot(game.actions),
    conflictSlots: new Set([...gameConflicts, ...gameStale].map((c) => c.slot)),
    onSelect: setSelectedSlot,
    onClear: clearSlot,
    readOnly: game.status === "not-played",
  };

  return (
    <ArtModeContext.Provider value={showArt}>
      <SeriesBar
        series={series}
        gameNo={gameNo}
        conflictGames={new Set(conflicts.map((c) => c.game))}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onSelectGame={selectGame}
        onUndo={() => setHistory(undo)}
        onRedo={() => setHistory(redo)}
        onReset={resetSeries}
        onLoadExample={loadExample}
        showArt={showArt}
        onToggleArt={toggleArt}
        onRename={(teamId, shortName) => dispatch({ type: "renameTeam", teamId, name: shortName, shortName })}
      />

      {incomingShare && (
        <section aria-label="Shared plan" className="flex flex-wrap items-center gap-3 rounded border border-sky-800 bg-sky-950/40 px-3 py-2 text-sm text-sky-200">
          <span className="mr-auto">Opened a shared plan</span>
          <Btn onClick={keepSharedPlan}>Keep it</Btn>
          <Btn onClick={discardSharedPlan}>Discard</Btn>
        </section>
      )}

      {badShareLink && (
        <section role="alert" className="flex flex-wrap items-center gap-3 rounded border border-amber-800 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
          <span className="mr-auto">
            This share link couldn&apos;t be opened. It may be cut off or edited. Your saved plan is unchanged.
          </span>
          <Btn onClick={dismissBadShareLink}>Dismiss</Btn>
        </section>
      )}

      {series.id === EXAMPLE_SERIES_ID && (
        <p className="rounded border border-sky-900 bg-sky-950/40 px-3 py-2 text-sm text-sky-200">
          Example plan (made-up data): G1 is drafted, G2 is half-planned with backups and a note, and G3 shows a
          conflict flag. Click <span className="font-semibold">New series</span> to start your own.
        </p>
      )}
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-amber-400">
        {error ?? planWarning(gameConflicts.length, gameStale.length)}
      </p>

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_260px]">
        <TeamColumn side="blue" teamName={teamName(game.blueTeamId)} {...columnProps} />
        <div className="flex min-w-0 flex-col gap-4">
          {game.status === "not-played" ? (
            <p className="rounded-lg border border-zinc-800 p-6 text-center text-zinc-400">
              Not played — the series was decided before game {gameNo}.
            </p>
          ) : (
            <ChampionGrid
              champions={data.champions}
              version={data.version}
              pool={pool}
              game={game}
              forTeamId={selectedTeamId}
              teamName={teamName}
              mode={gridMode}
              scoutPicks={scoutPicks}
              scoutTeam={scoutReport?.team.nameShortened || scoutReport?.team.name}
              onPick={pick}
            />
          )}
          <SlotPlanner
            game={game}
            action={selectedAction}
            mode={gridMode}
            onModeChange={setGridMode}
            champions={byId}
            version={data.version}
            teamName={teamName}
            staleBackups={new Set(gameStale.filter((c) => c.slot === selectedSlot).map((c) => c.championId))}
            dispatch={dispatch}
          />
          <GameControls series={series} game={game} teamName={teamName} dispatch={dispatch} />
          <LockedPool pool={pool} champions={byId} version={data.version} teamName={teamName} />
          <OpponentScout
            defaultTeam={series.teams[1].name === "Opponent" ? "" : series.teams[1].name}
            report={scoutReport}
            onReport={setScoutReport}
            champions={byId}
            version={data.version}
          />
        </div>
        <TeamColumn side="red" teamName={teamName(game.redTeamId)} {...columnProps} />
      </div>
    </ArtModeContext.Provider>
  );
}

function planWarning(lockedPicks: number, lockedBackups: number): string {
  const parts: string[] = [];
  if (lockedPicks > 0) parts.push(`${lockedPicks} pick(s) in this game are now locked by an earlier game.`);
  if (lockedBackups > 0) parts.push(`${lockedBackups} backup(s) in this game are now locked.`);
  return parts.length ? `${parts.join(" ")} Affected slots are outlined in red.` : "";
}
