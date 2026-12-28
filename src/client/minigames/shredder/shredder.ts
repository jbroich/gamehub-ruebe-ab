import {
  Belt,
  createShredderPawns,
  frontZ,
  shredder as rules,
  type ShredderDetails,
} from "../../../shared/minigames/shredder.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { Alarm } from "../alarm.ts";
import type { Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { formatSpeed, formatTime } from "../frame/numbers.ts";
import { Outlived } from "../outlived.ts";
import { shredderDemo } from "./demo.ts";
import { createFlatShredder } from "./flat-picture.ts";
import { rideAlong } from "./ride.ts";
import { createShredderSounds } from "./sounds.ts";

export const shredder: Minigame = {
  title: "Häcksler",
  motto: "Renn gegen das Band, sonst gibt’s Salat",
  goal: "Bleib als Letztes am Stück!",
  demo: shredderDemo,
  explanation: "Die Messer nehmen jeden, und das Band wird immer schneller.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Rennen, ausweichen" },
    { keys: "Leertaste", meaning: "Springen" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
  ],
  verdicts: { winner: "Noch am Stück", others: "Salat" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return names.length === 1
      ? `${list} ist jetzt Salat.`
      : `${list} sind jetzt ein gemischter Salat.`;
  },

  start(details) {
    const { seed, figureCount, stopsAt } = details as ShredderDetails;
    const belt = new Belt(seed, figureCount);
    belt.stopsAt = stopsAt ?? Infinity;
    const outlived = new Outlived();
    const alarm = new Alarm({
      isNear: ({ z }) => z < dangerZ,
      isOver: ({ z }) => z > safeZ,
      text: "Messer!",
    });
    return {
      move: belt.move,
      waitingPawns: createShredderPawns(seed, figureCount),
      update(news) {
        belt.stopsAt = (news as ShredderDetails).stopsAt ?? Infinity;
      },
      adjust: (pawn, seenStep, step) => rideAlong(pawn, belt, seenStep, step),
      readMeter: ({ step }) => ({
        value: formatTime(Math.min(step, belt.stopsAt) / stepsPerSecond),
        caption: `Band ${formatSpeed(belt.speedAt(Math.ceil(step)))} km/h`,
      }),
      describePawn,
      readScore: (position, moment) => outlived.readScore(position, moment),
      findHappenings: (moment) => alarm.findWarnings(moment),
      findTarget: findWayOut,
      async loadScenery() {
        const { buildShredderScenery, fieldOfView } =
          await import("../../scene/shredder/shredder-scenery.ts");
        return { build: buildShredderScenery(belt), fieldOfView };
      },
      flatPicture: createFlatShredder(belt),
      sounds: createShredderSounds(belt),
    };
  },
};

/** Closer to the blades than this, it smells of vinaigrette. */
const dangerZ = -3;
/** Whoever gets this far ahead again has to be warned once more. */
const safeZ = -1;
/** Whoever is not further ahead than this does not lead. */
const clearLead = 0.4;

/** Away from the blades. Whoever is in front knows that already. */
function findWayOut(own: number, { pawns }: Moment): ScenePlace | undefined {
  const pawn = pawns[own];
  return pawn && pawn.z < rules.startZ + 1 ? [pawn.x, 0, frontZ] : undefined;
}

function describePawn(position: number, moment: Moment): string {
  const { phase, pawns, winners } = moment;
  const pawn = pawns[position];
  if (!pawn) return "";
  if (hasFallen(pawn)) return "Salat";
  if (phase === "EXPLAINING") return "noch frisch";
  if (phase === "COUNTDOWN") return "am Start";
  if (phase === "RANKING") {
    return winners.includes(position) ? "am Stück" : "überlebt";
  }
  if (pawn.staggerSteps > 0) return "wird geschubst";
  if (pawn.y > 0) return isRiding(pawn) ? "fährt Kiste" : "im Sprung";
  if (pawn.z < dangerZ) return "fast Salat";
  const others = pawns.filter(
    (other, index) => index !== position && !hasFallen(other),
  );
  const isLeading = others.every((other) => pawn.z > other.z + clearLead);
  if (isLeading) return "in Führung";
  return pawn.z > frontZ / 2 ? "vorn dabei" : "lässt nach";
}

function isRiding({ y, velocityY }: Pawn): boolean {
  const heights: readonly number[] = [rules.crate.height, rules.barrel.height];
  return velocityY === 0 && heights.includes(y);
}
