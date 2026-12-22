import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Icon } from "./components/Icon.tsx";
import type { IconName } from "./components/Icon.tsx";
import { SearchPalette } from "./components/SearchPalette.tsx";
import { TitleBar } from "./components/TitleBar.tsx";
import { UpdateNotice } from "./components/UpdateNotice.tsx";
import { t } from "./i18n/index.ts";
import type { Message } from "./i18n/index.ts";
import { api } from "./lib/api.ts";
import { useCompanion } from "./lib/store.tsx";
import type { Page } from "./lib/store.tsx";
import { CalendarPage } from "./pages/Calendar.tsx";
import { Characters } from "./pages/Characters.tsx";
import { Community } from "./pages/Community.tsx";
import { EntryPage } from "./pages/EntryPage.tsx";
import { Farming } from "./pages/Farming.tsx";
import { Fishing } from "./pages/Fishing.tsx";
import { Home } from "./pages/Home.tsx";
import { MapPage } from "./pages/Map.tsx";
import { SettingsPage } from "./pages/Settings.tsx";
import { Wiki } from "./pages/Wiki.tsx";

const PAGES: { page: Page; label: Message; icon: IconName; view: () => ReactNode }[] = [
  { page: "home", label: "Today", icon: "home", view: Home },
  { page: "wiki", label: "Wiki", icon: "book", view: Wiki },
  { page: "map", label: "Map", icon: "map", view: MapPage },
  { page: "characters", label: "Characters", icon: "people", view: Characters },
  { page: "calendar", label: "Calendar", icon: "calendar", view: CalendarPage },
  { page: "fishing", label: "Fishing", icon: "fish", view: Fishing },
  { page: "farming", label: "Farming", icon: "crop", view: Farming },
  { page: "community", label: "Community Center", icon: "bundle", view: Community },
  { page: "settings", label: "Settings", icon: "gear", view: SettingsPage },
];

export function App() {
  const { settings, gameArt, route, canGoBack, goTo, goBack, error, clearError, reportError } = useCompanion();
  const [searching, setSearching] = useState(false);
  const [clickThrough, setClickThrough] = useState(false);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("readable-font", settings.readableFont);
  }, [settings.readableFont]);

  useEffect(() => {
    document.documentElement.classList.toggle("game-art", gameArt);
  }, [gameArt]);

  useEffect(() => {
    const unlisten = listen<boolean>("click-through", (event) => setClickThrough(event.payload));
    return () => void unlisten.then((stop) => stop());
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearching(true);
      } else if (event.key === "Escape" && !searching) {
        if (canGoBack) goBack();
        else api.hideOverlay().catch(reportError);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searching, canGoBack, goBack, reportError]);

  useEffect(() => {
    // Newer WebView2 versions return a promise here, which an effect must not.
    void main.current?.scrollTo(0, 0);
  }, [route]);

  const View = PAGES.find((p) => p.page === route.page)!.view;

  return (
    <div className="h-full p-px" style={{ opacity: clickThrough ? Math.min(settings.opacity, 0.7) : settings.opacity }}>
      <div className="wood-frame relative flex h-[calc(100%-12px)] flex-col gap-1.5 p-1.5">
        <TitleBar onSearch={() => setSearching(true)} />
        {clickThrough && (
          <p className="bg-ink px-2 py-1 text-center text-parchment" role="status">
            {t("Clicks go to the game. {keys} to use the journal again.", { keys: settings.clickThroughShortcut })}
          </p>
        )}
        <div className="flex min-h-0 flex-1 gap-1.5">
          <nav aria-label={t("Sections")} className="flex w-12 shrink-0 flex-col gap-1">
            {PAGES.map(({ page, label, icon }) => (
              <button
                key={page} title={t(label)} aria-label={t(label)} aria-current={route.page === page ? "page" : undefined}
                className={`btn h-11 min-h-8 shrink px-0 ${route.page === page ? "btn-on" : ""}`}
                onClick={() => goTo(page)}
              >
                <Icon name={icon} size={32} accent={route.page === page ? "#fff6da" : "#e29a3c"} />
              </button>
            ))}
          </nav>
          <main ref={main} className="parchment min-w-0 flex-1 overflow-y-auto p-3 pb-5">
            {error && (
              <div role="alert" className="mb-3 flex items-start justify-between gap-2 border-3 border-berry bg-[#ffd9c0] p-2">
                <span className="select-text">{error}</span>
                <button aria-label={t("Dismiss error")} onClick={clearError}><Icon name="close" size={24} /></button>
              </div>
            )}
            <UpdateNotice />
            {canGoBack && (
              <button className="btn mb-3 text-[0.85em]" onClick={goBack}><Icon name="back" size={24} /> {t("Back")}</button>
            )}
            {route.entryId ? <EntryPage key={route.entryId} id={route.entryId} /> : <View />}
          </main>
        </div>
        <div
          aria-hidden="true" title={t("Resize")}
          className="resize-grip absolute -right-1 -bottom-1 size-4 cursor-nwse-resize border-r-4 border-b-4 border-straw"
          onMouseDown={() => { getCurrentWindow().startResizeDragging("SouthEast").catch(reportError); }}
        />
        {searching && <SearchPalette onClose={() => setSearching(false)} />}
      </div>
    </div>
  );
}
