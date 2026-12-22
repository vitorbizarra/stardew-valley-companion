/**
 * Knowledge the game files do not state: opening hours, advice, and short
 * character notes. Written for this app; keep it brief and factual.
 */
import type { Season } from "../lib/types.ts";

export interface CuratedEvent {
  id: string;
  name: string;
  category: "festival" | "seasonal";
  season: Season;
  start: number;
  end: number;
  place?: string;
  opens?: number;
  closes?: number;
  description: string;
  tips: string[];
  /** Item whose sprite illustrates the event. */
  icon: string;
}

export const EVENTS: CuratedEvent[] = [
  {
    id: "spring13", name: "Egg Festival", category: "festival", season: 0, start: 13, end: 13,
    place: "Pelican Town", opens: 900, closes: 1400, icon: "176",
    description: "The town gathers in the square for food and the yearly egg hunt.",
    tips: ["Pierre's stall sells strawberry seeds. Plant them the same day for two harvests.", "Find at least 9 eggs to win the hunt."],
  },
  {
    id: "desertFestival", name: "Desert Festival", category: "festival", season: 0, start: 15, end: 17,
    place: "Calico Desert", opens: 1000, closes: 2600, icon: "90",
    description: "Three days of races, stalls and Skull Cavern challenges in the desert.",
    tips: ["You need the repaired bus to get there.", "Calico Eggs are only spent here: collect them in Skull Cavern and at the races."],
  },
  {
    id: "salmonberry", name: "Salmonberry season", category: "seasonal", season: 0, start: 15, end: 18, icon: "296",
    description: "Bushes across the valley are full of salmonberries.",
    tips: ["Shake every bush with pink berries. They are free energy for the mines."],
  },
  {
    id: "spring24", name: "Flower Dance", category: "festival", season: 0, start: 24, end: 24,
    place: "Cindersap Forest", opens: 900, closes: 1400, icon: "591",
    description: "The spring dance, held in the clearing west of the river.",
    tips: ["You need 4 hearts with someone before they agree to dance.", "The rarecrow at the stall is only sold today."],
  },
  {
    id: "summer11", name: "Luau", category: "festival", season: 1, start: 11, end: 11,
    place: "The Beach", opens: 900, closes: 1400, icon: "268",
    description: "A beach potluck attended by the governor.",
    tips: ["Bring a good ingredient for the soup: a gold-quality crop or a valuable dish raises friendship with everyone."],
  },
  {
    id: "beachForage", name: "Beach foraging boost", category: "seasonal", season: 1, start: 12, end: 14, icon: "393",
    description: "More shells and coral than usual wash up on the beach.",
    tips: ["Visit the beach on each of these days."],
  },
  {
    id: "troutDerby", name: "Trout Derby", category: "festival", season: 1, start: 20, end: 21,
    place: "Cindersap Forest", opens: 610, closes: 2600, icon: "138",
    description: "Rainbow trout in the forest river may carry golden tags.",
    tips: ["Trade golden tags for prizes at the booth in the forest."],
  },
  {
    id: "summer28", name: "Dance of the Moonlight Jellies", category: "festival", season: 1, start: 28, end: 28,
    place: "The Beach", opens: 2200, closes: 2400, icon: "SeaJelly",
    description: "Glowing jellies pass by the docks on the last night of summer.",
    tips: ["The day is normal until 10 pm. Harvest summer crops first: they die overnight."],
  },
  {
    id: "blackberry", name: "Blackberry season", category: "seasonal", season: 2, start: 8, end: 11, icon: "410",
    description: "Bushes across the valley are full of blackberries.",
    tips: ["Shake every bush with dark berries."],
  },
  {
    id: "fall16", name: "Stardew Valley Fair", category: "festival", season: 2, start: 16, end: 16,
    place: "Pelican Town", opens: 900, closes: 1500, icon: "434",
    description: "Games, a fortune teller and the grange display contest.",
    tips: ["Bring 9 varied, high-quality items for the grange display. You get them back.", "Save star tokens for the Stardrop (2,000)."],
  },
  {
    id: "fall27", name: "Spirit's Eve", category: "festival", season: 2, start: 27, end: 27,
    place: "Pelican Town", opens: 2200, closes: 2350, icon: "373",
    description: "A spooky night feast with a hedge maze north of town.",
    tips: ["A golden pumpkin waits at the end of the maze.", "Pierre's stall sells jack-o'-lanterns and a rarecrow."],
  },
  {
    id: "winter8", name: "Festival of Ice", category: "festival", season: 3, start: 8, end: 8,
    place: "Cindersap Forest", opens: 900, closes: 1400, icon: "283",
    description: "Ice sculptures and a fishing contest on the frozen river.",
    tips: ["Catch 5 fish in the contest to win."],
  },
  {
    id: "squidFest", name: "SquidFest", category: "festival", season: 3, start: 12, end: 13,
    place: "The Beach", opens: 610, closes: 2600, icon: "151",
    description: "Squid gather near the beach, with prizes for big catches.",
    tips: ["Claim your prizes at the booth before each day ends."],
  },
  {
    id: "nightMarket", name: "Night Market", category: "festival", season: 3, start: 15, end: 17,
    place: "The Beach", opens: 1700, closes: 2600, icon: "797",
    description: "Merchant boats dock at the beach for three nights.",
    tips: ["Ride the submarine to catch deep-sea fish found nowhere else on the mainland.", "The mermaid show can earn you a pearl."],
  },
  {
    id: "winter25", name: "Feast of the Winter Star", category: "festival", season: 3, start: 25, end: 25,
    place: "Pelican Town", opens: 900, closes: 1400, icon: "223",
    description: "A feast where every villager has a secret gift-giver.",
    tips: ["Bring a present for your secret friend. The letter you got on Winter 18 says who it is."],
  },
];

