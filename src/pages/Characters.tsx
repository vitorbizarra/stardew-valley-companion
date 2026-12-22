import { useState } from "react";
import { Choice, Loading, PageTitle, Sprite } from "../components/ui.tsx";
import { t } from "../i18n/index.ts";
import { formatDay } from "../lib/calendar.ts";
import { useCompanion, useEntries } from "../lib/store.tsx";

type Filter = "all" | "romance" | "birthday";

export function Characters() {
  const { openEntry } = useCompanion();
  const [filter, setFilter] = useState<Filter>("all");
  const all = useEntries("npc");
  const order = (npc: { data: { birthday: { season: number; day: number } } }) =>
    npc.data.birthday.season * 28 + npc.data.birthday.day;
  const npcs = filter === "birthday"
    ? all?.toSorted((a, b) => order(a) - order(b))
    : all?.filter((npc) => filter === "all" || npc.data.romance);
  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("Characters")}</PageTitle>
      <Choice<Filter>
        label={t("Show")} value={filter} onChange={setFilter}
        options={[
          { value: "all", label: t("Everyone") },
          { value: "romance", label: t("Can marry") },
          { value: "birthday", label: t("By birthday") },
        ]}
      />
      {!npcs ? <Loading /> : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
          {npcs.map((npc) => (
            <li key={npc.id}>
              <button className="btn h-full w-full flex-col gap-1 p-2" onClick={() => openEntry(npc.id)}>
                <Sprite id={npc.id} size={64} />
                <span>{npc.name}</span>
                <span className="font-body text-[0.85em] text-ink-soft">{formatDay(npc.data.birthday)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
