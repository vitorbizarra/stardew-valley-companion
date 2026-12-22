import { Fragment } from "react";
import type { ReactNode } from "react";
import { BundleChecklist } from "../components/BundleChecklist.tsx";
import { Icon } from "../components/Icon.tsx";
import { Facts, KIND_LABELS, Loading, Panel, RefLink, RefList, SeasonTags, Slot, Tag } from "../components/ui.tsx";
import { gold, t, tData } from "../i18n/index.ts";
import type { Message } from "../i18n/index.ts";
import { formatDay, formatSeasons, formatTime, routineFor, spouseRoutineFor } from "../lib/calendar.ts";
import { useCompanion, useEntriesById } from "../lib/store.tsx";
import type { Entry, EntryOf, ItemData, ItemSource, Ref } from "../lib/types.ts";
import { FISH_WEATHER, fishHours } from "./Fishing.tsx";

export function EntryPage({ id }: { id: string }) {
  const { documents, togglePin } = useCompanion();
  const found = useEntriesById([id]);
  if (!found) return <Loading />;
  const entry = found[0];
  if (!entry) return <p>{t("This page is missing from the journal.")}</p>;
  const pinned = documents.pins.includes(id);
  return (
    <article className="flex flex-col gap-3">
      <header className="flex items-start gap-3">
        <Slot id={entry.id} kind={entry.kind} size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-[0.9em] text-ink-soft">{t(KIND_LABELS[entry.kind])}</p>
          <h1 className="text-[1.5em]">{entry.name}</h1>
          <p>{entry.subtitle}</p>
        </div>
        <button className={`btn px-1.5 ${pinned ? "btn-on" : ""}`} aria-pressed={pinned} title={t(pinned ? "Unpin" : "Pin to Today")} aria-label={t("Pin to Today")} onClick={() => togglePin(id)}>
          <Icon name="pin" accent="#fff6da" />
        </button>
      </header>
      {entry.description && <p className="select-text">{entry.description}</p>}
      <Details entry={entry} />
    </article>
  );
}

function Details({ entry }: { entry: Entry }) {
  switch (entry.kind) {
    case "npc": return <NpcDetails npc={entry} />;
    case "event": return <EventDetails event={entry} />;
    case "location": return <LocationDetails location={entry} />;
    case "bundle": return (
      <>
        <Panel title={tData(entry.data.room)}><BundleChecklist bundle={entry} /></Panel>
        {entry.data.reward && <Panel title={t("Reward")}><RefList refs={[entry.data.reward]} /></Panel>}
      </>
    );
    default: return <ItemDetails id={entry.id} data={entry.data} />;
  }
}

function RefPanel({ title, refs }: { title: Message; refs: Ref[] }) {
  return refs.length > 0 ? <Panel title={t(title)}><RefList refs={refs} /></Panel> : null;
}

