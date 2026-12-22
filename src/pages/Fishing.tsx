import { useState } from "react";
import { EntryRow } from "../components/EntryRow.tsx";
import { Check, Loading, PageTitle, SeasonTags } from "../components/ui.tsx";
import { t } from "../i18n/index.ts";
import { formatTime } from "../lib/calendar.ts";
import { useCompanion, useEntries } from "../lib/store.tsx";
import type { FishData, Season } from "../lib/types.ts";

export function fishHours(fish: FishData): string {
  return fish.times.length === 0
    ? t("Any time")
    : fish.times.map(([from, to]) => `${formatTime(from)} – ${formatTime(to)}`).join(", ");
}

export const FISH_WEATHER = { sunny: "Sunny days", rainy: "Rainy days", both: "Any weather" } as const;

export function Fishing() {
  const { date } = useCompanion();
  const [seasonOnly, setSeasonOnly] = useState(date !== null);
  const [traps, setTraps] = useState(false);
  const all = useEntries("fish");

  const inSeason = (fish: FishData, season: Season) => fish.places.some((p) => p.seasons.includes(season));

  const shown = all?.filter(({ data: { fish } }) => fish && fish.trap === traps && (!seasonOnly || !date || inSeason(fish, date.season)));
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("Fishing")}</PageTitle>
      <div>
        {date && (
          <Check
            label={t("Only fish in season")} checked={seasonOnly} onChange={setSeasonOnly}
          />
        )}
        <Check label={t("Show crab pot catches")} checked={traps} onChange={setTraps} />
      </div>
      {!shown ? <Loading /> : shown.length === 0 ? <p>{t("No fish match.")}</p> : (
        <ul>
          {shown.map((entry) => {
            const fish = entry.data.fish!;
            const places = fish.places.filter((p) => !seasonOnly || !date || p.seasons.includes(date.season)).map((p) => p.place);
            return (
              <EntryRow
                key={entry.id} entry={entry}
                detail={fish.trap ? places.join(", ") : (
                  <>
                    {places.join(", ") || t("Special catch")}
                    <br />
                    {fishHours(fish)} · {t(FISH_WEATHER[fish.weather])}
                  </>
                )}
                aside={
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {!seasonOnly && <SeasonTags seasons={entry.data.seasons} />}
                    {fish.difficulty !== undefined && <span className="text-[0.9em]">{t("Difficulty {level}", { level: fish.difficulty })}</span>}
                    {fish.legendary && <span className="text-[0.9em] text-berry">{t("Legendary")}</span>}
                  </span>
                }
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
