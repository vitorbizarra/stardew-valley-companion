import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { t } from "../i18n/index.ts";
import { api } from "../lib/api.ts";
import type { SearchHit } from "../lib/api.ts";
import { bundleMatches } from "../lib/bundles.ts";
import { useCompanion } from "../lib/store.tsx";
import { KIND_LABELS, Slot } from "./ui.tsx";

export function SearchPalette({ onClose }: { onClose: () => void }) {
  const { openEntry, reportError, farmBundles } = useCompanion();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let current = true;
    // Local and fast enough to run on every keystroke.
    api.search(query).then((found) => {
      if (!current) return;
      // The index holds the standard bundles; show the farm's own instead.
      const own = farmBundles?.filter((b) => bundleMatches(b, query));
      const kept = own ? found.filter((h) => h.kind !== "bundle" || own.some((b) => b.id === h.id && b.name === h.name)) : found;
      const added = own?.filter((b) => !kept.some((h) => h.id === b.id)) ?? [];
      setHits([...kept, ...added]);
      setActive(0);
    }, reportError);
    return () => { current = false; };
  }, [query, farmBundles, reportError]);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const open = (hit: SearchHit | undefined) => {
    if (!hit) return;
    openEntry(hit.id);
    onClose();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    } else if (event.key === "Enter") {
      open(hits[active]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => Math.max(0, Math.min(hits.length - 1, i + step)));
    }
  };

  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-ink/60 p-4 pt-14" onMouseDown={onClose}>
      <div
        role="dialog" aria-label={t("Search")} className="parchment flex max-h-full flex-col p-3"
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown}
      >
        <input
          autoFocus className="field text-[1.15em]" placeholder={t("Search items, people, fish, places…")}
          role="combobox" aria-expanded={hits.length > 0} aria-controls="search-results" aria-label={t("Search the wiki")}
          aria-activedescendant={hits[active] ? `hit-${active}` : undefined}
          value={query} onChange={(e) => setQuery(e.target.value)}
        />
        <ul id="search-results" ref={list} role="listbox" aria-label={t("Results")} className="mt-2 min-h-0 overflow-y-auto">
          {hits.map((hit, i) => (
            <li
              key={hit.id} id={`hit-${i}`} role="option" aria-selected={i === active}
              className={`flex cursor-pointer items-center gap-2 p-1 ${i === active ? "bg-straw" : ""}`}
              onMouseMove={() => setActive(i)} onClick={() => open(hit)}
            >
              <Slot id={hit.id} kind={hit.kind} size={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{hit.name}</span>
                <span className="block truncate text-[0.85em] text-ink-soft">{hit.subtitle}</span>
              </span>
              <span className="text-[0.85em] text-ink-soft">{t(KIND_LABELS[hit.kind])}</span>
            </li>
          ))}
        </ul>
        {query.trim() && hits.length === 0 && <p className="mt-2">{t("Nothing found for “{query}”. Try fewer letters.", { query: query.trim() })}</p>}
      </div>
    </div>
  );
}