function NpcDetails({ npc }: { npc: EntryOf<"npc"> }) {
  const { date, game } = useCompanion();
  const { data } = npc;
  const { spouse, raining } = game.snapshot ?? { spouse: null, raining: null };
  const married = npc.id === `npc:${spouse}`;
  const routine = !date ? undefined
    : married ? spouseRoutineFor(spouse!, data.schedule, date, raining) : routineFor(data.schedule, date);
  return (
    <>
      <Facts
        rows={[
          [t("Birthday"), formatDay(data.birthday)],
          [t("Lives at"), married ? tData("Your farmhouse") : data.home && <RefLink to={data.home} />],
          [t("Romance"), t(married ? (data.romance ? "Your spouse" : "Lives with you") : data.romance ? "Can be married" : "Friendship only")],
          [t("Family"), data.family.length > 0 ? data.family.map((f) => (f.relation ? `${f.name} (${f.relation})` : f.name)).join(", ") : undefined],
        ]}
      />
      <RefPanel title="Loved gifts" refs={data.loves} />
      <RefPanel title="Liked gifts" refs={data.likes} />
      <Panel title={t("Routine today")}>
        {routine ? (
          <>
            <ul>
              {routine.map((stop) => (
                <li key={`${stop.time}-${stop.place}`}>
                  <span className="inline-block w-24">{formatTime(stop.time)}</span> {stop.place}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[0.9em] text-ink-soft">
              {married && raining === null && `${t("In rain, {name} only leaves home to work.", { name: npc.name })} `}
              {t("Times are when {name} sets off. Rain, festivals, friendship and story events can change this.", { name: npc.name })}
            </p>
          </>
        ) : <p>{married ? t("{name} stays at home or around the farm today.", { name: npc.name }) : data.home ? t("{name} usually stays at home.", { name: npc.name }) : t("No routine is known.")}</p>}
      </Panel>
      <Panel title={t("Friendship")}>
        <Facts
          rows={[
            [t("One heart"), t("{points} points", { points: 250 })],
            [t("Loved gift"), "+80"],
            [t("Liked gift"), "+45"],
            [t("Disliked gift"), "−20"],
            [t("Hated gift"), "−40"],
            [t("Talking"), t("+20 a day")],
            [t("Limits"), t("1 gift a day, 2 a week. Birthday gifts count 8 times and ignore the weekly limit")],
          ]}
        />
      </Panel>
      <RefPanel title="Neutral gifts" refs={data.neutral} />
      <RefPanel title="Disliked gifts" refs={data.dislikes} />
      <RefPanel title="Hated gifts" refs={data.hates} />
    </>
  );
}

function EventDetails({ event }: { event: EntryOf<"event"> }) {
  const { opens, closes, place, tips } = event.data;
  return (
    <>
      <Facts
        rows={[
          [t("Where"), place],
          [t("Hours"), opens !== undefined && closes !== undefined ? `${formatTime(opens)} – ${formatTime(closes)}` : undefined],
        ]}
      />
      <Panel title={t("Good to know")}>
        <ul className="flex flex-col gap-1">{tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
      </Panel>
    </>
  );
}

function LocationDetails({ location }: { location: EntryOf<"location"> }) {
  const { date, game, knowledge, showOnMap } = useCompanion();
  const { data } = location;
  const residents = data.residents.filter((npc) => npc.id !== `npc:${game.snapshot?.spouse}`);
  const stockNow = data.stock.filter((s) => !date || !s.seasons || s.seasons.includes(date.season));
  return (
    <>
      <Facts rows={[[t("Region"), data.region], [t("Hours"), data.hours], [t("Closed"), data.closed]]} />
      {data.spot && knowledge?.source === "game" && (
        <button className="btn self-start text-[0.85em]" onClick={() => showOnMap(location.id)}>
          <Icon name="map" size={16} /> {t("Show on map")}
        </button>
      )}
      <RefPanel title="Lives here" refs={residents} />
      {stockNow.length > 0 && (
        <Panel title={t(date ? "Sold this season" : "Sold here")}>
          <ul>
            {stockNow.map((line) => (
              <li key={line.item.id} className="flex justify-between gap-2">
                <RefLink to={line.item} />
                <span className="shrink-0">{line.trade ? <RefLink to={line.trade} /> : line.price !== undefined ? gold(line.price) : t("Price varies")}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[0.9em] text-ink-soft">{t("Some goods depend on the day, the year or your progress.")}</p>
        </Panel>
      )}
      <RefPanel title="Fish (plural)" refs={data.fish} />
      {data.forage.length > 0 && (
        <Panel title={t("Foraging")}>
          <ul>
            {data.forage.map((line) => (
              <li key={line.item.id} className="flex justify-between gap-2">
                <RefLink to={line.item} /><SeasonTags seasons={line.seasons} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function ItemDetails({ id, data }: { id: string; data: ItemData }) {
  const { farmBundles } = useCompanion();
  const bundles = farmBundles?.filter((b) => b.data.items.some((i) => i.id === id)).map((b) => ({ id: b.id, name: b.name }))
    ?? data.bundles;
  const { fish, crop, recipe } = data;
  return (
    <>
      <Facts
        rows={[
          [t("Sells for"), data.price > 0 ? gold(data.price) : undefined],
          [t("Energy"), data.energy !== undefined ? `${data.energy > 0 ? "+" : ""}${data.energy}` : undefined],
          [t("Season"), data.seasons.length > 0 ? <SeasonTags seasons={data.seasons} /> : undefined],
        ]}
      />
      {crop && (
        <Panel title={t("Growing")}>
          <Facts
            rows={[
              [t("Seed"), <RefLink key="seed" to={crop.seed} />],
              [t("Seed price"), crop.seedPrice !== undefined ? gold(crop.seedPrice) : undefined],
              [t("Grows in"), t("{days} days", { days: crop.days })],
              [t("Regrows"), crop.regrow ? t("Every {days} days", { days: crop.regrow }) : t("No")],
              [t("Harvest"), crop.yields > 1 ? t("{count} per plant", { count: crop.yields }) : undefined],
              [t("Planted in"), crop.indoorOnly ? t("Garden pots indoors, all year") : formatSeasons(crop.seasons)],
            ]}
          />
        </Panel>
      )}
      {fish && (
        <Panel title={t("Fishing")}>
          <Facts
            rows={[
              [t("Hours"), fish.trap ? undefined : fishHours(fish)],
              [t("Weather"), fish.trap ? undefined : t(FISH_WEATHER[fish.weather])],
              [t("Difficulty"), fish.difficulty !== undefined ? `${fish.difficulty} (${tData(fish.behavior ?? "")})` : undefined],
              [t("Level"), fish.minLevel ? t("Fishing {level} or higher", { level: fish.minLevel }) : undefined],
              [t("Kind"), fish.legendary ? t("Legendary fish") : undefined],
            ]}
          />
          <ul className="mt-2">
            {fish.places.map((p) => (
              <li key={p.place} className="flex justify-between gap-2">{p.place}<SeasonTags seasons={p.seasons} /></li>
            ))}
          </ul>
        </Panel>
      )}
      {recipe && (
        <Panel title={t(recipe.cooking ? "Cooking recipe" : "Crafting recipe")} action={recipe.yields > 1 && <Tag>{t("Makes {count}", { count: recipe.yields })}</Tag>}>
          <RefList refs={recipe.ingredients} />
          <p className="mt-2">{t("Learn it: {how}", { how: recipe.unlock })}</p>
        </Panel>
      )}
      {!fish && <Sources sources={data.sources} />}
      <RefPanel title="Used in" refs={data.usedIn} />
      <RefPanel title="Bundles" refs={bundles} />
      <RefPanel title="Loved by" refs={data.lovedBy} />
    </>
  );
}

function Sources({ sources }: { sources: ItemSource[] }) {
  const monsters = sources.flatMap((s) => (s.type === "monster" ? [s.monster] : []));
  const lines = sources.filter((s) => s.type !== "monster").map(describeSource);
  if (monsters.length > 0) lines.push(t("Dropped by {monsters}", { monsters: [...new Set(monsters)].join(", ") }));
  return (
    <Panel title={t("Where to find it")}>
      {lines.length === 0
        ? <p>{t("The game's data files do not say where this comes from.")}</p>
        : <ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>}
    </Panel>
  );
}

function describeSource(source: Exclude<ItemSource, { type: "monster" }>): ReactNode {
  switch (source.type) {
    case "shop": {
      const when = source.seasons ? ` (${formatSeasons(source.seasons)})` : "";
      return (
        <Fragment>
          {source.shop}{source.price !== undefined && `, ${gold(source.price)}`}
          {source.trade && <>{t(", for ")}<RefLink to={source.trade} /></>}{when}
        </Fragment>
      );
    }
    case "forage": return `${t("Foraging: {place}", { place: source.place })}${source.seasons ? ` (${formatSeasons(source.seasons)})` : ""}`;
    case "fishing": return t("Fishing: {place}", { place: source.place });
    case "harvest": return <>{t("Grown from ")}<RefLink to={source.from} /></>;
    case "craft": return t("Made from a recipe");
    case "note": return source.text;
  }
}
