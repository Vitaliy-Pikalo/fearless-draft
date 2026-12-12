"use client";

import type { Champion, DraftAction, DraftSlotIndex, Game, Side } from "@/types/draft";
import { ChampionIcon } from "./ChampionIcon";

const SIDE_STYLE: Record<Side, { border: string; text: string; ring: string }> = {
  blue: { border: "border-sky-800", text: "text-sky-400", ring: "ring-sky-400" },
  red: { border: "border-rose-800", text: "text-rose-400", ring: "ring-rose-400" },
};

export function TeamColumn(props: {
  side: Side;
  teamName: string;
  game: Game;
  champions: Map<string, Champion>;
  version: string;
  selectedSlot: DraftSlotIndex | null;
  nextSlot: DraftSlotIndex | null;
  conflictSlots: Set<DraftSlotIndex>;
  onSelect: (slot: DraftSlotIndex) => void;
  onClear: (slot: DraftSlotIndex) => void;
  readOnly: boolean;
}) {
  const style = SIDE_STYLE[props.side];
  const mine = props.game.actions.filter((a) => a.side === props.side);
  const bans = mine.filter((a) => a.type === "ban");
  const picks = mine.filter((a) => a.type === "pick");

  return (
    <section aria-label={`${props.side} side`} className={`flex flex-col gap-3 rounded-lg border ${style.border} p-3`}>
      <h2 className={`text-sm font-semibold uppercase tracking-wide ${style.text}`}>
        {props.side} · {props.teamName}
      </h2>

      <div>
        <h3 className="mb-1 text-xs text-zinc-500">Bans</h3>
        <div className="grid grid-cols-5 gap-1">
          {bans.map((a) => (
            <Slot key={a.slot} action={a} compact {...props} ring={style.ring} />
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-xs text-zinc-500">Picks</h3>
        <div className="flex flex-col gap-1">
          {picks.map((a) => (
            <Slot key={a.slot} action={a} {...props} ring={style.ring} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Slot(props: {
  action: DraftAction;
  compact?: boolean;
  ring: string;
  champions: Map<string, Champion>;
  version: string;
  selectedSlot: DraftSlotIndex | null;
  nextSlot: DraftSlotIndex | null;
  conflictSlots: Set<DraftSlotIndex>;
  onSelect: (slot: DraftSlotIndex) => void;
  onClear: (slot: DraftSlotIndex) => void;
  readOnly: boolean;
}) {
  const { action: a } = props;
  const champ = a.championId ? props.champions.get(a.championId) : undefined;
  const selected = props.selectedSlot === a.slot;
  const conflict = props.conflictSlots.has(a.slot);
  const label = `${a.type === "ban" ? "Ban" : "Pick"} #${a.slot + 1}`;

  return (
    <div className="group relative">
      <button
        type="button"
        disabled={props.readOnly}
        onClick={() => props.onSelect(a.slot)}
        aria-pressed={selected}
        aria-label={`${label}${champ ? `: ${champ.name}` : ", empty"}`}
        title={label}
        className={[
          "relative flex w-full items-center gap-2 rounded border bg-zinc-900 text-left text-sm disabled:opacity-40",
          props.compact ? "aspect-square justify-center p-0.5" : "p-1.5",
          conflict ? "border-red-500" : "border-zinc-800",
          selected ? `ring-2 ${props.ring}` : props.nextSlot === a.slot ? "border-dashed border-zinc-500" : "",
        ].join(" ")}
      >
        {champ ? (
          <>
            <ChampionIcon
              version={props.version}
              id={champ.id}
              name={champ.name}
              size={props.compact ? 40 : 40}
              className={a.type === "ban" ? "grayscale" : ""}
            />
            {!props.compact && <span className="truncate">{champ.name}</span>}
          </>
        ) : a.championId ? (
          <span className="truncate text-xs">{a.championId}</span>
        ) : (
          <span className="flex h-10 items-center px-1 text-xs text-zinc-600">{props.compact ? a.slot + 1 : label}</span>
        )}
        {!props.compact && (a.alternatives?.length || a.note) ? (
          <span className="ml-auto flex shrink-0 items-center gap-1 pr-1" title={planTitle(a, props.champions)}>
            {a.alternatives?.map((id) => {
              const alt = props.champions.get(id);
              return alt ? (
                <ChampionIcon key={id} version={props.version} id={alt.id} name={alt.name} size={18} className="opacity-70" />
              ) : null;
            })}
            {a.note && <span aria-label="has note" className="text-xs text-zinc-400">✎</span>}
          </span>
        ) : null}
        {props.compact && (a.alternatives?.length || a.note) ? (
          <span className="absolute bottom-0 right-0 h-1.5 w-1.5 rounded-full bg-amber-400" title={planTitle(a, props.champions)} />
        ) : null}
      </button>
      {a.championId && !props.readOnly && (
        <button
          type="button"
          onClick={() => props.onClear(a.slot)}
          aria-label={`Clear ${label}`}
          className="absolute -right-1 -top-1 hidden h-5 w-5 rounded-full bg-zinc-700 text-xs leading-5 group-hover:block focus:block"
        >
          ×
        </button>
      )}
    </div>
  );
}

function planTitle(a: DraftAction, champions: Map<string, Champion>): string {
  const parts: string[] = [];
  if (a.alternatives?.length) {
    parts.push(`Backups: ${a.alternatives.map((id) => champions.get(id)?.name ?? id).join(" > ")}`);
  }
  if (a.note) parts.push(`Note: ${a.note}`);
  return parts.join("\n");
}
