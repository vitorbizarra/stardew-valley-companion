import { t, tData } from "../i18n/index.ts";
import { useCompanion } from "../lib/store.tsx";
import type { EntryOf } from "../lib/types.ts";
import { Check, RefLink, SeasonTags, Sprite } from "./ui.tsx";

type Bundle = EntryOf<"bundle">;

/** Donations: what the save says, plus what the player ticked since. */
export function useBundleProgress() {
  const { game, documents, updateDocument } = useCompanion();
  const snapshot = game.snapshot;
  const saved = new Map(snapshot?.bundles.map((b) => [`bundle:${b.key}`, b.donated]));
  // Farms can ask for different items in the same slot, so each keeps its own ticks.
  const scope = saved.size > 0 && snapshot?.saveId ? `${snapshot.saveId}/` : "";
  const slotKey = (bundle: Bundle, index: number) => `${scope}${bundle.id}#${index}`;

  const inSave = (bundle: Bundle, index: number) => saved.get(bundle.id)?.[index] ?? false;
  const donated = (bundle: Bundle, index: number) =>
    inSave(bundle, index) || documents.bundleProgress.includes(slotKey(bundle, index));
  const done = (bundle: Bundle) => bundle.data.items.filter((_, i) => donated(bundle, i)).length >= bundle.data.needed;
  const tick = (bundle: Bundle, index: number, on: boolean) => {
    const key = slotKey(bundle, index);
    updateDocument("bundleProgress", (all) => (on ? [...all, key] : all.filter((k) => k !== key)));
  };
  return { inSave, donated, done, tick };
}

export function BundleChecklist({ bundle }: { bundle: Bundle }) {
  const { date } = useCompanion();
  const { inSave, donated, tick } = useBundleProgress();
  const { items, needed } = bundle.data;
  return (
    <div>
      {needed < items.length && <p className="text-[0.9em] text-ink-soft">{t("Any {count} of these:", { count: needed })}</p>}
      <ul>
        {items.map((item, i) => {
          const outOfSeason = date !== null && item.seasons.length > 0 && !item.seasons.includes(date.season);
          return (
            <li key={i} className="flex items-center gap-2">
              <Check
                label={<span className="sr-only">{t("{item} donated", { item: item.name })}</span>}
                checked={donated(bundle, i)}
                disabled={inSave(bundle, i)}
                onChange={(on) => tick(bundle, i, on)}
              />
              {item.id && <Sprite id={item.id} size={22} />}
              <span className="flex-1"><RefLink to={item} />{item.quality && ` (${t("{quality} quality", { quality: tData(item.quality) })})`}</span>
              {outOfSeason && <SeasonTags seasons={item.seasons} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
