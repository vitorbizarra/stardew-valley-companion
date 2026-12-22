import { useCompanion } from "../lib/store.tsx";
import type { EntryOf } from "../lib/types.ts";
import { Check, RefLink, SeasonTags, Sprite } from "./ui.tsx";

const slotKey = (bundleId: string, index: number) => `${bundleId}#${index}`;

export const bundleDone = (bundle: EntryOf<"bundle">, progress: string[]): boolean =>
  bundle.data.items.filter((_, i) => progress.includes(slotKey(bundle.id, i))).length >= bundle.data.needed;

export function BundleChecklist({ bundle }: { bundle: EntryOf<"bundle"> }) {
  const { documents, updateDocument, date } = useCompanion();
  const { items, needed } = bundle.data;
  return (
    <div>
      {needed < items.length && <p className="text-[0.9em] text-ink-soft">Any {needed} of these:</p>}
      <ul>
        {items.map((item, i) => {
          const key = slotKey(bundle.id, i);
          const outOfSeason = date !== null && item.seasons.length > 0 && !item.seasons.includes(date.season);
          return (
            <li key={key} className="flex items-center gap-2">
              <Check
                label={<span className="sr-only">{item.name} donated</span>}
                checked={documents.bundleProgress.includes(key)}
                onChange={(on) => updateDocument("bundleProgress", (all) => (on ? [...all, key] : all.filter((k) => k !== key)))}
              />
              {item.id && <Sprite id={item.id} size={22} />}
              <span className="flex-1"><RefLink to={item} />{item.quality && ` (${item.quality} quality)`}</span>
              {outOfSeason && <SeasonTags seasons={item.seasons} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
