import {
  type BottleHuntDetails,
  bottleHunt as rules,
  createAlleyMove,
  createBottleHuntPawns,
  findLoad,
  findMachines,
  type Machine,
} from "../../../shared/minigames/bottle-hunt.ts";
import { findDistance, type Place } from "../../../shared/minigames/circle.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { bottleHuntDemo } from "./demo.ts";
import { createFlatBottleHunt } from "./flat-picture.ts";
import { createBottleHuntSounds } from "./sounds.ts";

/** From so many bottles on, the way to a machine is worth it. */
const worthwhileLoad = 4;
/** What a point is worth on every receipt, in cents. */
const deposit = 25;

/** What a page knows about the alley. The scene and the flat picture share it. */
export interface Alley {
  details: BottleHuntDetails;
}

export const bottleHunt: Minigame = {
  title: "Pfandjagd",
  motto: "Schlepp Flaschen zum Automaten",
  goal: "Wer am Ende das meiste Pfandgeld hat, gewinnt.",
  explanation: "Jede Flasche bringt 25 Cent. Wer viele schleppt, wird langsam.",
  demo: bottleHuntDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen. Einsammeln geht von allein" },
    { keys: "Umschalt oder J", meaning: "Schubsen, dann fallen Flaschen" },
    { keys: "Leertaste", meaning: "Springen" },
  ],
  verdicts: { winner: "Schwimmt in Kleingeld", others: "Leergut" },

  // Nobody ever is.
  describeExit: () => "",

  start(details, figureCount) {
    const alley: Alley = { details: details as BottleHuntDetails };
    const machines = findMachines(figureCount);
    return {
      move: createAlleyMove(figureCount),
      waitingPawns: createBottleHuntPawns(figureCount),
      sounds: createBottleHuntSounds(() => alley.details),
      update(news) {
        alley.details = news as BottleHuntDetails;
      },
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, rules.lastStep - step) / stepsPerSecond),
        ),
        caption: "bis Ladenschluss",
      }),
      describePawn(position, { pawns }) {
        const load = findLoad(pawns[position] as Pawn);
        if (load === 0) return "sucht Flaschen";
        return load === 1 ? "1 Flasche" : `${load} Flaschen`;
      },
      readScore(position) {
        const value = alley.details.points[position] ?? 0;
        return { value, text: formatMoney(value) };
      },
      findHappenings: findBottleNews,
      findTarget: (own, moment) => findGoal(alley, machines, own, moment),
      async loadScenery() {
        const { buildBottleHuntScenery, fieldOfView } =
          await import("../../scene/bottle-hunt/bottle-hunt-scenery.ts");
        return { build: buildBottleHuntScenery(alley), fieldOfView };
      },
      flatPicture: createFlatBottleHunt(alley),
    };
  },
};

export function formatMoney(points: number): string {
  const euros = (points * deposit) / 100;
  return `${euros.toFixed(2).replace(".", ",")} €`;
}

/** What a tower tells about: it gets higher, or half of it falls down. */
function findBottleNews(moment: Moment, before: Moment): Happening[] {
  return moment.pawns.flatMap((pawn, position): Happening[] => {
    const change = findLoad(pawn) - findLoad(before.pawns[position] ?? pawn);
    if (change > 0) return [{ kind: "TAKE", position }];
    // Whoever feeds a machine gets rid of them one after the other.
    if (change < 0 && pawn.staggerSteps > 0) {
      return [{ kind: "LOSE", position, text: `${change} Flaschen` }];
    }
    return [];
  });
}

/** With a tower to the machine, and without one to the closest bottle. */
function findGoal(
  { details: { bottles } }: Alley,
  machines: readonly Machine[],
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn) return undefined;
  const findClosest = <Goal extends Place>(goals: readonly Goal[]) =>
    goals.toSorted(
      (one, other) => findDistance(one, pawn) - findDistance(other, pawn),
    )[0];
  const lying = bottles.filter((bottle) => bottle.step <= step);
  const isLoaded = findLoad(pawn) >= worthwhileLoad || lying.length === 0;
  const goal = isLoaded
    ? findClosest(machines.map(({ counter }) => counter))
    : findClosest(lying);
  return goal && [goal.x, 0, goal.z];
}
