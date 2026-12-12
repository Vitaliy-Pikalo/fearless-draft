"use client";

import dynamic from "next/dynamic";
import type { ChampionData } from "@/lib/champions";

// Client-only: the series lives in localStorage, so rendering it on the server would mismatch.
const DraftOrganizer = dynamic(() => import("./DraftOrganizer").then((m) => m.DraftOrganizer), {
  ssr: false,
  loading: () => <p className="p-8 text-center text-sm text-zinc-500">Loading draft board…</p>,
});

export function DraftApp({ data }: { data: ChampionData }) {
  return <DraftOrganizer data={data} />;
}
