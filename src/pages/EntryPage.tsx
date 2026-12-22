import { Fragment } from "react";
import type { ReactNode } from "react";
import { BundleChecklist } from "../components/BundleChecklist.tsx";
import { Icon } from "../components/Icon.tsx";
import { Facts, KIND_LABELS, Loading, Panel, RefLink, RefList, SeasonTags, Slot, Tag } from "../components/ui.tsx";
import { formatDay, formatSeasons, formatTime, routineFor } from "../lib/calendar.ts";
import { useCompanion, useEntriesById } from "../lib/store.tsx";
import type { Entry, EntryOf, ItemData, ItemSource, Ref } from "../lib/types.ts";
import { FISH_WEATHER, fishHours } from "./Fishing.tsx";

export function EntryPage({ id }: { id: string }) {
  const { documents, togglePin } = useCompanion();
  const found = useEntriesById([id]);
  if (!found) return <Loading />;
  const entry = found[0];
  if (!entry) return <p>This page is missing from the journal.</p>;
  const pinned = documents.pins.includes(id);
  return (
    <article className="flex flex-col gap-3">
      <header className="flex items-start gap-3">
        <Slot id={entry.id} kind={entry.kind} size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-[0.9em] text-ink-soft">{KIND_LABELS[entry.kind]}</p>
          <h1 className="text-[1.5em]">{entry.name}</h1>
          <p>{entry.subtitle}</p>
        </div>
        <button className={`btn px-1.5 ${pinned ? "btn-on" : ""}`} aria-pressed={pinned} title={pinned ? "Unpin" : "Pin to Today"} aria-label="Pin to Today" onClick={() => togglePin(id)}>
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
        <Panel title={entry.data.room}><BundleChecklist bundle={entry} /></Panel>
        {entry.data.reward && <Panel title="Reward"><RefList refs={[entry.data.reward]} /></Panel>}
      </>
    );
    default: return <ItemDetails id={entry.id} data={entry.data} />;
  }
}

function RefPanel({ title, refs }: { title: string; refs: Ref[] }) {
  return refs.length > 0 ? <Panel title={title}><RefList refs={refs} /></Panel> : null;
}

function NpcDetails({ npc }: { npc: EntryOf<"npc"> }) {
  const { date } = useCompanion();
  const { data } = npc;
  const routine = date ? routineFor(data.schedule, date) : undefined;
  return (
    <>
      <Facts
        rows={[
          ["Birthday", formatDay(data.birthday)],
          ["Lives at", data.home && <RefLink to={data.home} />],
          ["Romance", data.romance ? "Can be married" : "Friendship only"],
          ["Family", data.family.length > 0 ? data.family.map((f) => (f.relation ? `${f.name} (${f.relation})` : f.name)).join(", ") : undefined],
        ]}
      />
      <RefPanel title="Loved gifts" refs={data.loves} />
      <RefPanel title="Liked gifts" refs={data.likes} />
      <Panel title="Routine today">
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
              Times are when {npc.name} sets off. Rain, festivals, friendship and story events can change this.
            </p>
          </>
        ) : <p>{data.home ? `${npc.name} usually stays at home.` : "No routine is known."}</p>}
      </Panel>
      <Panel title="Friendship">
        <Facts
          rows={[
            ["One heart", "250 points"],
            ["Loved gift", "+80"],
            ["Liked gift", "+45"],
            ["Disliked gift", "−20"],
            ["Hated gift", "−40"],
            ["Talking", "+20 a day"],
            ["Limits", "1 gift a day, 2 a week. Birthday gifts count 8 times and ignore the weekly limit"],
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
          ["Where", place],
          ["Hours", opens !== undefined && closes !== undefined ? `${formatTime(opens)} – ${formatTime(closes)}` : undefined],
        ]}
      />
      <Panel title="Good to know">
        <ul className="flex flex-col gap-1">{tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
      </Panel>
    </>
  );
}

