// Champion art is off by default: the app shows name tiles instead of Riot's
// icons, so screenshots and videos carry no third-party art. Users can turn
// icons on; the choice is remembered per browser.

export const ART_MODE_KEY = "fearless-draft:show-art:v1";

export function parseStoredArtMode(raw: string | null): boolean {
  return raw === "1";
}

/** Up to two letters for a name tile: "Lee Sin" → "LS", "Kai'Sa" → "KA", "Ahri" → "AH". */
export function championInitials(name: string): string {
  const words = name
    .split(/[\s.&]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Stable hue (0–359) per champion id, so a champion's tile keeps its colour everywhere. */
export function championHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 360;
}
