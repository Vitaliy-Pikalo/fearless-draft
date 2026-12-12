import { describe, expect, it } from "vitest";
import type { Champion } from "@/types/draft";
import { championIconUrl, filterChampions } from "./champions";

const CHAMPS: Champion[] = [
  { id: "Ahri", key: "103", name: "Ahri", tags: ["Mage", "Assassin"] },
  { id: "Kaisa", key: "145", name: "Kai'Sa", tags: ["Marksman"] },
  { id: "MonkeyKing", key: "62", name: "Wukong", tags: ["Fighter", "Tank"] },
];

describe("filterChampions", () => {
  it("matches names ignoring case and punctuation", () => {
    expect(filterChampions(CHAMPS, "kai sa", null).map((c) => c.id)).toEqual(["Kaisa"]);
    expect(filterChampions(CHAMPS, "AHR", null).map((c) => c.id)).toEqual(["Ahri"]);
  });

  it("matches the Data Dragon id too", () => {
    expect(filterChampions(CHAMPS, "monkey", null).map((c) => c.id)).toEqual(["MonkeyKing"]);
  });

  it("filters by tag and combines with the query", () => {
    expect(filterChampions(CHAMPS, "", "Tank").map((c) => c.id)).toEqual(["MonkeyKing"]);
    expect(filterChampions(CHAMPS, "ahri", "Tank")).toEqual([]);
  });

  it("returns everything for an empty query and no tag", () => {
    expect(filterChampions(CHAMPS, "  ", null)).toHaveLength(3);
  });
});

describe("championIconUrl", () => {
  it("builds the Data Dragon square icon URL", () => {
    expect(championIconUrl("16.24.1", "Ahri")).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Ahri.png",
    );
  });
});
