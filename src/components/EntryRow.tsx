import type { ReactNode } from "react";
import { useCompanion } from "../lib/store.tsx";
import type { Entry } from "../lib/types.ts";
import { Slot } from "./ui.tsx";

export function EntryRow({ entry, detail, aside }: { entry: Entry; detail?: ReactNode; aside?: ReactNode }) {
  const { openEntry } = useCompanion();
  return (
    <li>
      <button
        className="flex w-full items-center gap-2 p-1 text-left font-body hover:bg-parchment-deep"
        onClick={() => openEntry(entry.id)}
      >
        <Slot id={entry.id} kind={entry.kind} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block font-pixel">{entry.name}</span>
          <span className="block text-[0.9em] text-ink-soft">{detail ?? entry.subtitle}</span>
        </span>
        {aside}
      </button>
    </li>
  );
}