export interface CuratedLocation {
  id: string;
  name: string;
  region: string;
  description: string;
  hours?: string;
  closed?: string;
  /** Internal location names covered by this entry. */
  maps: string[];
  shops?: string[];
}

export const LOCATIONS: CuratedLocation[] = [
  { id: "Town", name: "Pelican Town", region: "Pelican Town", maps: ["Town"], description: "The heart of the valley: shops, homes, the river and the notice board." },
  { id: "SeedShop", name: "Pierre's General Store", region: "Pelican Town", maps: ["SeedShop", "Sunroom"], shops: ["SeedShop"], hours: "9 am – 5 pm", closed: "Wednesdays, until the Community Center is restored", description: "Seeds, saplings, fertilizer and backpack upgrades." },
  { id: "Blacksmith", name: "Blacksmith", region: "Pelican Town", maps: ["Blacksmith"], shops: ["Blacksmith"], hours: "9 am – 4 pm", closed: "Winter 16. Also Fridays after the Community Center is restored", description: "Clint sells ore and coal, opens geodes and upgrades tools in two days." },
  { id: "Saloon", name: "The Stardrop Saloon", region: "Pelican Town", maps: ["Saloon"], shops: ["Saloon"], hours: "12 pm – 12 am", description: "Food, drinks and recipes. Many villagers spend Friday evening here." },
  { id: "Hospital", name: "Harvey's Clinic", region: "Pelican Town", maps: ["Hospital", "HarveyRoom"], shops: ["Hospital"], hours: "9 am – 3 pm. Harvey is at the counter on Tuesdays and Thursdays", description: "Energy tonics and muscle remedies." },
  { id: "ArchaeologyHouse", name: "Museum & Library", region: "Pelican Town", maps: ["ArchaeologyHouse"], hours: "8 am – 6 pm", description: "Donate artifacts and minerals to Gunther for rewards, and read lost books." },
  { id: "ManorHouse", name: "Mayor's Manor", region: "Pelican Town", maps: ["ManorHouse"], hours: "8:30 am – 10 pm", description: "Lewis's home." },
  { id: "CommunityCenter", name: "Community Center", region: "Pelican Town", maps: ["CommunityCenter"], description: "Complete the Junimos' bundles here to restore the valley." },
  { id: "JojaMart", name: "JojaMart", region: "Pelican Town", maps: ["JojaMart"], shops: ["Joja"], hours: "9 am – 11 pm", description: "Seeds at higher prices, and the Joja route instead of bundles." },
  { id: "MovieTheater", name: "Movie Theater", region: "Pelican Town", maps: ["MovieTheater"], hours: "9 am – 9 pm", description: "Opens after the Community Center or Joja route is done. Invite a friend with a ticket." },
  { id: "HaleyHouse", name: "2 Willow Lane", region: "Pelican Town", maps: ["HaleyHouse"], hours: "9 am – 8 pm", description: "Home of Haley and Emily, with a sewing machine." },
  { id: "SamHouse", name: "1 Willow Lane", region: "Pelican Town", maps: ["SamHouse"], hours: "9 am – 8 pm", description: "Home of Jodi, Kent, Sam and Vincent." },
  { id: "JoshHouse", name: "1 River Road", region: "Pelican Town", maps: ["JoshHouse"], hours: "9 am – 8 pm", description: "Home of Evelyn, George and Alex." },
  { id: "Trailer", name: "Trailer", region: "Pelican Town", maps: ["Trailer", "Trailer_Big"], hours: "9 am – 8 pm", description: "Home of Pam and Penny." },
  { id: "Beach", name: "The Beach", region: "The Beach", maps: ["Beach"], description: "Ocean fishing, shells and coral. Repair the bridge with 300 wood to reach the tide pools." },
  { id: "FishShop", name: "Fish Shop", region: "The Beach", maps: ["FishShop"], shops: ["FishShop"], hours: "9 am – 5 pm", closed: "Saturdays, unless it rains", description: "Rods, bait, tackle and crab pots from Willy." },
  { id: "ElliottHouse", name: "Elliott's Cabin", region: "The Beach", maps: ["ElliottHouse"], hours: "10 am – 6 pm, with 2 hearts", description: "A small cabin on the beach." },
  { id: "Mountain", name: "The Mountain", region: "The Mountain", maps: ["Mountain"], description: "The mountain lake, the mines and the quarry bridge." },
  { id: "ScienceHouse", name: "Carpenter's Shop", region: "The Mountain", maps: ["ScienceHouse", "SebastianRoom"], shops: ["Carpenter"], hours: "9 am – 5 pm (4 pm on Fridays)", closed: "Tuesdays", description: "Robin builds farm buildings and sells wood, stone and furniture." },
  { id: "AdventureGuild", name: "Adventurer's Guild", region: "The Mountain", maps: ["AdventureGuild"], shops: ["AdventureShop"], hours: "2 pm – 2 am", description: "Weapons, boots, rings and monster-slaying goals." },
  { id: "Mine", name: "The Mines", region: "The Mountain", maps: ["Mine", "UndergroundMine"], shops: ["Dwarf"], description: "120 levels of ore, gems and monsters, with an elevator stop every 5 levels." },
  { id: "Tent", name: "Linus's Tent", region: "The Mountain", maps: ["Tent"], description: "Linus lives here, next to the lake." },
  { id: "Railroad", name: "Railroad", region: "The Mountain", maps: ["Railroad"], description: "Opens on Summer 3 of year 1. Passing trains drop coal, ore and artifacts." },
  { id: "BathHouse", name: "Spa", region: "The Mountain", maps: ["BathHouse_Entry", "BathHouse_Pool", "BathHouse_MensLocker", "BathHouse_WomensLocker"], description: "Stand still in the pool to recover energy and health." },
  { id: "Forest", name: "Cindersap Forest", region: "Cindersap Forest", maps: ["Forest"], shops: ["Traveler"], hours: "The Traveling Cart is here on Fridays and Sundays, 6 am – 8 pm", description: "River and pond fishing, foraging and the Traveling Cart." },
  { id: "AnimalShop", name: "Marnie's Ranch", region: "Cindersap Forest", maps: ["AnimalShop"], shops: ["AnimalShop"], hours: "9 am – 4 pm", closed: "Mondays and Tuesdays", description: "Farm animals, hay and animal tools." },
  { id: "LeahHouse", name: "Leah's Cottage", region: "Cindersap Forest", maps: ["LeahHouse"], hours: "10 am – 6 pm, with 2 hearts", description: "Leah's home and studio." },
  { id: "WizardHouse", name: "Wizard's Tower", region: "Cindersap Forest", maps: ["WizardHouse"], hours: "6 am – 11 pm", description: "Home of the Wizard, who later builds magical farm buildings." },
  { id: "Woods", name: "Secret Woods", region: "Cindersap Forest", maps: ["Woods"], description: "Six hardwood stumps every day. You need a steel axe to clear the log." },
  { id: "Sewer", name: "The Sewers", region: "Pelican Town", maps: ["Sewer"], shops: ["ShadowShop"], description: "Krobus's shop. You get the key after donating 60 items to the museum." },
  { id: "BugLand", name: "Mutant Bug Lair", region: "Pelican Town", maps: ["BugLand"], description: "A cave beyond the sewers, opened during a late-game quest." },
  { id: "WitchSwamp", name: "Witch's Swamp", region: "The Mountain", maps: ["WitchSwamp", "WitchHut"], description: "A swamp reached from the railroad during a late-game quest." },
  { id: "Backwoods", name: "Backwoods", region: "The Mountain", maps: ["Backwoods"], description: "The path between the farm, the mountain and the tunnel." },
  { id: "BusStop", name: "Bus Stop", region: "Pelican Town", maps: ["BusStop"], hours: "Pam drives 10 am – 5 pm", description: "Buses to the desert leave from here once the Vault bundles are done." },
  { id: "Desert", name: "Calico Desert", region: "Calico Desert", maps: ["Desert"], shops: ["DesertTrade"], hours: "Desert Trader: 6 am – 2 am", description: "Skull Cavern, the Oasis and the Desert Trader." },
  { id: "SandyHouse", name: "Oasis", region: "Calico Desert", maps: ["SandyHouse", "Club"], shops: ["Sandy"], hours: "9 am – 11:50 pm", description: "Sandy's shop sells rhubarb, starfruit and beet seeds." },
  { id: "SkullCave", name: "Skull Cavern", region: "Calico Desert", maps: ["SkullCave"], description: "An endless, dangerous cave and the best source of iridium." },
  { id: "Submarine", name: "Night Market Submarine", region: "The Beach", maps: ["Submarine"], hours: "Winter 15–17, 5 pm – 11 pm", description: "Deep-sea fishing during the Night Market." },
  { id: "IslandSouth", name: "Ginger Island (Docks)", region: "Ginger Island", maps: ["IslandSouth", "IslandSouthEast"], shops: ["ResortBar"], description: "Willy's boat arrives here. The beach resort can be built later." },
  { id: "IslandWest", name: "Ginger Island (West)", region: "Ginger Island", maps: ["IslandWest", "IslandFarmHouse"], description: "The island farm, where any crop grows all year." },
  { id: "IslandNorth", name: "Ginger Island (North)", region: "Ginger Island", maps: ["IslandNorth"], shops: ["IslandTrade"], description: "The dig site, the Island Trader and the path to the volcano." },
  { id: "IslandSouthEastCave", name: "Pirate Cove", region: "Ginger Island", maps: ["IslandSouthEastCave"], hours: "Pirates visit on dry, even-numbered nights from 8 pm", description: "Darts and drinks with pirates." },
  { id: "Caldera", name: "Volcano Dungeon", region: "Ginger Island", maps: ["Caldera", "VolcanoDungeon"], shops: ["VolcanoShop"], description: "Ten levels leading to the forge at the top." },
  { id: "IslandEast", name: "Ginger Island (East)", region: "Ginger Island", maps: ["IslandEast", "IslandHut", "IslandShrine"], description: "Jungle, Leo's hut and the gem bird shrine." },
  { id: "LeoTreeHouse", name: "Leo's Treehouse", region: "The Mountain", maps: ["LeoTreeHouse"], description: "Leo's home after he moves to the valley." },
];

