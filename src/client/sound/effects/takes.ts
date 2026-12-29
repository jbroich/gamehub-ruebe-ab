/**
 * Which recording belongs to which sounds. `files/crate-drop.ogg` plays instead of
 * every design that is listed for `crate-drop`, higher or lower if there is a
 * number: 1.2 is a bit higher and shorter. Without its file, a design sounds as
 * it is written. See "Recorded Effects" in docs/music.md.
 */
type Use = string | readonly [design: string, pitch: number];

export const uses: Readonly<Record<string, readonly Use[]>> = {
  // The board
  "die-hit": ["die"],
  "cash-in": ["cash is caught", ["Schwarzmarkt counting", 1.1]],
  "cash-out": ["cash is paid", ["Schwarzmarkt bid", 1.2]],
  "cash-flutter": ["cash flies"],
  payday: ["payday"],
  "flag-planted": ["flag sticks"],
  "flag-torn": ["flag is torn out"],
  "tower-hammer": [
    "tower is hammered",
    "title hits the wall",
    ["Schwarzmarkt hammer", 1.1],
    ["Baumsäge wedge", 0.85],
    ["Baumsäge rammer bounces", 0.75],
  ],
  padlock: ["lock snaps"],
  crowbar: ["crowbar"],
  glue: ["glue is spilled"],
  "cart-ride": ["cart"],
  trapdoor: ["trapdoor"],
  "spat-out": ["spat out"],
  "swap-whoosh": ["swap"],
  "pot-lands": ["pot lands"],
  nope: ["too expensive"],
  "own-turf": ["own turf"],
  "map-unfold": ["map"],
  // The frame around everything
  count: ["count"],
  go: ["start signal"],
  whistle: ["final whistle"],
  "you-are-out": ["you are out"],
  "somebody-out": ["somebody is out", ["Inventur shutter is down", 0.85]],
  button: ["button"],
  stamp: ["choice"],
  "shutter-down": [
    "closing time",
    ["shutter of the stage", 1.3],
    ["Inventur shutter", 1.2],
  ],
  "your-turn": ["your turn"],
  "duel-growl": ["duel starts"],
  megaphone: ["megaphone on"],
  // What happens in almost every minigame
  point: ["point"],
  "point-lost": ["point lost"],
  take: [
    "taken",
    ["die is picked", 1.1],
    ["Letzte Bestellung grab", 1.1],
    ["Staplerfahrer crate lifted", 0.9],
    ["Kistenkette catch", 1.05],
  ],
  deliver: ["brought", ["Letzte Bestellung delivery", 1.05]],
  warning: ["warning"],
  punch: [
    "struck",
    ["Finte punch", 0.9],
    ["Kettenhund trip", 0.95],
    ["Schlittenfahrt ram", 0.85],
  ],
  slap: [
    ["Wurstspringen slap", 0.8],
    "Untergetaucht slap",
    ["Fasshockey body check", 0.85],
    ["Wurstspringen swept away", 0.65],
    ["Schälmaschine hand", 1.3],
  ],
  block: ["Finte block"],
  shove: ["hit"],
  "body-fall": [
    ["Maulwurf safe is put down", 0.8],
    ["handbag slams", 0.85],
    ["Sperrmüll diapers", 1.15],
  ],
  jump: ["jump", "Kresse sagt hop"],
  landing: ["landing", "Schlittenfahrt landing"],
  swing: [
    "shove",
    ["Sperrmüll throw", 0.9],
    ["Kistenkette miss", 1.3],
    ["handbag swings", 0.95],
    ["Schlittenfahrt lunge", 1.1],
    ["Fliegenklatsche swish", 1.3],
    ["flag falls", 0.85],
    ["plunge", 0.7],
    ["coat flies", 0.65],
    ["Kanalratte pipe", 0.65],
    ["Kanalratte beam", 0.85],
    ["Hackbeil announcement", 0.6],
    ["Zwiebeltränen knife falls", 1.6],
  ],
  "fall-whistle": [
    "Sperrmüll fall",
    ["Abrissbirne flight", 0.9],
    ["Kresse sagt bucket", 1.3],
    ["Schlittenfahrt gap", 1.15],
  ],
  sigh: ["letdown"],
  tooth: ["Finte tooth"],
  // How everybody walks
  "step-knarz": ["step of Knarz"],
  "step-boss": ["step of Zunder"],
  "step-baron": ["step of Baron"],
  "step-splitter": ["step of Splitter"],
  "step-locke": ["step of Locke"],
  "step-kolben": ["step of Kolben"],
  // Wood, metal and glass
  "wood-smash": [
    "crate is crushed",
    "crate is smashed",
    ["Kistenkette crate breaks", 1.1],
    ["Schwarzmarkt boards burst", 1.15],
    ["Palettensumo plank breaks", 1.05],
    ["Häcksler crate is crushed", 0.9],
    ["Sperrmüll wardrobe", 0.7],
    ["Sperrmüll shattered", 1.2],
    ["Schlittenfahrt boxes", 1.15],
    ["Maulwurf floor gives way", 0.75],
  ],
  "wood-creak": [
    "Wackelstapel creak",
    ["Palettensumo plank creaks", 1.1],
    ["Maulwurf beam", 0.8],
    ["Maulwurf planks creak", 1.15],
    ["Baumsäge pumpkin creaks", 0.95],
  ],
  "wood-snap": [
    "Wackelstapel board snaps",
    ["Glatteis thin ice", 1.3],
    ["Rattenrennen fence", 0.9],
  ],
  "crate-drop": [
    "crate lands",
    "crate is dropped",
    "Kistenkette on the truck",
    ["Flutlicht crate", 1.05],
    ["Staplerfahrer crate counts", 1.1],
    ["Wackelstapel board lands", 1.2],
    ["Falsche Waage stone", 0.8],
    ["Flutlicht crate on the cart", 0.95],
    ["Sperrmüll caught", 1.1],
    ["Schlittenfahrt ham", 0.75],
  ],
  "crate-tower-fall": [
    "Wackelstapel tips over",
    ["Falsche Waage tips over", 1.2],
  ],
  "barrel-drop": [
    "barrel lands",
    ["Fasshockey barrel comes down", 0.85],
    ["Fasshockey kick", 1.15],
    ["Fasshockey boards", 0.95],
    ["Fluchtwagen truck", 0.8],
    ["Rohrbruch ram", 0.9],
    ["Schmugglerboot drum", 0.9],
  ],
  "barrel-roll": [
    "Fasshockey barrel rolls",
    ["Fluchtwagen barrel", 0.9],
    ["Rohrbruch pipe grinds", 0.8],
  ],
  "metal-crush": ["Häcksler barrel is crushed", ["Schrottmagnet press", 0.8]],
  "metal-clang": [
    "Schrottmagnet clang",
    ["Kanalratte bump", 1.15],
    ["Maulwurf crash", 0.7],
    ["Sperrmüll tub", 0.8],
    ["Schrottmagnet scrap falls", 1.2],
    ["Kettenhund barrow", 1.2],
    ["Rampensau roof of a cab", 0.9],
    ["Schichtleiter container", 0.75],
    ["Rattenrennen bin", 1.3],
  ],
  "bottle-clink": [
    "Pfandjagd bottle",
    ["Pfandjagd machine takes a bottle", 0.9],
  ],
  "bottles-crash": ["Pfandjagd tower falls"],
  "coin-rain": [
    "Pfandjagd payout",
    ["Abrissbirne pay packet", 1.1],
    ["Abrissbirne packet bursts", 1.2],
  ],
  "chain-rattle": ["Kettenhund chain", ["Staplerfahrer fork", 1.2]],
  "bell-counter": [
    "Falsche Waage bell",
    ["Bratfett dish is ready", 0.95],
    ["Letzte Bestellung served", 1.1],
  ],
  "bell-big": [
    "Marktglocke bell",
    ["Abrissbirne DONG", 0.8],
    ["Letzte Bestellung the bell", 1.2],
  ],
  horn: ["Marktglocke horn", ["Fasshockey goal", 0.7]],
  "pan-hit": ["Marktglocke pan"],
  // Vegetables and everything else that is wet
  squash: [
    "Saftpresse juice",
    ["Fasshockey flat", 0.9],
    ["crash", 0.8],
    ["Heiße Knolle caught", 1.1],
    ["Kanalratte fatberg", 0.75],
    ["Letzte Bestellung on the floor", 1.3],
  ],
  crunch: [
    "Gurkenglas slice cracks",
    "Rattenrennen feast",
    ["Rattenrennen bite", 1.3],
    ["Untergetaucht mask", 0.9],
  ],
  "melon-burst": [
    "Kistenkette melon bursts",
    ["Baumsäge pumpkin falls apart", 0.75],
  ],
  "tomato-splat": ["tomato hits"],
  "egg-crack": ["egg hits", "Wackelstapel egg"],
  peel: ["Schälmaschine peel"],
  chop: [
    ["Hackbeil blow", 0.85],
    ["Zwiebeltränen cut", 1.15],
    ["Hackbeil slices", 1.3],
  ],
  sizzle: ["Bratfett sizzling"],
  "kettle-scream": ["Bratfett scream"],
  "fish-flop": ["Kistenkette fish flops"],
  compost: [
    "Kresse sagt compost",
    ["Rattenrennen sack", 1.2],
    ["Schwarzmarkt rubbish", 1.1],
  ],
  "paint-bucket": ["Gassenmaler drenched"],
  "cream-splat": ["Fliegenklatsche cream"],
  popcorn: ["corn bursts", "corn pops"],
  // Water and ice
  "splash-big": [
    "splash",
    ["Gurkenglas slice goes down", 1.1],
    ["Rohrbruch pipe over a tank", 0.9],
  ],
  "splash-small": [
    "small splash",
    ["Schmugglerboot slip", 1.1],
    ["Rattenrennen drain", 0.8],
  ],
  "water-harbor": ["Palettensumo water", ["Rohrbruch tank", 1.1]],
  "water-jet": ["Rohrbruch water shoots out", ["Zwiebeltränen fountain", 1.3]],
  oar: ["Schmugglerboot oar", ["Schmugglerboot whole crew", 0.85]],
  "ice-slide": ["Glatteis slide", ["Fasshockey barrel slides", 1.1]],
  "ice-crash": [
    "Glatteis blocks crash",
    ["Schlittenfahrt ice", 1.05],
    ["Glatteis plate tips over", 0.75],
  ],
  "tray-slide": ["Schlittenfahrt slide", ["Kanalratte ride", 0.65]],
  // Machines and vehicles
  belt: ["conveyor belt"],
  shredder: ["Häcksler blades", ["Schälmaschine roller", 1.3]],
  "shredder-eats": ["Häcksler makes salad"],
  "press-slam": [
    "Saftpresse crash",
    ["fridge lands", 1.1],
    ["Schälmaschine blow", 1.4],
    ["Maulwurf impact", 0.65],
  ],
  "press-pump": ["Saftpresse hydraulics"],
  forklift: ["Staplerfahrer motor", ["Rampensau truck backs up", 0.8]],
  "reverse-beep": ["Staplerfahrer reverse"],
  "truck-start": ["Rampensau truck sets off", ["Kistenkette truck", 0.9]],
  "car-engine": ["Fluchtwagen engine"],
  tires: ["Fluchtwagen tires"],
  "car-crash": ["Fluchtwagen crash", ["Schlittenfahrt forklift", 0.9]],
  siren: ["Fluchtwagen siren"],
  hooter: ["Schichtleiter end of the shift"],
  "crane-magnet": ["Schrottmagnet current"],
  "switch-heavy": [
    "Schrottmagnet switch on",
    ["Schrottmagnet switch off", 0.85],
    ["Kurzschluss lights on", 1.1],
    ["Kurzschluss lights out", 0.8],
    ["Schichtleiter lets go", 0.75],
    ["Falsche Waage valve shuts", 1.35],
    ["megaphone off", 1.5],
  ],
  "electric-shock": ["Kurzschluss shock", ["Kurzschluss surge", 0.85]],
  "electric-hum": ["Kurzschluss cellar", ["Kurzschluss live plates", 1.3]],
  "wrecking-ball": ["Abrissbirne swing", ["Wurstspringen swing", 1.3]],
  "gate-up": ["Rampensau gate", ["Kurzschluss barrier", 1.1]],
  saw: ["Baumsäge stroke"],
  // Animals, people and everything around
  "dog-bark": ["Kettenhund bark"],
  "dog-bite": ["Kettenhund bite", ["Kettenhund jaws", 1.1]],
  "dog-yelp": ["Kettenhund yelp"],
  "rat-squeal": ["Rattenrennen squeal", ["Kanalratte rats", 1.2]],
  "rat-run": ["Rattenrennen gallop"],
  "fly-buzz": [
    "Fliegenklatsche fly",
    ["Fliegenklatsche bluebottle", 0.7],
    ["Fliegenklatsche wasp", 1.3],
  ],
  swatter: [
    "Fliegenklatsche smack",
    ["Fliegenklatsche fat smack", 0.8],
    ["Fliegenklatsche clack", 1.3],
  ],
  "bee-sting": ["Fliegenklatsche sting"],
  "crowd-mumble": ["Untergetaucht crowd"],
  "crowd-pound": ["pounding on crates"],
  cry: ["Zwiebeltränen bawling"],
  sniff: ["Zwiebeltränen snivel"],
  fire: ["Heiße Knolle fire"],
  "fire-burst": [
    "fire is spat",
    ["dice are spat", 1.3],
    ["Heiße Knolle spit", 1.1],
  ],
  explosion: ["Heiße Knolle burst"],
  "smoke-bomb": ["Schwarzmarkt stink bomb", ["Untergetaucht smoke", 1.4]],
  "safe-door": ["Tresorknacker door", ["Maulwurf door of the safe", 1.2]],
  "safe-bolt": ["Tresorknacker bolt"],
  "piano-crash": ["Sperrmüll piano"],
  thunder: ["Gassenmaler thunder"],
};

const files = import.meta.glob<string>("./files/*.{ogg,mp3,wav}", {
  eager: true,
  import: "default",
  query: "?url",
});

/** What to play instead of a design. */
export interface Take {
  /** Several of them take turns, so that nothing sounds the same twice in a row. */
  readonly addresses: readonly string[];
  readonly pitch: number;
}

/**
 * @param addresses Where the files are, by their paths. `slap-1.ogg` and
 *   `slap-2.ogg` are two versions of `slap`.
 * @returns What there is a recording of, by the name of the design.
 */
export function findTakes(
  addresses: Readonly<Record<string, string>>,
): ReadonlyMap<string, Take> {
  const versions = new Map<string, string[]>();
  for (const [path, address] of Object.entries(addresses)) {
    const name = path.replace(/^.*\/(.+?)(-\d+)?\.\w+$/, "$1");
    versions.set(name, [...(versions.get(name) ?? []), address]);
  }
  return new Map(
    [...versions].flatMap(([name, found]) =>
      (uses[name] ?? []).map((use) => {
        const [design, pitch] = typeof use === "string" ? [use, 1] : use;
        return [design, { addresses: found, pitch }] as const;
      }),
    ),
  );
}

export const takes = findTakes(files);
