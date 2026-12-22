import { useState } from "react";
import { t } from "../i18n/index.ts";
import { DAYS_PER_SEASON, SEASONS } from "../lib/calendar.ts";
import { useCompanion } from "../lib/store.tsx";
import type { GameDate, Season } from "../lib/types.ts";
import { Choice } from "./ui.tsx";

/** Sets the in-game date by hand. */
export function DateEditor({ onSaved }: { onSaved?: () => void }) {
  const { date, setManualDate } = useCompanion();
  const [draft, setDraft] = useState<GameDate>(date ?? { year: 1, season: 0, day: 1 });
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void setManualDate(draft).then(onSaved);
      }}
    >
      <Choice<Season>
        label={t("Season")} value={draft.season} onChange={(season) => setDraft({ ...draft, season })}
        options={SEASONS.map((label, i) => ({ value: i as Season, label: t(label) }))}
      />
      <div className="flex items-end gap-2">
        <label className="w-20">{t("Day")}
          <input
            className="field" type="number" required min={1} max={DAYS_PER_SEASON} value={draft.day || ""}
            onChange={(e) => setDraft({ ...draft, day: e.target.valueAsNumber || 0 })}
          />
        </label>
        <label className="w-20">{t("Year")}
          <input
            className="field" type="number" required min={1} max={9999} value={draft.year || ""}
            onChange={(e) => setDraft({ ...draft, year: e.target.valueAsNumber || 0 })}
          />
        </label>
        <button className="btn btn-primary">{t("Set date")}</button>
      </div>
    </form>
  );
}
