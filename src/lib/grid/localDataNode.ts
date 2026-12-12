import { createReadStream, existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { createZstdDecompress } from "node:zlib";
import { DEFAULT_DATA_DIR, type LocalDataIO } from "./localData";

/** Data dir from STL_DATA_DIR, resolved against the project root (process.cwd()). */
export function resolveDataDir(): string {
  return path.resolve(process.cwd(), process.env.STL_DATA_DIR || DEFAULT_DATA_DIR);
}

export function hasLocalData(dataDir: string): boolean {
  return existsSync(path.join(dataDir, "meta", "teams.csv"));
}

/** Reads from disk only; nothing is cached or copied into the project. */
export function nodeDataIO(dataDir: string): LocalDataIO {
  const inside = (rel: string) => {
    const full = path.resolve(dataDir, rel);
    if (!full.startsWith(path.resolve(dataDir) + path.sep)) throw new Error("path escapes data dir");
    return full;
  };
  return {
    async readText(rel) {
      try {
        return await readFile(inside(rel), "utf8");
      } catch {
        return null;
      }
    },
    async *readFeedLines(rel) {
      const input = createReadStream(inside(rel)).pipe(createZstdDecompress());
      const lines = createInterface({ input, crlfDelay: Infinity });
      try {
        for await (const line of lines) yield line;
      } finally {
        lines.close();
        input.destroy();
      }
    },
  };
}
