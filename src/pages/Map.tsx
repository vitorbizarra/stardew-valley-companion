import { useEffect, useMemo, useRef, useState } from "react";
import { Choice, Loading, PageTitle, Panel, RefLink } from "../components/ui.tsx";
import { t } from "../i18n/index.ts";
import { MAP_SIZE } from "../import/maps.ts";
import { spriteUrl } from "../lib/api.ts";
import { useCompanion, useEntries } from "../lib/store.tsx";
import type { MapId } from "../lib/types.ts";
import { hotspots } from "../lib/worldmap.ts";
import type { Hotspot } from "../lib/worldmap.ts";

type Zoom = "whole" | "close";
/** Whole pixels, so the art stays crisp. */
const CLOSE_SCALE = 3;
const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

export function MapPage() {
  const { date, knowledge, route, openEntry, revision } = useCompanion();
  const locations = useEntries("location");
  const target = locations?.find((l) => l.id === route.targetId);
  const [chosenMap, setMap] = useState<MapId | null>(null);
  const [zoom, setZoom] = useState<Zoom>(route.targetId ? "close" : "whole");
  const [picked, setPicked] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);

  const map = chosenMap ?? target?.data.spot?.map ?? "Valley";
  const spots = useMemo(() => hotspots(locations ?? [], map), [locations, map]);
  const targetSpot = spots.find((s) => s.places.some((p) => p.id === route.targetId));
  const selected = spots.find((s) => s.key === picked) ?? targetSpot;

  useEffect(() => {
    const box = viewport.current;
    if (!box || !targetSpot || zoom !== "close") return;
    box.scrollLeft = (targetSpot.x + targetSpot.width / 2) * CLOSE_SCALE - box.clientWidth / 2;
    box.scrollTop = (targetSpot.y + targetSpot.height / 2) * CLOSE_SCALE - box.clientHeight / 2;
  }, [targetSpot, zoom]);

  if (!locations) return <Loading />;

  const image = map === "Valley" ? `map:Valley:${date?.season ?? 0}` : `map:${map}`;
  const imageKey = `${image}@${revision}`;
  const available = knowledge?.source === "game" && missing !== imageKey;
  const click = (spot: Hotspot) => {
    // Several places share a few spots; those list their pages instead.
    if (spot.places.length === 1) openEntry(spot.places[0]!.id);
    else setPicked(spot.key);
  };
  const shown = spots.find((s) => s.key === hovered) ?? selected;

  return (
    <div className="flex flex-col gap-3">
      <PageTitle>{t("Map")}</PageTitle>
      <div className="flex flex-wrap justify-between gap-2">
        <Choice
          label={t("Map")} value={map} onChange={(m) => { setMap(m); setPicked(null); }}
          options={[{ value: "Valley", label: t("Valley") }, { value: "GingerIsland", label: t("Ginger Island") }]}
        />
        {available && (
          <Choice label={t("Zoom")} value={zoom} onChange={setZoom} options={[{ value: "whole", label: t("Whole") }, { value: "close", label: t("Close up") }]} />
        )}
      </div>
      {available ? (
        <>
          <div ref={viewport} className="max-h-[420px] overflow-auto border-3 border-wood bg-ink">
            <div className="relative" style={{ width: zoom === "close" ? MAP_SIZE.width * CLOSE_SCALE : "100%" }}>
              <img
                key={imageKey} src={spriteUrl(image)} alt="" draggable={false} className="block w-full"
                width={MAP_SIZE.width} height={MAP_SIZE.height} onError={() => setMissing(imageKey)}
              />
              {spots.map((spot) => {
                const label = spot.places.map((p) => p.name).join(", ");
                return (
                  <button
                    key={spot.key} aria-label={label} title={label}
                    className={`map-spot ${spot === selected ? "map-spot-on" : ""}`}
                    style={{
                      left: percent(spot.x, MAP_SIZE.width), top: percent(spot.y, MAP_SIZE.height),
                      width: percent(spot.width, MAP_SIZE.width), height: percent(spot.height, MAP_SIZE.height),
                    }}
                    onClick={() => click(spot)}
                    onMouseEnter={() => setHovered(spot.key)} onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(spot.key)} onBlur={() => setHovered(null)}
                  />
                );
              })}
            </div>
          </div>
          <p className="min-h-[2.4em]">
            {shown ? shown.places.map((place, i) => (
              <span key={place.id}>{i > 0 && " · "}<RefLink to={place} /></span>
            )) : t("Point at a place to see its name, or click to open its page.")}
          </p>
        </>
      ) : (
        <p className="text-ink-soft">
          {t("The picture comes from your own copy of the game, which has not been imported. You can do that in Settings.")}
        </p>
      )}
      <Panel title={t("Places")}>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
          {spots.flatMap((s) => s.places).sort((a, b) => a.name.localeCompare(b.name)).map((place) => (
            <li key={place.id}><RefLink to={place} /></li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
