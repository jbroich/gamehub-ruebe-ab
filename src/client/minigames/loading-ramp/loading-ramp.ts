import {
  createLoadingRampPawns,
  findPlatform,
  loadingRamp as rules,
  type LoadingRampDetails,
  type Loss,
  Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Minigame } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { createFlatLoadingRamp } from "./flat-picture.ts";
import { createLoadingRampSounds } from "./sounds.ts";

/** For so many steps, a loss is news. */
const newsSteps = 1.6 * stepsPerSecond;

export const loadingRamp: Minigame = {
  title: "Rampensau",
  motto: "Schubs alle von der Rampe, bevor sie wegfährt",
  explanation:
    "Jeder Abwurf bringt einen Punkt, jeder Sturz kostet einen. Wer führt, steht im Scheinwerfer und bringt doppelt. Und blinkt deine Platte, holt sie gleich ein Laster ab.",
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Schubsen, wer vor dir steht" },
    { keys: "Leertaste", meaning: "Springen, auch über die Lücken" },
  ],
  verdicts: { winner: "Größte Rampensau", others: "Abgeladen" },

  // The news say more than that, see `tellNews`.
  describeExit: () => "",

  start(details, figureCount) {
    const ramp = new Ramp(details as LoadingRampDetails);
    return {
      move: ramp.move,
      waitingPawns: createLoadingRampPawns(figureCount),
      update(news) {
        ramp.details = news as LoadingRampDetails;
      },
      adjust: (pawn, seenStep, step) => rideAlong(pawn, ramp, seenStep, step),
      readMeter: ({ step }) => ({
        value: formatTime(
          Math.ceil(Math.max(0, rules.lastStep - step) / stepsPerSecond),
        ),
        caption: "bis Feierabend",
      }),
      describePawn: (position) => describePoints(ramp, position),
      tellNews: (moment, names) => tellNews(ramp, moment, names),
      async loadScenery() {
        const { buildLoadingRampScenery, fieldOfView } =
          await import("../../scene/loading-ramp/loading-ramp-scenery.ts");
        return { build: buildLoadingRampScenery(ramp), fieldOfView };
      },
      flatPicture: createFlatLoadingRamp(ramp),
      sounds: createLoadingRampSounds(ramp),
    };
  },
};

/**
 * The others are shown in the past, but there is only one of each platform. So
 * whoever rides on one moves along with it.
 */
export function rideAlong(
  pawn: Pawn,
  ramp: Ramp,
  seenStep: number,
  shownStep: number,
): Pawn {
  if (pawn.y < 0) return pawn;
  const from = findPlatform(pawn, ramp.platformsAt(seenStep));
  if (!from) return pawn;
  const to = ramp.offsetAt(from.bay, shownStep) ?? from.z;
  return { ...pawn, z: pawn.z + to - from.z };
}

function describePoints(ramp: Ramp, position: number): string {
  const count = ramp.details.points[position] ?? 0;
  if (ramp.leader === position) return `führt mit ${count}`;
  return count === 1 ? "1 Punkt" : `${count} Punkte`;
}

function tellNews(
  ramp: Ramp,
  { step }: Moment,
  names: readonly string[],
): string {
  const { lastLoss } = ramp.details;
  if (!lastLoss || step < lastLoss.step || step > lastLoss.step + newsSteps) {
    return "";
  }
  return describeLoss(lastLoss, names);
}

function describeLoss(
  { position, by, worth, isTaken }: Loss,
  names: readonly string[],
): string {
  const loser = names[position] ?? "";
  if (by === undefined) {
    return isTaken
      ? `${loser} fährt mit. Gute Reise!`
      : `${loser} fällt ganz von allein.`;
  }
  const winner = names[by] ?? "";
  if (worth > rules.usualWorth) {
    return `${winner} schubst ${loser} aus dem Rampenlicht: +${worth}!`;
  }
  return isTaken
    ? `${winner} verlädt ${loser}: +${worth}`
    : `${winner} räumt ${loser} ab: +${worth}`;
}