/** Places that appear in schedules or fishing data but have no entry of their own. */
export const OTHER_PLACES: Record<string, string> = {
  BoatTunnel: "Willy's Boat Room",
  Farm: "Your farm",
  FarmHouse: "Your farmhouse",
  Greenhouse: "Greenhouse",
  Tunnel: "Tunnel",
  Summit: "Summit",
  WizardHouseBasement: "Wizard's Tower",
};

export const NPC_NOTES: Record<string, { bio: string; fromYear?: number }> = {
  Abigail: { bio: "Pierre and Caroline's daughter. Loves adventure, video games and the occult." },
  Alex: { bio: "A confident athlete who lives with his grandparents and dreams of playing pro gridball." },
  Caroline: { bio: "Runs the household at Pierre's store, leads the aerobics class and tends a sunroom." },
  Clint: { bio: "The town blacksmith. Shy, and not very happy in his trade." },
  Demetrius: { bio: "A scientist who studies the valley from his home laboratory." },
  Dwarf: { bio: "A merchant hidden in the mines. You need all four Dwarf Scrolls to understand him." },
  Elliott: { bio: "A romantic writer working on his novel in a cabin on the beach." },
  Emily: { bio: "Haley's sister. Works at the saloon, sews clothes and loves gemstones." },
  Evelyn: { bio: "Everyone's granny. Looks after the town's flower beds and bakes cookies." },
  George: { bio: "Evelyn's husband. Grumpy at first, often in front of the TV." },
  Gus: { bio: "Owner and chef of the Stardrop Saloon." },
  Haley: { bio: "Emily's sister. Cares about fashion and photography." },
  Harvey: { bio: "The town doctor, with a private love of aviation." },
  Jas: { bio: "A shy girl who lives at the ranch with Marnie and Shane." },
  Jodi: { bio: "Sam and Vincent's mother, busy keeping the family going." },
  Kent: { bio: "Jodi's husband, a soldier who returns home in year 2.", fromYear: 2 },
  Krobus: { bio: "A friendly shadow person who runs a shop in the sewers." },
  Leah: { bio: "An artist who left the city to sculpt and paint in the forest." },
  Leo: { bio: "A boy raised by parrots on Ginger Island. Meet him there first." },
  Lewis: { bio: "Mayor of Pelican Town for over twenty years." },
  Linus: { bio: "Lives in a tent by choice and knows the wild well." },
  Marnie: { bio: "Runs the ranch and sells farm animals." },
  Maru: { bio: "Robin and Demetrius's daughter. Builds gadgets and helps at the clinic." },
  Pam: { bio: "Penny's mother and the bus driver, usually at the saloon at night." },
  Penny: { bio: "Tutors Jas and Vincent, and loves books." },
  Pierre: { bio: "Owner of the general store and rival of JojaMart." },
  Robin: { bio: "The carpenter who builds every farm building in the valley." },
  Sam: { bio: "An upbeat musician and skateboarder who plays in a band with Sebastian." },
  Sandy: { bio: "Runs the Oasis in the desert. You need the bus to reach her." },
  Sebastian: { bio: "A programmer and loner who lives in Robin's basement." },
  Shane: { bio: "Works at JojaMart, lives at the ranch and adores chickens." },
  Vincent: { bio: "Sam's little brother, always curious." },
  Willy: { bio: "The fisherman who gives you your first rod." },
  Wizard: { bio: "Magnus Rasmodius studies the arcane in his forest tower." },
};

