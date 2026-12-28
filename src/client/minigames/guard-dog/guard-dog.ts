import {
  createGuardDogPawns,
  distanceBetween,
  guardDog as rules,
  type GuardDogDetails,
  lastStep,
  Yard,
} from "../../../shared/minigames/guard-dog.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { KeyHelp, Minigame, ScenePlace, Team } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { guardDogDemo } from "./demo.ts";
import { createFlatGuardDog } from "./flat-picture.ts";
import { createHappeningFinder } from "./happenings.ts";
import { createGuardDogSounds } from "./sounds.ts";

const dogKeys: readonly KeyHelp[] = [
  { keys: "WASD oder Pfeile", meaning: "Jagen" },
  { keys: "Umschalt oder J", meaning: "Zuschnappen" },
];
const thiefKeys: readonly KeyHelp[] = [
  { keys: "WASD oder Pfeile", meaning: "Zum Baum, dann zur Karre" },
  { keys: "Leertaste", meaning: "Springen, dann beißt nix" },
];

export const guardDog: Minigame = {
  title: "Kettenhund",
  motto: "Die Kette ist kurz, die Wurst ist lang",
  goal: "Genug Wurst in den Schubkarren, oder der Hund gewinnt",
  demo: guardDogDemo,
  explanation:
    "Die gestrichelte Linie zeigt, wie weit der Hund kommt. Um Bäume gewickelt wird die Kette kürzer.",
  keys: [],
  verdicts: { winner: "Pappsatt", others: "Der Magen knurrt" },

  // Nobody ever leaves this yard before it is over.
  describeExit: () => "",

  start(details, figureCount) {
    const yard = new Yard(figureCount);
    yard.details = details as GuardDogDetails;
    return {
      move: yard.move,
      waitingPawns: createGuardDogPawns(figureCount),
      update(news) {
        yard.details = news as GuardDogDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, lastStep - step) / stepsPerSecond),
        ),
        caption: describeLeft(yard.plan.goal - yard.stolen),
      }),
      teams: createTeams(yard),
      describePawn: (position, moment) => describePawn(position, moment, yard),
      readScore: (position) =>
        yard.isDog(position)
          ? { value: yard.details.bites.reduce((sum, count) => sum + count, 0) }
          : { value: yard.stolen, goal: yard.plan.goal },
      findHappenings: createHappeningFinder(yard),
      findTarget: (own, { pawns }) => findTarget(own, pawns, yard),
      async loadScenery() {
        const { buildGuardDogScenery, fieldOfView } =
          await import("../../scene/guard-dog/guard-dog-scenery.ts");
        return { build: buildGuardDogScenery(yard), fieldOfView };
      },
      flatPicture: createFlatGuardDog(yard),
      sounds: createGuardDogSounds(yard),
    };
  },
};

/** So many are worth the way to the barrow. */
const enoughLoot = 2;

/** To the closest tree with something on it, to a barrow, or to a thief. */
function findTarget(
  own: number,
  pawns: readonly Pawn[],
  yard: Yard,
): ScenePlace | undefined {
  const me = pawns[own];
  if (!me) return undefined;
  const { trees, barrows } = yard.plan;
  const goals = yard.isDog(own)
    ? pawns.slice(yard.dogCount).filter((thief) => {
        const range = yard.rangeOf(own, me);
        return distanceBetween(range, thief) < range.radius + 1;
      })
    : (me.loot ?? 0) >= enoughLoot
      ? barrows
      : trees.filter((_, tree) => (yard.details.trees[tree] ?? 0) > 0);
  const [closest] = goals
    .map(({ x, z }) => ({ x, z }))
    .toSorted(
      (one, other) => distanceBetween(me, one) - distanceBetween(me, other),
    );
  return closest && [closest.x, 0, closest.z];
}

function describeLeft(count: number): string {
  if (count <= 0) return "alles weg";
  return count === 1 ? "noch 1 Wurst" : `noch ${count} Würste`;
}

function createTeams({ dogCount, plan, details }: Yard): Team[] {
  const everybody = Array.from(
    { length: details.figureCount },
    (_, index) => index,
  );
  const isAlone = dogCount === 1;
  return [
    {
      name: isAlone ? "Kettenhund" : "Kettenhunde",
      task: isAlone
        ? "Verteidige die Wurst, bis der Metzger kommt."
        : "Verteidigt die Wurst, und kreuzt nicht eure Ketten.",
      keys: dogKeys,
      positions: everybody.slice(0, dogCount),
    },
    {
      name: "Wurstdiebe",
      task: `Bringt ${plan.goal} Würste zu den Schubkarren.`,
      keys: thiefKeys,
      positions: everybody.slice(dogCount),
    },
  ];
}

function describePawn(
  position: number,
  { phase, pawns, winners }: Moment,
  yard: Yard,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  const isDog = yard.isDog(position);
  if (phase === "EXPLAINING") return isDog ? "an der Kette" : "hat Hunger";
  if (phase === "RANKING") {
    if (!winners.includes(position))
      return isDog ? "böser Hund" : "geht leer aus";
    return isDog ? "braver Hund" : "fette Beute";
  }
  return isDog ? describeDog(position, pawn, yard) : describeThief(pawn);
}

function describeDog(dog: number, pawn: Pawn, yard: Yard): string {
  const { leash = [], staggerSteps } = pawn;
  if (staggerSteps > 0) return "Kette zu kurz";
  if (leash.some(({ side }) => side === 0)) return "verheddert";
  if (leash.length > 0) return "verwickelt";
  return yard.isTaut(dog, pawn) ? "Kette straff" : "schnüffelt";
}

function describeThief({
  loot = 0,
  pullSteps = 0,
  staggerSteps,
}: Pawn): string {
  if (staggerSteps > rules.tripSteps) return "gebissen";
  if (staggerSteps > 0) return "liegt im Dreck";
  if (loot === 0) return pullSteps > 0 ? "zerrt" : "leere Hände";
  return loot === 1 ? "1 Wurst dabei" : `${loot} Würste dabei`;
}
