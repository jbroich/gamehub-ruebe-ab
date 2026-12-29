import {
  createLoadingRampPawns,
  findPlatform,
  loadingRamp as rules,
  type LoadingRampDetails,
  type Loss,
  Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { formatTime } from "../frame/numbers.ts";
import type { Happening, Minigame, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { loadingRampDemo } from "./demo.ts";
import { createFlatLoadingRamp } from "./flat-picture.ts";
import { createLoadingRampSounds } from "./sounds.ts";

/** For so many steps, a loss is news. */
const newsSteps = 1.6 * stepsPerSecond;

export const loadingRamp: Minigame = {
  title: "Rampensau",
  motto: "Wer runterfällt, steht im Dunkeln",
  goal: "Wer am Ende im Rampenlicht steht, gewinnt.",
  explanation:
    "Im Licht steht, wer am seltensten gefallen ist. Blinkt eine Platte, holt sie gleich ein Laster ab.",
  demo: loadingRampDemo,
  keys: [
    { keys: "WASD oder Pfeile", meaning: "Laufen" },
    { keys: "Umschalt oder J", meaning: "Schubsen" },
    { keys: "Leertaste", meaning: "Springen" },
  ],
  verdicts: { winner: "Größte Rampensau", others: "Abgeladen" },

  // The news say more than that, see `tellNews`.
  describeExit: () => "",

  start(details, figureCount) {
    const ramp = new Ramp(details as LoadingRampDetails);
    const reporter = new Reporter(ramp);
    return {
      move: ramp.move,
      waitingPawns: createLoadingRampPawns(figureCount),
      join(own) {
        reporter.own = own;
      },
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
      describePawn: (position) => describeFalls(ramp, position),
      readScore(position) {
        const value = ramp.details.falls[position] ?? 0;
        return { value, text: `${value}x`, isLowBest: true };
      },
      findHappenings: (moment) => reporter.findHappenings(moment),
      findTarget: (own, moment) => findWayOut(ramp, own, moment),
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

function describeFalls(ramp: Ramp, position: number): string {
  if (ramp.leader === position) return "im Rampenlicht";
  const count = ramp.details.falls[position] ?? 0;
  return count === 0 ? "noch nie gefallen" : `${count}x gefallen`;
}

/** From a platform that is about to leave to the closest one that stays. */
function findWayOut(
  ramp: Ramp,
  own: number,
  { pawns, step }: Moment,
): ScenePlace | undefined {
  const pawn = pawns[own];
  if (!pawn || !isInDanger(ramp, pawn, step)) return undefined;
  const [closest] = ramp
    .safeBaysAt(step)
    .map((bay) => ramp.findBayX(bay))
    .toSorted(
      (one, other) => Math.abs(one - pawn.x) - Math.abs(other - pawn.x),
    );
  return closest === undefined ? undefined : [closest, 0, 0];
}

function isInDanger(ramp: Ramp, pawn: Pawn, step: number): boolean {
  return !hasFallen(pawn) && ramp.findUrgency(ramp.findBay(pawn.x), step) > 0;
}

/** Tells who has thrown somebody off, and warns the own player of a truck. */
class Reporter {
  own = -1;
  readonly #ramp: Ramp;
  #toldLoss = 0;
  #isWarned = false;

  constructor(ramp: Ramp) {
    this.#ramp = ramp;
  }

  findHappenings({ phase, pawns, step }: Moment): Happening[] {
    if (phase !== "PLAYING") return [];
    const happenings: Happening[] = [];
    const { lastLoss } = this.#ramp.details;
    if (lastLoss && lastLoss.step > this.#toldLoss && step >= lastLoss.step) {
      this.#toldLoss = lastLoss.step;
      const { by } = lastLoss;
      const isNews = by !== undefined && step < lastLoss.step + newsSteps;
      if (isNews) {
        happenings.push({ kind: "BRING", position: by, text: "Und tschüs" });
      }
    }
    const pawn = pawns[this.own];
    const isWarned = pawn !== undefined && isInDanger(this.#ramp, pawn, step);
    if (isWarned && !this.#isWarned) {
      happenings.push({ kind: "WARN", position: this.own, text: "Weg da!" });
    }
    this.#isWarned = isWarned;
    return happenings;
  }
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
  { position, by, isTaken }: Loss,
  names: readonly string[],
): string {
  const loser = names[position] ?? "";
  if (by === undefined) {
    return isTaken
      ? `${loser} fährt mit. Gute Reise!`
      : `${loser} fällt ganz von allein.`;
  }
  const winner = names[by] ?? "";
  return `${winner} ${isTaken ? "verlädt" : "räumt"} ${loser}${isTaken ? "" : " ab"}.`;
}
