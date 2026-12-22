import { api } from "../lib/api.ts";
import { formatDay, weekday } from "../lib/calendar.ts";
import { useCompanion } from "../lib/store.tsx";
import { Icon } from "./Icon.tsx";

const SOURCE_LABELS = { save: "From your latest save", manual: "Date set by hand" };

/** The date plaque, which is also the handle for moving the window. */
export function TitleBar({ onSearch }: { onSearch: () => void }) {
  const { game, settings, goTo, reportError } = useCompanion();
  const snapshot = game.snapshot;
  return (
    <header data-tauri-drag-region className="flex cursor-move items-center gap-1.5">
      {snapshot ? (
        <div
          data-tauri-drag-region title={`${SOURCE_LABELS[snapshot.source]}. Drag to move`}
          className="flex min-w-0 flex-1 items-baseline gap-2 plaque px-2.5 pt-1 pb-1.5 font-pixel"
        >
          <span className="pointer-events-none shrink-0 text-[1.1em] font-semibold">
            {weekday(snapshot.date.day)}, {formatDay(snapshot.date)}
          </span>
          <span className="pointer-events-none truncate">
            Year {snapshot.date.year}
          </span>
        </div>
      ) : (
        <button className="btn btn-primary mr-6 flex-1" onClick={() => goTo("home")}>Set today's date</button>
      )}
      <button className="btn px-1.5" title="Search (Ctrl+K)" aria-label="Search" onClick={onSearch}>
        <Icon name="search" size={26} accent="#fff6da" />
      </button>
      <button
        className="btn px-1.5" aria-label="Let clicks through to the game"
        title={`Let clicks through to the game (${settings.clickThroughShortcut})`}
        onClick={() => api.enableClickThrough().catch(reportError)}
      >
        <Icon name="ghost" size={26} accent="#fff6da" />
      </button>
      <button
        className="btn btn-bare px-1.5" aria-label="Hide" title={`Hide (${settings.toggleShortcut})`}
        onClick={() => api.hideOverlay().catch(reportError)}
      >
        <Icon name="close" size={36} />
      </button>
    </header>
  );
}
