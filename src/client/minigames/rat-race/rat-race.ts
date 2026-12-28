import {
  createRats,
  guessRider,
  ratRace as rules,
  readRat,
  Yard,
  type RatRaceDetails,
} from "../../../shared/minigames/rat-race.ts";
import type { RubbishKind } from "../../../shared/minigames/backyard.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { ratRaceDemo } from "./demo.ts";
import { createFlatRatRace } from "./flat-picture.ts";
import { Places } from "./places.ts";
import { createRatRaceSounds } from "./sounds.ts";

export const ratRace: Minigame = {
  title: "Rattenrennen",
  motto: "Reite eine Ratte durch den Hinterhof",
  goal: "Sei als Erstes im Kanal!",
  demo: ratRaceDemo,
  explanation:
    "Über alles, was gelb ist, kann die Ratte springen. Um Tonnen muss sie herum.",
  keys: [
    { keys: "W, S oder ↑, ↓", meaning: "Spur wechseln" },
    { keys: "Leertaste", meaning: "Springen" },
    { keys: "Umschalt oder J", meaning: "Zubeißen" },
  ],
  verdicts: { winner: "Zuerst im Kanal", others: "Riecht nur nach Kanal" },

  // Nobody ever goes out, they only arrive late.
  describeExit: () => "",

  start(details) {
    const { seed, figureCount } = details as RatRaceDetails;
    const yard = new Yard(seed, figureCount);
    const places = new Places();
    return {
      move: yard.move,
      guessInput: guessRider,
      waitingPawns: createRats(seed, figureCount),
      update: (news) => yard.update(news as RatRaceDetails),
      readMeter,
      readScore: (position, moment) => places.readScore(position, moment),
      findHappenings: (moment, before) => findHappenings(yard, moment, before),
      findTarget: (own, moment) => findNextMeal(yard, own, moment),
      describePawn: (position, moment) =>
        describePawn(position, moment, places),
      tellNews,
      async loadScenery() {
        const { buildRatRaceScenery, fieldOfView } =
          await import("../../scene/rat-race/rat-race-scenery.ts");
        return { build: buildRatRaceScenery(yard), fieldOfView };
      },
      flatPicture: createFlatRatRace(yard),
      sounds: createRatRaceSounds(yard),
    };
  },
};

function readMeter({ pawns }: Moment) {
  const first = Math.max(...pawns.map(({ x }) => x));
  const left = Math.max(0, Math.ceil(rules.length - first));
  return { value: `${left} m`, caption: "bis zum Kanal" };
}

/** What it sounds like, on paper, to run into something. */
const noises: Record<RubbishKind, string> = {
  BIN: "Schepper!",
  SACK: "Matsch!",
  FENCE: "Krach!",
};

function findHappenings(
  { rubbish }: Yard,
  { pawns }: Moment,
  before: Moment,
): Happening[] {
  return pawns.flatMap((pawn, position): Happening[] => {
    const last = before.pawns[position];
    if (!last) return [];
    const [rat, wasRat] = [readRat(pawn), readRat(last)];
    const thing = rubbish.find(({ id }) => id === rat.broken);
    if (thing && rat.broken !== wasRat.broken) {
      const text = noises[thing.kind];
      const at = [thing.x - thing.halfWidth, 0.9, pawn.z] as const;
      return [{ kind: "HIT", position, at, text }];
    }
    if (rat.eaten >= 0 && rat.eaten !== wasRat.eaten) {
      return [{ kind: "TAKE", position, text: "Käse!" }];
    }
    if (rat.place > 0 && wasRat.place === 0) {
      return [{ kind: "BRING", position, text: `${rat.place}. Platz` }];
    }
    return [];
  });
}

/** Closer than this, the rat has already made up its mind. */
const [closestMeal, furthestMeal] = [2, 13];

/** The next piece of cheese that is still there. */
function findNextMeal(
  yard: Yard,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const x = pawns[own]?.x ?? 0;
  const meals = yard.food.filter(
    (meal) => meal.x > x + closestMeal && meal.x < x + furthestMeal,
  );
  const lane = pawns[own]?.z ?? 0;
  const [meal] = yard
    .findRest(meals, pawns, Math.ceil(step))
    .toSorted(
      (one, other) =>
        one.x - other.x || Math.abs(one.z - lane) - Math.abs(other.z - lane),
    );
  return meal && [meal.x, 0.9, meal.z];
}

function describePawn(
  position: number,
  moment: Moment,
  places: Places,
): string {
  const { phase, pawns } = moment;
  const pawn = pawns[position];
  if (!pawn) return "";
  if (phase === "EXPLAINING") return "sattelt auf";
  if (phase === "COUNTDOWN") return "hält sich fest";
  const { place, boost } = readRat(pawn);
  if (place > 0) return "im Kanal";
  if (pawn.shovedBy !== undefined) return "gebissen";
  if (pawn.staggerSteps > 0) return "im Müll";
  if (boost > 0) return "im Käserausch";
  const rank = places.placeOf(position, moment);
  if (rank === 1) return "in Führung";
  return rank === pawns.length ? "Letzter Schwanz" : "holt auf";
}

/** From then on, everybody else has to hurry. */
function tellNews({ pawns, phase }: Moment, names: readonly string[]): string {
  if (phase !== "PLAYING") return "";
  const first = pawns.findIndex((pawn) => readRat(pawn).place === 1);
  return first < 0 ? "" : `${names[first]} ist im Kanal. Beeilung!`;
}