/** Labels for the category numbers used in recipes and gift tastes. */
export const CATEGORIES: Record<string, string> = {
  "-2": "Gem", "-4": "Fish", "-5": "Egg", "-6": "Milk", "-7": "Cooked dish",
  "-8": "Crafted item", "-12": "Mineral", "-14": "Meat", "-15": "Metal resource",
  "-16": "Building resource", "-17": "Specialty", "-18": "Animal product",
  "-19": "Fertilizer", "-20": "Trash", "-21": "Bait", "-22": "Fishing tackle",
  "-23": "Beach find", "-24": "Decor", "-25": "Cooking ingredient", "-26": "Artisan good",
  "-27": "Syrup", "-28": "Monster loot", "-74": "Seed", "-75": "Vegetable",
  "-79": "Fruit", "-80": "Flower", "-81": "Forage", "-102": "Book", "-103": "Skill book",
  "-999": "Debris",
};

/** Internal placeholders that never reach the player's inventory. */
export const HIDDEN_ITEMS = new Set([
  "(O)590", "(O)SeedSpot", "(O)922", "(O)923", "(O)924", "(O)SpecificBait", "(O)DriedFruit", "(O)DriedMushrooms",
]);

/** Items that share a name in the game. */
export const RENAMED_ITEMS: Record<string, string> = {
  "(O)180": "Egg (brown)",
  "(O)182": "Large Egg (brown)",
};

