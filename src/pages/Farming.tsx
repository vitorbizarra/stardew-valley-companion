import { useState } from "react";
import { EntryRow } from "../components/EntryRow.tsx";
import { Choice, Loading, PageTitle } from "../components/ui.tsx";
import { gold, t } from "../i18n/index.ts";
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
      <PageTitle>{t("Farming")}</PageTitle>
      <Choice<Season>
        label={t("Season")} value={season} onChange={setSeason}
        options={SEASONS.map((label, i) => ({ value: i as Season, label: t(label) }))}
      />
      <p className="text-[0.9em] text-ink-soft">
        {current
          ? t("Best profit per day first, if planted today. Assumes daily watering, basic quality and no fertilizer.")
          : t("Best profit per day first, if planted on day 1. Assumes daily watering, basic quality and no fertilizer.")}
      </p>
      {!crops ? <Loading /> : crops.length === 0 ? <p>{t("No crops grow outdoors in {season}.", { season: t(SEASONS[season]) })}</p> : (
        <ul>
          {crops.map(({ entry, crop, harvests, profit }) => (
            <EntryRow
              key={entry.id} entry={entry}
              detail={
                <>
                  {crop.regrow ? t("{days} days, then every {regrow}", { days: crop.days, regrow: crop.regrow }) : t("{days} days", { days: crop.days })}
                  {" · "}{t("sells for {price}", { price: gold(crop.sell) })}
                  {crop.seedPrice !== undefined && ` · ${t("seed {price}", { price: gold(crop.seedPrice) })}`}
                  <br />
                  {harvests === 0
                    ? <span className="text-berry">{t("Too late to plant this season")}</span>
                    : harvests === 1 ? t("1 harvest left") : t("{count} harvests left", { count: harvests })}
                </>
              }
              aside={profit !== undefined && <span className="shrink-0">{t("{price}/day", { price: gold(Number(profit.toFixed(1)), undefined, 1) })}</span>}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
