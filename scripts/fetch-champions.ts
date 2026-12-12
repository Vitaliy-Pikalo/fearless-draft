/**
 * Fetches the current champion list from Riot's public Data Dragon CDN
 * and writes data/champions.json. No images.
 *
 * Usage: npm run fetch:champions [-- --version 16.24.1] [-- --locale en_US]
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const DDRAGON = "https://ddragon.leagueoflegends.com";
const OUT_FILE = path.join(process.cwd(), "data", "champions.json");

interface DDragonChampion {
  id: string; // "MonkeyKing"
  key: string; // "62" (numeric id, used by match data / GRID)
  name: string; // "Wukong"
  tags: string[]; // ["Fighter", "Tank"]
}

interface DDragonChampionFile {
  version: string;
  data: Record<string, DDragonChampion>;
}

function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

async function main() {
  const locale = arg("--locale") ?? "en_US";
  const version =
    arg("--version") ?? (await getJson<string[]>(`${DDRAGON}/api/versions.json`))[0];

  const file = await getJson<DDragonChampionFile>(
    `${DDRAGON}/cdn/${version}/data/${locale}/champion.json`,
  );

  const champions = Object.values(file.data)
    .map(({ id, key, name, tags }) => ({ id, key, name, tags }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const out = {
    source: "Riot Data Dragon",
    version: file.version,
    locale,
    fetchedAt: new Date().toISOString(),
    count: champions.length,
    champions,
  };

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log(`Saved ${champions.length} champions (patch ${file.version}) -> ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
