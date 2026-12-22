import { useState } from "react";
import type { ReactNode } from "react";
import { t } from "../i18n/index.ts";
import type { Message } from "../i18n/index.ts";
import { spriteUrl } from "../lib/api.ts";
import { SEASONS } from "../lib/calendar.ts";
import { useCompanion } from "../lib/store.tsx";
import type { Kind, Ref, Season } from "../lib/types.ts";
import { Icon } from "./Icon.tsx";
import type { IconName } from "./Icon.tsx";

const KIND_ICONS: Record<Kind, IconName> = {
  npc: "people", item: "chest", fish: "fish", crop: "crop",
  recipe: "pot", location: "map", event: "star", bundle: "bundle",
};
export const KIND_LABELS: Record<Kind, Message> = {
  npc: "Character", item: "Item", fish: "Fish", crop: "Crop",
  recipe: "Recipe", location: "Location", event: "Event", bundle: "Bundle",
};

/**
 * Game art when the player's copy has been imported, otherwise this app's own
 * icon for that kind of entry. Item ids do not carry a kind, so callers that
 * know better pass one.
 */
export function Sprite({ id, kind, size = 32 }: { id: string; kind?: Kind; size?: number }) {
  const { knowledge, revision } = useCompanion();
  const key = `${id}@${revision}`;
  const [missing, setMissing] = useState<string | null>(null);
  const fallback = kind ?? (id.split(":")[0] as Kind);
  if (knowledge?.source !== "game" || missing === key || fallback === "location" || fallback === "bundle") {
    return <Icon name={KIND_ICONS[fallback]} size={size} />;
  }
  return (
    <img
      key={key} src={spriteUrl(id)} alt="" loading="lazy" draggable={false}
      style={{ width: size, height: size, objectFit: "contain" }}
      onError={() => setMissing(key)}
    />
  );
}

export function Slot({ id, kind, size = 32 }: { id: string; kind?: Kind; size?: number }) {
  return (
    <span className="slot" style={{ width: size + 12, height: size + 12 }}>
      <Sprite id={id} size={size} {...(kind ? { kind } : {})} />
    </span>
  );
}

export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel p-3">
      {(title || action) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          {title && <h2 className="text-[1.05em]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-[1.4em]">{children}</h1>
      {aside}
    </div>
  );
}

/** A link to another entry, or plain text when it has none. */
export function RefLink({ to }: { to: Ref }) {
  const { openEntry } = useCompanion();
  const label = `${to.name}${to.count ? ` ×${to.count}` : ""}`;
  return to.id ? <button className="link" onClick={() => openEntry(to.id!)}>{label}</button> : <span>{label}</span>;
}

export function RefList({ refs, limit = 14 }: { refs: Ref[]; limit?: number }) {
  const [open, setOpen] = useState(false);
  const shown = open ? refs : refs.slice(0, limit);
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {shown.map((ref, i) => (
        <li key={ref.id ?? `${ref.name}-${i}`} className="flex items-center gap-1">
          {ref.id && <Sprite id={ref.id} size={20} />}
          <RefLink to={ref} />
        </li>
      ))}
      {refs.length > shown.length && (
        <li><button className="link" onClick={() => setOpen(true)}>{t("+{count} more", { count: refs.length - shown.length })}</button></li>
      )}
    </ul>
  );
}

const SEASON_COLORS = ["bg-[#3f7a2a]", "bg-[#8a5a00]", "bg-[#a5411f]", "bg-[#2f6187]"];

export function SeasonTags({ seasons }: { seasons: Season[] }) {
  if (seasons.length === 0 || seasons.length === 4) return <Tag>{t("All year")}</Tag>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {seasons.map((s) => (
        <span key={s} className={`${SEASON_COLORS[s]} px-1.5 text-[0.85em] text-[#fff8e0]`}>{t(SEASONS[s])}</span>
      ))}
    </span>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="border-2 border-wood px-1.5 text-[0.85em]">{children}</span>;
}

/** One choice out of a few, shown as journal tabs. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => (
        <button
          key={option.value} aria-pressed={option.value === value}
          className={`btn text-[0.85em] ${option.value === value ? "btn-on" : ""}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Check({ label, checked, disabled = false, onChange }: {
  label: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className={`flex items-center gap-2 py-0.5 ${disabled ? "" : "cursor-pointer"}`}>
      <input
        type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}
        className="check size-5 shrink-0 accent-leaf"
      />
      {label}
    </label>
  );
}

export function Loading() {
  return <p className="text-ink-soft">{t("Turning pages…")}</p>;
}

export function Facts({ rows }: { rows: [string, ReactNode | undefined][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      {rows.filter(([, value]) => value !== undefined).map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-soft">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
