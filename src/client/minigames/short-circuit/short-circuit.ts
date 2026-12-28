import {
  createWaitingPawns,
  findGoalSide,
  findPlate,
  findSchedule,
  floorHalfWidth,
  isAcross,
  shortCircuit as rules,
  type ShortCircuitDetails,
} from "../../../shared/minigames/short-circuit.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { Outlived } from "../outlived.ts";
import { demo } from "./demo.ts";
import { createFlatShortCircuit } from "./flat-picture.ts";
import { Floor } from "./floor.ts";
import { createShortCircuitSounds } from "./sounds.ts";

export const shortCircuit: Minigame = {
  title: "Kurzschluss",
  motto: "Merk dir, welche Platten unter Strom stehen",
  goal: "Lauf rüber, ohne auf eine heiße Platte zu treten.",
  demo,
  explanation: "Wer trödelt, ist auch gar. Der Letzte gewinnt.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Andere wegschubsen" },
  ],
  verdicts: { winner: "Gut isoliert", others: "Gar" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return `${list} ${names.length === 1 ? "ist" : "sind"} gut durch.`;
  },

  start(details) {
    const floor = new Floor(details as ShortCircuitDetails);
    const outlived = new Outlived();
    return {
      move: floor.move,
      waitingPawns: createWaitingPawns((details as ShortCircuitDetails).places),
      update: (news) => floor.update(news as ShortCircuitDetails),
      readMeter: (moment) => readMeter(floor, moment),
      describePawn: (position, moment) => describePawn(floor, position, moment),
      readScore: (position, moment) => outlived.readScore(position, moment),
      findHappenings: watchFloor(floor),
      findTarget: (own, moment) => findOtherMat(floor, own, moment),
      async loadScenery() {
        const { buildShortCircuitScenery, fieldOfView } =
          await import("../../scene/short-circuit/short-circuit-scenery.ts");
        return { build: buildShortCircuitScenery(floor), fieldOfView };
      },
      flatPicture: createFlatShortCircuit(floor),
      sounds: createShortCircuitSounds(floor),
    };
  },
};

/** How much time is left to get across, or what to do until then. */
function readMeter({ round, isOff }: Floor, { step, seenStep }: Moment) {
  const caption = `Runde ${round.number + 1} von ${rules.rounds.length}`;
  const { opensAt } = findSchedule(round);
  if (isOff || step > round.endsAt) return { value: "Aus!", caption };
  if (seenStep < round.startsAt) return { value: "Achtung!", caption };
  if (step <= opensAt) return { value: "Merken!", caption };
  const left = (round.endsAt - step) / stepsPerSecond;
  return { value: left.toFixed(1).replace(".", ","), caption };
}

/** In steps. So long before the end, whoever is still there gets nervous. */
const lastCall = 45;

/** Everybody who gets across, and everybody who might not make it. */
function watchFloor(floor: Floor) {
  /** Up to which round somebody has been told. */
  const arrived = new Map<number, number>();
  const warned = new Map<number, number>();
  return ({ pawns, step, phase }: Moment): Happening[] => {
    const { round, isOff } = floor;
    const { opensAt } = findSchedule(round);
    if (phase !== "PLAYING" || isOff || step <= opensAt) return [];
    if (step > round.endsAt) return [];
    return pawns.flatMap((pawn, position): Happening[] => {
      const isNew = (told: Map<number, number>) => {
        if (told.get(position) === round.number) return false;
        told.set(position, round.number);
        return true;
      };
      if (hasFallen(pawn)) return [];
      if (isAcross(pawn, round)) {
        if (!isNew(arrived)) return [];
        // Too late for a warning.
        warned.set(position, round.number);
        return [{ kind: "BRING", position, text: "Drüben!" }];
      }
      const isLate = step > round.endsAt - lastCall;
      return isLate && isNew(warned)
        ? [{ kind: "WARN", position, text: "Hopp!" }]
        : [];
    });
  };
}

/** Only on which side it is, but not which way is safe. */
function findOtherMat(
  { round, isOff }: Floor,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  const isWaiting = step <= findSchedule(round).opensAt;
  if (!pawn || isOff || isWaiting || isAcross(pawn, round)) return undefined;
  const x = findGoalSide(round) * (floorHalfWidth + rules.matWidth / 2);
  return [x, 0, 0];
}

function describePawn(
  { round }: Floor,
  position: number,
  { phase, pawns, winners, step }: Moment,
): string {
  const pawn = pawns[position];
  if (!pawn) return "";
  if (hasFallen(pawn)) return "gut durch";
  if (phase === "EXPLAINING") return "noch roh";
  if (phase === "COUNTDOWN") return "wird schon nervös";
  if (phase === "RANKING") {
    return winners.includes(position) ? "gut isoliert" : "steht noch";
  }
  if (step <= findSchedule(round).opensAt) return "merkt sich was";
  if (pawn.staggerSteps > 0) return "wird geschubst";
  if (isAcross(pawn, round)) return "drüben";
  if (findPlate(pawn) !== undefined) return "auf Zehen";
  const isWaiting = pawn.x * findGoalSide(round) < 0;
  return isWaiting ? "traut sich nicht" : "drüben";
}