export const ITEM_NOTES: Record<string, string> = {
  "Aged Roe": "Roe in a preserves jar",
  "Blackberry": "Bushes, Fall 8–11",
  "Caviar": "Sturgeon roe in a preserves jar",
  "Cheese": "Milk in a cheese press",
  "Clay": "Hoeing soil and sand",
  "Cloth": "Wool in a loom",
  "Coal": "Mining, or wood in a charcoal kiln",
  "Coffee": "Five coffee beans in a keg",
  "Dinosaur Mayonnaise": "Dinosaur egg in a mayonnaise machine",
  "Duck Mayonnaise": "Duck egg in a mayonnaise machine",
  "Goat Cheese": "Goat milk in a cheese press",
  "Green Tea": "Tea leaves in a keg",
  "Hardwood": "Large stumps and logs, daily in the Secret Woods",
  "Honey": "Bee house, outside winter",
  "Jelly": "Fruit in a preserves jar",
  "Juice": "Vegetable in a keg",
  "Maple Syrup": "Tapper on a maple tree, 9 days",
  "Mayonnaise": "Egg in a mayonnaise machine",
  "Mead": "Honey in a keg",
  "Oak Resin": "Tapper on an oak tree, 7 days",
  "Pale Ale": "Hops in a keg",
  "Pickles": "Vegetable in a preserves jar",
  "Pine Tar": "Tapper on a pine tree, 5 days",
  "Prismatic Shard": "Very rare: Skull Cavern, iridium nodes and omni geodes",
  "Roe": "Fish pond",
  "Salmonberry": "Bushes, Spring 15–18",
  "Strawberry Seeds": "Egg Festival, Spring 13",
  "Tea Leaves": "Tea bush, last week of spring, summer and fall",
  "Truffle": "Pigs outdoors, outside winter",
  "Truffle Oil": "Truffle in an oil maker",
  "Void Mayonnaise": "Void egg in a mayonnaise machine",
  "Wine": "Fruit in a keg",
  "Wood": "Chopping trees and branches",
};

/** Used only when nothing more specific is known. */
export const CATEGORY_NOTES: Record<string, string> = {
  "Animal product": "Farm animals",
  Artifact: "Artifact spots, fishing chests and digging",
  Book: "Bookseller, or rare finds around the valley",
  Egg: "Coop animals",
  Gem: "Mining gem nodes",
  Milk: "Barn animals",
  Mineral: "Breaking geodes and mining",
  Ring: "Monster drops and chests",
  "Skill book": "Bookseller, or rare finds around the valley",
};
