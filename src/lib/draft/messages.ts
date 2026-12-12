import type { ActionError } from "./series";

export const ACTION_ERROR_MESSAGES: Record<ActionError, string> = {
  "fearless-locked": "Locked by Fearless: already picked earlier in the series.",
  "used-this-game": "Already picked or banned in this game.",
  "unknown-slot": "That slot doesn't exist.",
  "pool-mismatch": "Internal error: Fearless pool is for another game.",
  "unknown-game": "That game doesn't exist.",
  "unknown-team": "That team isn't in this series.",
  "invalid-name": "Team names can't be empty.",
  "game-not-played": "The series was decided before this game.",
  "draft-not-empty": "Clear this game's draft before swapping sides.",
  "already-in-slot": "That champion is already the main pick for this slot.",
};
