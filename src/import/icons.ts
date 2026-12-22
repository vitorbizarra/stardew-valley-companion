/**
 * Interface art from the game: icons, and the boxes it stretches around menus.
 * Imported like the other sprites; `styles.css` uses the `ui:` ones by address.
 */
import type { SpriteRef } from "../lib/types.ts";

const cut = (texture: string, x: number, y: number, width: number, height: number): SpriteRef =>
  ({ texture, index: 0, origin: [x, y], width, height });
const cursor = (x: number, y: number, width: number, height: number) => cut("LooseSprites/Cursors", x, y, width, height);
const object = (index: number): SpriteRef => ({ texture: "Maps/springobjects", index, width: 16, height: 16 });

/** Keyed like this app's own drawings in `Icon.tsx`, which stand in without the game. */
export const ICONS = {
  home: cursor(448, 64, 32, 32),
  book: object(102), // Lost Book
  map: cursor(251, 368, 9, 10),
  people: cursor(211, 428, 7, 6),
  calendar: cut("TileSheets/furniture", 416, 697, 16, 16),
  fish: object(145), // Sunfish
  crop: object(24), // Parsnip
  bundle: cut("LooseSprites/JunimoNote", 0, 244, 16, 16),
  gear: object(112), // Rusty Cog
  search: cursor(80, 0, 13, 13),
  ghost: cursor(0, 0, 8, 10), // The mouse pointer: clicks go to the game.
  close: cursor(337, 494, 12, 12),
  back: cursor(352, 495, 12, 11),
  pin: cursor(346, 400, 8, 8),
  gift: cursor(229, 410, 14, 14),
  star: cursor(294, 392, 16, 16),
} satisfies Record<string, SpriteRef>;

const BOXES = {
  window: cursor(384, 373, 18, 18),
  button: cursor(403, 373, 9, 9),
  buttonOn: cursor(432, 439, 9, 9),
  slot: cut("Maps/MenuTiles", 128, 128, 64, 64),
  unchecked: cursor(227, 425, 9, 9),
  checked: cursor(236, 425, 9, 9),
  dropDown: cursor(421, 472, 11, 12),
  scrollTrack: cursor(403, 383, 6, 6),
  scrollThumb: cursor(435, 463, 6, 10),
} satisfies Record<string, SpriteRef>;

const prefixed = (prefix: string, sprites: Record<string, SpriteRef>) =>
  Object.fromEntries(Object.entries(sprites).map(([name, sprite]) => [`${prefix}:${name}`, sprite]));

export const UI_SPRITES: Record<string, SpriteRef> = { ...prefixed("icon", ICONS), ...prefixed("ui", BOXES) };
