import type {
  DraftAction,
  DraftActionType,
  DraftPhase,
  DraftSlotIndex,
  Side,
  TeamId,
} from "@/types/draft";

export interface DraftSlotSpec {
  slot: DraftSlotIndex;
  phase: DraftPhase;
  type: DraftActionType;
  side: Side;
}

const B: Side = "blue";
const R: Side = "red";

// Standard tournament draft (pro play / Fearless).
const SEQUENCE: ReadonlyArray<[DraftPhase, DraftActionType, Side[]]> = [
  ["ban1", "ban", [B, R, B, R, B, R]],
  ["pick1", "pick", [B, R, R, B, B, R]],
  ["ban2", "ban", [R, B, R, B]],
  ["pick2", "pick", [R, B, B, R]],
];

export const DRAFT_ORDER: readonly DraftSlotSpec[] = Object.freeze(
  SEQUENCE.flatMap(([phase, type, sides]) => sides.map((side) => ({ phase, type, side }))).map(
    (s, i) => Object.freeze({ ...s, slot: i as DraftSlotIndex }),
  ),
);

/** 20 empty actions in draft order, with each side mapped to its team. */
export function createEmptyDraft(teams: { blueTeamId: TeamId; redTeamId: TeamId }): DraftAction[] {
  return DRAFT_ORDER.map((spec) => ({
    ...spec,
    teamId: spec.side === "blue" ? teams.blueTeamId : teams.redTeamId,
    championId: null,
  }));
}

/** First slot with no champion, or null when every slot is filled. */
export function nextOpenSlot(actions: readonly DraftAction[]): DraftSlotIndex | null {
  const open = [...actions].sort((a, b) => a.slot - b.slot).find((a) => a.championId === null);
  return open ? open.slot : null;
}
