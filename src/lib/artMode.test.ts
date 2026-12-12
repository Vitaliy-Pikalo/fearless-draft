import { describe, expect, it } from "vitest";
import { championHue, championInitials, parseStoredArtMode } from "./artMode";

describe("parseStoredArtMode", () => {
  it("defaults to no art", () => {
    expect(parseStoredArtMode(null)).toBe(false);
    expect(parseStoredArtMode("garbage")).toBe(false);
    expect(parseStoredArtMode("0")).toBe(false);
  });
  it("turns art on only for '1'", () => {
    expect(parseStoredArtMode("1")).toBe(true);
  });
});

describe("championInitials", () => {
  it("uses the first two letters of one-word names", () => {
    expect(championInitials("Ahri")).toBe("AH");
    expect(championInitials("Kai'Sa")).toBe("KA");
  });
  it("uses word initials for multi-word names", () => {
    expect(championInitials("Lee Sin")).toBe("LS");
    expect(championInitials("Dr. Mundo")).toBe("DM");
    expect(championInitials("Nunu & Willump")).toBe("NW");
  });
  it("never returns an empty string", () => {
    expect(championInitials("")).toBe("?");
  });
});

describe("championHue", () => {
  it("is stable and in range", () => {
    expect(championHue("Ahri")).toBe(championHue("Ahri"));
    for (const id of ["Ahri", "MonkeyKing", "Kaisa", "Zed"]) {
      const h = championHue(id);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(360);
    }
  });
});
