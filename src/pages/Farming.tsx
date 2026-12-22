import { useState } from "react";
import { EntryRow } from "../components/EntryRow.tsx";
import { Choice, Loading, PageTitle } from "../components/ui.tsx";
import { harvestsLeft, SEASONS } from "../lib/calendar.ts";
import { useCompanion, useEntries } from "../lib/store.tsx";
import type { CropData, GameDate, Season } from "../lib/types.ts";

/** Profit per day for basic quality, sold raw, watered daily, without fertilizer or skills. */
function dailyProfit(crop: CropData, from: GameDate): number | undefined {
  const harvests = harvestsLeft(crop, from);
  if (crop.seedPrice === undefined || harvests === 0) return undefined;
  const days = crop.days + (crop.regrow ?? 0) * (harvests - 1);
  return (crop.sell * crop.yields * harvests - crop.seedPrice) / days;
}

export function Farming() {
  const { date } = useCompanion();
  const [season, setSeason] = useState<Season>(date?.season ?? 0);
  const all = useEntries("crop");
  const current = date?.season === season;
  // Other seasons are judged as if planted on their first day.
  const from: GameDate = current ? date : { year: 1, season, day: 1 };
  const crops = all
    ?.flatMap((entry) => {
      const crop = entry.data.crop;
      return crop?.seasons.includes(season) && !crop.indoorOnly
        ? [{ entry, crop, harvests: harvestsLeft(crop, from), profit: dailyProfit(crop, from) }]
        : [];
    })
    .sort((a, b) => Math.min(b.harvests, 1) - Math.min(a.harvests, 1) || (b.profit ?? -Infinity) - (a.profit ?? -Infinity) || 0);

  return (
    <div className="flex flex-col gap-3">
      <PageTitle>Farming</PageTitle>
      <Choice<Season>
        label="Season" value={season} onChange={setSeason}
        options={SEASONS.map((label, i) => ({ value: i as Season, label }))}
      />
      <p className="text-[0.9em] text-ink-soft">
        Best profit per day first, if planted {current ? "today" : "on day 1"}. Assumes daily watering, basic quality and no fertilizer.
      </p>
      {!crops ? <Loading /> : crops.length === 0 ? <p>No crops grow outdoors in {SEASONS[season]}.</p> : (
        <ul>
          {crops.map(({ entry, crop, harvests, profit }) => (
            <EntryRow
              key={entry.id} entry={entry}
              detail={
                <>
                  {crop.days} days{crop.regrow ? `, then every ${crop.regrow}` : ""} · sells for {crop.sell}g
                  {crop.seedPrice !== undefined && ` · seed ${crop.seedPrice}g`}
                  <br />
                  {harvests === 0
                    ? <span className="text-berry">Too late to plant this season</span>
                    : `${harvests} harvest${harvests > 1 ? "s" : ""} left`}
                </>
              }
              aside={profit !== undefined && <span className="shrink-0">{profit.toFixed(1)}g/day</span>}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
