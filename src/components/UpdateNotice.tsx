import { useState } from "react";
import { t } from "../i18n/index.ts";
import { api } from "../lib/api.ts";
import { useCompanion } from "../lib/store.tsx";
import { Panel } from "./ui.tsx";

/** Offers a new version. Nothing is downloaded before the player asks for it. */
export function UpdateNotice() {
  const { update, reportError } = useCompanion();
  const [installing, setInstalling] = useState(false);
  const [later, setLater] = useState<string | null>(null);
  if (!update || later === update.version) return null;
  const install = () => {
    setInstalling(true);
    api.installUpdate().catch((error: unknown) => {
      setInstalling(false);
      reportError(t("Could not update. {error}", { error: String(error) }));
    });
  };
  return (
    <div className="mb-3" role="status">
      <Panel title={t("Version {version} is available", { version: update.version })}>
        {update.notes && <p className="max-h-40 overflow-y-auto whitespace-pre-line select-text">{update.notes}</p>}
        <p className="mt-1 text-[0.9em] text-ink-soft">{t("The app closes, updates and opens again. Your data is kept.")}</p>
        <div className="mt-2 flex gap-1">
          <button className="btn btn-primary" disabled={installing} onClick={install}>{t(installing ? "Updating…" : "Update")}</button>
          {!installing && <button className="btn" onClick={() => setLater(update.version)}>{t("Later")}</button>}
        </div>
      </Panel>
    </div>
  );
}
