import {
  createWaitingPawns,
  findGoalSide,
  findPlate,
  findSchedule,
  isAcross,
  shortCircuit as rules,
  type ShortCircuitDetails,
} from "../../../shared/minigames/short-circuit.ts";
import { hasFallen, stepsPerSecond } from "../../../shared/movement.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatShortCircuit } from "./flat-picture.ts";
import { Floor } from "./floor.ts";
import { createShortCircuitSounds } from "./sounds.ts";

export const shortCircuit: Minigame = {
  title: "Kurzschluss",
  motto: "Merk dir, welche Platten unter Strom stehen",
  explanation:
    "Die heißen Platten leuchten kurz auf. Dann ist das Licht aus, die Schranke geht hoch und alle müssen rüber auf die andere Matte. Wer falsch tritt oder trödelt, ist gar.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen. Springen hilft hier keinem" },
    {
      keys: "Umschalt oder J",
      meaning: "Schubsen. Zum Beispiel auf eine heiße Platte",
    },
  ],
  verdicts: { winner: "Gut isoliert", others: "Gar" },

  describeExit(names) {
    const list = new Intl.ListFormat("de").format(names);
    return `${list} ${names.length === 1 ? "ist" : "sind"} gut durch.`;
  },

  start(details) {
    const floor = new Floor(details as ShortCircuitDetails);
    return {
      move: floor.move,
      waitingPawns: createWaitingPawns((details as ShortCircuitDetails).places),
      update: (news) => floor.update(news as ShortCircuitDetails),
      readMeter: (moment) => readMeter(floor, moment),
      describePawn: (position, moment) => describePawn(floor, position, moment),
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
