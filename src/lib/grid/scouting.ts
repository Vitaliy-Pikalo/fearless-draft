import type { Champion } from "@/types/draft";
import type { ChampionStat, GridSeriesState } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Map a GRID draftable name ("Kai'Sa", "Wukong", "MonkeyKing") to a Data Dragon champion. */
export function buildChampionMatcher(champions: Champion[]): (name: string) => Champion | undefined {
  const index = new Map<string, Champion>();
  for (const c of champions) {
    index.set(norm(c.name), c);
    index.set(norm(c.id), c);
  }
  return (name) => index.get(norm(name));
}

export interface DraftSummary {
  gamesAnalyzed: number;
  picks: ChampionStat[];
  bans: ChampionStat[];
  bannedAgainst: ChampionStat[];
  unmatched: string[];
}

/**
 * Count what `teamId` picked and banned, and what opponents banned against it,
 * across every game that has draft data.
 */
export function summarizeDrafts(states: GridSeriesState[], teamId: string, champions: Champion[]): DraftSummary {
  const match = buildChampionMatcher(champions);
  const picks = new Map<string, ChampionStat>();
  const bans = new Map<string, ChampionStat>();
  const against = new Map<string, ChampionStat>();
  const unmatched = new Set<string>();
  let gamesAnalyzed = 0;

  for (const state of states) {
    for (const game of state.games ?? []) {
      const actions = game.draftActions ?? [];
      const teamInGame = game.teams?.some((t) => t.id === teamId);
      if (!teamInGame || actions.length === 0) continue;
      gamesAnalyzed += 1;

      for (const a of actions) {
        const champ = match(a.draftable.name);
        if (!champ) {
          unmatched.add(a.draftable.name);
          continue;
        }
        const type = a.type.toLowerCase();
        const mine = a.drafter.id === teamId;
        const bucket = type === "pick" ? (mine ? picks : null) : type === "ban" ? (mine ? bans : against) : null;
        if (!bucket) continue;
        const stat = bucket.get(champ.id) ?? { championId: champ.id, name: champ.name, count: 0 };
        stat.count += 1;
        bucket.set(champ.id, stat);
      }
    }
  }

  const sorted = (m: Map<string, ChampionStat>) =>
    [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    gamesAnalyzed,
    picks: sorted(picks),
    bans: sorted(bans),
    bannedAgainst: sorted(against),
    unmatched: [...unmatched].sort(),
  };
}
