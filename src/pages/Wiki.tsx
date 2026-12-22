import { useMemo, useState } from "react";
import { EntryRow } from "../components/EntryRow.tsx";
import { Choice, Loading, PageTitle } from "../components/ui.tsx";
import { useEntries } from "../lib/store.tsx";
import type { Kind } from "../lib/types.ts";

type Section = "all" | "item" | "recipe" | "crop" | "fish" | "location" | "event";
const SECTIONS: { value: Section; label: string }[] = [
  { value: "all", label: "All items" },
  { value: "item", label: "Materials" },
  { value: "recipe", label: "Recipes" },
  { value: "crop", label: "Crops" },
  { value: "fish", label: "Fish" },
  { value: "location", label: "Places" },
  { value: "event", label: "Events" },
];
const PAGE_SIZE = 60;

export function Wiki() {
  const [section, setSection] = useState<Section>("all");
  const [filter, setFilter] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const kinds: Kind[] = section === "all" ? ["item", "recipe", "crop", "fish"] : [section];
  const entries = useEntries(...kinds);

  const matches = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return entries?.filter((e) => {
      const text = `${e.name} ${e.subtitle}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [entries, filter]);

  return (
    <div className="flex flex-col gap-3">
      <PageTitle>Wiki</PageTitle>
      <Choice label="Section" value={section} options={SECTIONS} onChange={(s) => { setSection(s); setShown(PAGE_SIZE); }} />
      <input
        className="field" placeholder="Filter by name or type" aria-label="Filter by name or type"
        value={filter} onChange={(e) => { setFilter(e.target.value); setShown(PAGE_SIZE); }}
      />
      {!matches ? <Loading /> : matches.length === 0 ? <p>Nothing here matches “{filter.trim()}”.</p> : (
        <>
          <ul>{matches.slice(0, shown).map((entry) => <EntryRow key={entry.id} entry={entry} />)}</ul>
          {matches.length > shown && (
            <button className="btn self-center" onClick={() => setShown(shown + PAGE_SIZE)}>
              Show more ({matches.length - shown} left)
            </button>
          )}
        </>
      )}
    </div>
  );
}
