import {
  findSafeInterval,
  findTremble,
  readDial,
  readSpin,
  safeCracker,
  type SafeCrackerDetails,
  type SafeCrackerSecrets,
} from "../../shared/minigames/safe-cracker.ts";
import { idle, stepsPerSecond } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** Until it has noticed the needle, at least and at most. */
  fastest: number;
  slowest: number;
  /** How likely it does not notice at all while the dial spins past. */
  inattention: number;
  /** By so many marks it is wrong about where that was. */
  mistake: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { fastest: 8, slowest: 17, inattention: 0.28, mistake: 3.8 },
  AVERAGE: { fastest: 8, slowest: 15, inattention: 0.23, mistake: 3.3 },
  STRONG: { fastest: 7, slowest: 14, inattention: 0.18, mistake: 2.8 },
};

/** Weaker than this, nobody sees the needle move. */
const visible = 0.15;
/** So long it waits for the bolt before it tries another mark. */
const patience = safeCracker.holdSteps + 5;

/** Listens at the door of its own safe, with nothing but the keys. */
export function createSafeCrackerBot(
  observe: () => Observation<SafeCrackerDetails, SafeCrackerSecrets>,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let direction = random() < 0.5 ? -1 : 1;
  let knownCount = 0;
  /** When it reacts to the needle, or Infinity if it does not see it. */
  let reactsAt: number | undefined;
  /** Where it believes the place to be. */
  let guess: number | undefined;
  let waitedSteps = 0;

  function searchAgain(): void {
    direction = random() < 0.5 ? -1 : 1;
    reactsAt = guess = undefined;
    waitedSteps = 0;
  }

  const drawMistake = () => weakness.mistake * (random() + random() - 1);

  return (pawns, step) => {
    const me = pawns[position];
    if (!me) return idle;
    const { opened, catches, wins } = observe().details;
    if (findSafeInterval(wins, step)) {
      searchAgain();
      return idle;
    }
    const count = opened[position]?.count ?? 0;
    if (count !== knownCount) {
      knownCount = count;
      searchAgain();
    }
    const dial = readDial(me);
    const catchesAt = catches[position === 0 ? 0 : 1] ?? undefined;
    const round = wins.length;
    const isTrembling =
      catchesAt !== undefined && findTremble(dial, catchesAt, round) > visible;
    if (guess === undefined) {
      if (isTrembling && reactsAt === undefined) {
        const { fastest, slowest, inattention } = weakness;
        const time = drawInteger(random, fastest, slowest);
        reactsAt = random() < inattention ? Infinity : step + time;
      }
      // Out of sight, the next time it comes around is another chance.
      if (!isTrembling && reactsAt === Infinity) reactsAt = undefined;
      if (reactsAt === undefined || step < reactsAt) {
        return { ...idle, x: direction };
      }
      if (catchesAt === undefined) {
        // Spun far past it before the hand stopped, so back the same way.
        direction = -direction;
        reactsAt = undefined;
        return idle;
      }
      guess = catchesAt + drawMistake();
    }
    const missing = guess - dial;
    // The dial still moves a bit while the finger comes off the key.
    const reach = Math.max(0.6, Math.abs(readSpin(me)) / stepsPerSecond);
    if (Math.abs(missing) > reach) {
      waitedSteps = 0;
      return { ...idle, x: Math.sign(missing) };
    }
    waitedSteps++;
    if (waitedSteps > patience) {
      if (catchesAt === undefined) searchAgain();
      else guess = catchesAt + drawMistake() * 0.6;
      waitedSteps = 0;
    }
    return idle;
  };
}
