import type { Champion, ChampionTag } from "@/types/draft";

export interface ChampionData {
  version: string;
  champions: Champion[];
}

export const CHAMPION_TAGS: ChampionTag[] = ["Assassin", "Fighter", "Mage", "Marksman", "Support", "Tank"];

export function championIconUrl(version: string, id: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${id}.png`;
}

/** Case-insensitive name/id match plus optional tag filter. Ignores spaces and punctuation ("kai sa" → Kai'Sa). */
export function filterChampions(champions: Champion[], query: string, tag: ChampionTag | null): Champion[] {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const q = norm(query);
  return champions.filter(
    (c) => (!tag || c.tags.includes(tag)) && (!q || norm(c.name).includes(q) || norm(c.id).includes(q)),
  );
}
