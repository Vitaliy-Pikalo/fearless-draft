import type {
  ChampionId,
  DraftSlotIndex,
  FearlessLock,
  FearlessPool,
  Game,
  GameNumber,
  Series,
  TeamId,
} from "@/types/draft";

/**
 * Champions unavailable going into `forGame`: every pick from earlier games of the series.
 * Bans never lock. Planned games count (coaches plan the whole series); "not-played" games don't.
 */
export function buildFearlessPool(series: Series, forGame: GameNumber): FearlessPool {
  const { rules } = series;
  if (rules.resetOnDecider && forGame === 5) return { forGame, rules, locks: [] };

  const locks: FearlessLock[] = [...series.games]
    .filter((g) => g.number < forGame && g.status !== "not-played")
    .sort((a, b) => a.number - b.number)
    .flatMap((g) =>
      [...g.actions]
        .sort((a, b) => a.slot - b.slot)
        .filter((a) => a.type === "pick" && a.championId !== null)
        .map((a) => ({ championId: a.championId as ChampionId, pickedBy: a.teamId, gameNumber: g.number })),
    );

  return { forGame, rules, locks };
}

/** Whether `teamId` may still use `championId` under the pool's Fearless scope. */
export function isChampionAvailable(pool: FearlessPool, championId: ChampionId, teamId: TeamId): boolean {
  return !pool.locks.some(
    (l) => l.championId === championId && (pool.rules.scope === "series-wide" || l.pickedBy === teamId),
  );
}

export type AssignResult =
  | { ok: true }
  | { ok: false; reason: "unknown-slot" | "pool-mismatch" | "fearless-locked" | "used-this-game" };

/** Can `championId` go into `slot` of `game`? Checks Fearless locks and in-game duplicates. */
export function canAssign(
  game: Game,
  pool: FearlessPool,
  slot: DraftSlotIndex,
  championId: ChampionId,
): AssignResult {
  if (pool.forGame !== game.number) return { ok: false, reason: "pool-mismatch" };

  const action = game.actions.find((a) => a.slot === slot);
  if (!action) return { ok: false, reason: "unknown-slot" };

  // Locked champions are greyed out in Fearless: they can't be picked or banned.
  if (!isChampionAvailable(pool, championId, action.teamId)) return { ok: false, reason: "fearless-locked" };

  if (game.actions.some((a) => a.slot !== slot && a.championId === championId)) {
    return { ok: false, reason: "used-this-game" };
  }
  return { ok: true };
}
