import { NPC_NOTES } from "./curated.ts";

/** Game files the transform reads, relative to the game's Content folder. */
export const ASSETS: string[] = [
  "Data/BigCraftables",
  "Data/Bundles",
  "Data/Characters",
  "Data/CookingRecipes",
  "Data/CraftingRecipes",
  "Data/Crops",
  "Data/Fish",
  "Data/FruitTrees",
  "Data/Locations",
  "Data/Monsters",
  "Data/NPCGiftTastes",
  "Data/Objects",
  "Data/Shops",
  "Data/TV/CookingChannel",
  "Data/WorldMap",
  "Strings/1_6_Strings",
  "Strings/BigCraftables",
  "Strings/Characters",
  "Strings/NPCNames",
  "Strings/Objects",
  "Strings/StringsFromCSFiles",
  ...Object.keys(NPC_NOTES).map((name) => `Characters/schedules/${name}`),
];
