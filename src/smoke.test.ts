import { describe, expect, it } from "vitest";

// Placeholder so `npm test` passes on a fresh clone. Delete once real tests exist.
describe("toolchain", () => {
  it("resolves the @/ path alias", async () => {
    await expect(import("@/types/draft")).resolves.toBeDefined();
  });
});
