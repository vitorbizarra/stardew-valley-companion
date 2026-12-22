import { useState } from "react";
import { ICONS } from "../import/icons.ts";
import { spriteUrl } from "../lib/api.ts";
import { useCompanion } from "../lib/store.tsx";
import type { SpriteRef } from "../lib/types.ts";

/** Pixel icons drawn for this app. `#` is the current colour, `o` an accent. */
const ART = {
  home: ["....##....", "...#oo#...", "..#oooo#..", ".#oooooo#.", "##########", ".#oooooo#.", ".#oo##oo#.", ".#oo##oo#.", ".#oo##oo#.", ".########."],
  book: ["..........", ".########.", ".#oooooo#.", ".#o####o#.", ".#oooooo#.", ".#o###oo#.", ".#oooooo#.", ".########.", ".#......#.", ".########."],
  people: ["...####...", "..#oooo#..", "..#oooo#..", "..#oooo#..", "...####...", ".########.", "#oooooooo#", "#oooooooo#", "#oooooooo#", "##########"],
  calendar: ["..#....#..", "##########", "#oooooooo#", "##########", "#........#", "#.##..##.#", "#........#", "#.##..##.#", "#........#", "##########"],
  fish: ["..........", "...####..#", "..#oooo###", ".#o#oooo#.", "#ooooooo#.", "#ooooooo#.", ".#ooooo##.", "..####.###", ".........#", ".........."],
  crop: ["..##..##..", ".#oo##oo#.", ".#ooo#oo#.", "..##oo##..", "....##....", "....##....", "..######..", ".########.", "##########", ".........."],
  bundle: ["....##....", "....##....", "...#oo#...", "####oo####", ".#oooooo#.", "..#oooo#..", "..#oooo#..", ".#oo##oo#.", ".###..###.", ".#......#."],
  gear: ["...####...", ".#.#oo#.#.", ".##oooo##.", "##oo##oo##", "#oo#..#oo#", "#oo#..#oo#", "##oo##oo##", ".##oooo##.", ".#.#oo#.#.", "...####..."],
  search: ["..####....", ".#oooo#...", "#oooooo#..", "#oooooo#..", "#oooooo#..", ".#oooo#...", "..#####...", "......##..", ".......##.", "........##"],
  pin: ["....##....", "...#oo#...", "...#oo#...", "####oo####", ".#oooooo#.", "..#oooo#..", ".#oo##oo#.", ".##....##.", "..........", ".........."],
  close: ["..........", ".##....##.", ".###..###.", "..######..", "...####...", "...####...", "..######..", ".###..###.", ".##....##.", ".........."],
  back: ["..........", "....##....", "...###....", "..########", ".#########", ".#########", "..########", "...###....", "....##....", ".........."],
  ghost: ["...####...", "..#oooo#..", ".#oooooo#.", ".#o#oo#o#.", ".#o#oo#o#.", ".#oooooo#.", ".#oooooo#.", ".#oooooo#.", ".#o#oo#o#.", ".##.##.##."],
  gift: [".##....##.", "#..#..#..#", ".########.", "#ooo##ooo#", "##########", ".#oo##oo#.", ".#oo##oo#.", ".#oo##oo#.", ".########.", ".........."],
  star: ["....##....", "....##....", "...#oo#...", "####oo####", ".#oooooo#.", "..#oooo#..", "..#oooo#..", ".#oo##oo#.", ".###..###.", ".........."],
  map: ["##......##", "#o##..##o#", "#ooo##ooo#", "#ooo##o#o#", "#o#o##ooo#", "#oo###ooo#", "#ooo##ooo#", "#o##..##o#", "##......##", ".........."],
  chest: ["..........", ".########.", "#oooooooo#", "#oooooooo#", "####oo####", "#oo#oo#oo#", "#ooo##ooo#", "#oooooooo#", "##########", ".........."],
  pot: ["..#..#....", "...#..#...", "..#..#....", "##########", "#oooooooo#", ".#oooooo#.", ".#oooooo#.", ".#oooooo#.", "..######..", ".........."],
} satisfies Record<string, string[]>;

export type IconName = keyof typeof ART;

interface IconProps {
  name: IconName;
  size?: number;
  accent?: string;
}

/** The game's own icon, enlarged by a whole number to fit `size`, or this app's drawing. */
export function Icon(props: IconProps) {
  const { name, size = 20 } = props;
  const { gameArt } = useCompanion();
  const [missing, setMissing] = useState(false);
  const sprite = (ICONS as Partial<Record<IconName, SpriteRef>>)[name];
  if (!gameArt || !sprite || missing) return <DrawnIcon {...props} />;
  const scale = Math.max(1, Math.floor(size / Math.max(sprite.width, sprite.height)));
  return (
    <img
      src={spriteUrl(`icon:${name}`)} alt="" draggable={false} className="max-w-none shrink-0"
      width={sprite.width * scale} height={sprite.height * scale} onError={() => setMissing(true)}
    />
  );
}

function DrawnIcon({ name, size = 20, accent = "var(--color-straw)" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true" className="shrink-0">
      {ART[name].flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "." ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={cell === "#" ? "currentColor" : accent} />
          )))}
    </svg>
  );
}
