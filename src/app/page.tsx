import championData from "../../data/champions.json";
import type { ChampionData } from "@/lib/champions";
import { DraftApp } from "@/components/draft/DraftApp";

export default function Home() {
  const data = championData as ChampionData;
  return (
    <main className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-4 p-4">
      <DraftApp data={{ version: data.version, champions: data.champions }} />
    </main>
  );
}