function LocationDetails({ location }: { location: EntryOf<"location"> }) {
  const { date, knowledge, showOnMap } = useCompanion();
  const { data } = location;
  const stockNow = data.stock.filter((s) => !date || !s.seasons || s.seasons.includes(date.season));
  return (
    <>
      <Facts rows={[["Region", data.region], ["Hours", data.hours], ["Closed", data.closed]]} />
      {data.spot && knowledge?.source === "game" && (
        <button className="btn self-start text-[0.85em]" onClick={() => showOnMap(location.id)}>
          <Icon name="map" size={16} /> Show on map
        </button>
      )}
      <RefPanel title="Lives here" refs={data.residents} />
      {stockNow.length > 0 && (
        <Panel title={date ? "Sold this season" : "Sold here"}>
          <ul>
            {stockNow.map((line) => (
              <li key={line.item.id} className="flex justify-between gap-2">
                <RefLink to={line.item} />
                <span className="shrink-0">{line.trade ? <RefLink to={line.trade} /> : line.price !== undefined ? `${line.price}g` : "Price varies"}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[0.9em] text-ink-soft">Some goods depend on the day, the year or your progress.</p>
        </Panel>
      )}
      <RefPanel title="Fish" refs={data.fish} />
      {data.forage.length > 0 && (
        <Panel title="Foraging">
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
          ["Sells for", data.price > 0 ? `${data.price}g` : undefined],
          ["Energy", data.energy !== undefined ? `${data.energy > 0 ? "+" : ""}${data.energy}` : undefined],
          ["Season", data.seasons.length > 0 ? <SeasonTags seasons={data.seasons} /> : undefined],
        ]}
      />
      {crop && (
        <Panel title="Growing">
          <Facts
            rows={[
              ["Seed", <RefLink key="seed" to={crop.seed} />],
              ["Seed price", crop.seedPrice !== undefined ? `${crop.seedPrice}g` : undefined],
              ["Grows in", `${crop.days} days`],
              ["Regrows", crop.regrow ? `Every ${crop.regrow} days` : "No"],
              ["Harvest", crop.yields > 1 ? `${crop.yields} per plant` : undefined],
              ["Planted in", crop.indoorOnly ? "Garden pots indoors, all year" : formatSeasons(crop.seasons)],
            ]}
          />
        </Panel>
      )}
      {fish && (
        <Panel title="Fishing">
          <Facts
            rows={[
              ["Hours", fish.trap ? undefined : fishHours(fish)],
              ["Weather", fish.trap ? undefined : FISH_WEATHER[fish.weather]],
              ["Difficulty", fish.difficulty !== undefined ? `${fish.difficulty} (${fish.behavior})` : undefined],
              ["Level", fish.minLevel ? `Fishing ${fish.minLevel} or higher` : undefined],
              ["Kind", fish.legendary ? "Legendary fish" : undefined],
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
        <Panel title={recipe.cooking ? "Cooking recipe" : "Crafting recipe"} action={recipe.yields > 1 && <Tag>Makes {recipe.yields}</Tag>}>
          <RefList refs={recipe.ingredients} />
          <p className="mt-2">Learn it: {recipe.unlock}</p>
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
  if (monsters.length > 0) lines.push(`Dropped by ${[...new Set(monsters)].join(", ")}`);
  return (
    <Panel title="Where to find it">
      {lines.length === 0
        ? <p>The game's data files do not say where this comes from.</p>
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
          {source.shop}{source.price !== undefined && `, ${source.price}g`}
          {source.trade && <>, for <RefLink to={source.trade} /></>}{when}
        </Fragment>
      );
    }
    case "forage": return `Foraging: ${source.place}${source.seasons ? ` (${formatSeasons(source.seasons)})` : ""}`;
    case "fishing": return `Fishing: ${source.place}`;
    case "harvest": return <>Grown from <RefLink to={source.from} /></>;
    case "craft": return "Made from a recipe";
    case "note": return source.text;
  }
}
