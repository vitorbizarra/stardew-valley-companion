/**
 * Rebuilds src-tauri/resources/seed*.json, one per language, from decoded game files.
 *
 *   node tools/build-seed.ts --list > decoded-assets/list.txt
 *   cd src-tauri && cargo run --example dump_assets -- "<game folder>" ../decoded-assets/list.txt ../decoded-assets/assets.json
 *   node tools/build-seed.ts decoded-assets/assets.json
 *
 * The seed keeps facts (names, prices, dates) and leaves out the game's own
 * prose and art, which the app imports from the player's copy instead.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { LANGUAGES } from "../src/i18n/index.ts";
import { assetsFor } from "../src/import/assets.ts";
import { transform } from "../src/import/transform.ts";

const [argument] = process.argv.slice(2);
if (argument === "--list") {
  console.log([...new Set(LANGUAGES.flatMap(({ value }) => assetsFor(value)))].join("\n"));
} else if (argument) {
  const { assets } = JSON.parse(readFileSync(argument, "utf8")) as { assets: Record<string, unknown> };
  const written = new Set(["npc", "event", "location"]);
  for (const { value: language } of LANGUAGES) {
    const entries = transform(assets, language).map((entry) => ({
      ...entry,
      description: written.has(entry.kind) ? entry.description : "",
      sprite: null,
    }));
    const file = language === "en" ? "seed.json" : `seed.${language}.json`;
    const target = new URL(`../src-tauri/resources/${file}`, import.meta.url);
    writeFileSync(target, `[\n${entries.map((entry) => JSON.stringify(entry)).join(",\n")}\n]\n`);
    console.log(`Wrote ${entries.length} entries to ${file}`);
  }
} else {
  console.error("usage: node tools/build-seed.ts (--list | <assets.json>)");
  process.exitCode = 1;
}
