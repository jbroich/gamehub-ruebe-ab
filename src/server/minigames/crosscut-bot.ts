import {
  crosscut,
  findCrew,
  isTurning,
  readJump,
  readSaw,
  type Saw,
  teamOf,
} from "../../shared/minigames/crosscut.ts";
import { idle, stepsPerSecond } from "../../shared/movement.ts";
import type { Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How late it usually takes over and lets go. */
  delay: number;
  spread: number;
  /** How often a jumper really looks at the saw before jumping. */
  care: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { delay: 2.6, spread: 5.6, care: 0.6 },
  AVERAGE: { delay: 2.1, spread: 4.6, care: 0.8 },
  STRONG: { delay: 1.6, spread: 3.8, care: 0.95 },
};

/** So many steps before the end of a pull, everybody sees it coming. */
const foresight = 6;
/** If nobody does anything, somebody has to begin. Not both at once. */
const patience = { left: 18, right: 32 };

/** Plays Baumsäge. Sees the saw like everybody else. */
export function createCrosscutBot({
  position,
  strength,
  random,
  figureCount,
}: BotOptions & { readonly figureCount: number }): Autopilot {
  const crew = findCrew(teamOf(position, figureCount), figureCount);
  const options = { ...weaknesses[strength], random };
  if (position === crew.top) {
    const steer = createJumper(options);
    return (pawns, step) => {
      const pawn = pawns[position];
      const isUp = !pawn || readJump(pawn) > 0;
      return { ...idle, jump: !isUp && steer(readSaw(pawns, crew), step) };
    };
  }
  const isLeft = position === crew.left;
  const steer = createSawyer(options, isLeft);
  return (pawns, step) => ({
    ...idle,
    jump: steer(readSaw(pawns, crew), step),
  });
}

type Options = Weaknesses & { readonly random: Random };

/** Around 0, and rarely further away than 1. */
const drawAround = (random: Random) => random() + random() - 1;

function createSawyer(
  { delay, spread, random }: Options,
  isLeft: boolean,
): (saw: Saw, step: number) => boolean {
  /** -1 for whoever pulls to the left. */
  const own = isLeft ? -1 : 1;
  let isPulling = false;
  /** When the hand really does what it wants to do. */
  let changesAt = Infinity;

  return (saw, step) => {
    const way = saw.blade * own;
    const wantsChange = isPulling
      ? stepsUntil(1 - way, saw.speed * own) < foresight
      : stepsUntil(1 + way, -saw.speed * own) < foresight ||
        (way < 0.9 &&
          saw.restSteps > (isLeft ? patience.left : patience.right));
    if (wantsChange && changesAt === Infinity) {
      const left = isPulling
        ? stepsUntil(1 - way, saw.speed * own)
        : stepsUntil(1 + way, -saw.speed * own);
      const arrival = Number.isFinite(left) ? left : 0;
      const wish = step + arrival + delay + spread * drawAround(random);
      changesAt = Math.max(step, wish);
    }
    if (saw.jamSteps > 0) {
      // Everybody lets go, and the one who has further to go begins.
      isPulling = false;
      changesAt = way < 0 ? step + saw.jamSteps + 3 : Infinity;
    }
    if (step >= changesAt) {
      isPulling = !isPulling;
      changesAt = Infinity;
    }
    return isPulling;
  };
}

/** Until the blade is there. Infinity if it goes the other way. */
function stepsUntil(distance: number, speed: number): number {
  if (distance <= 0) return 0;
  return speed > 0 ? distance / speed : Infinity;
}

const jumpSteps =
  (2 * crosscut.jump.speed * stepsPerSecond) / crosscut.jump.gravity;

function createJumper({
  care,
  spread,
  random,
}: Options): (saw: Saw, step: number) => boolean {
  let jumpsAt = Infinity;
  let restsUntil = 0;

  return (saw, step) => {
    if (step < restsUntil) return false;
    if (jumpsAt === Infinity && saw.pinch > 0.16) {
      jumpsAt = step + spread * random();
      const stroke = 2 / Math.max(0.05, averageSpeed(saw));
      if (random() < care) {
        // The next turn that is still far enough away.
        const next = isTurning(saw, 0.95)
          ? stroke
          : (1 - saw.blade * Math.sign(saw.speed || 1)) / averageSpeed(saw);
        let turn = step + next;
        while (turn < step + jumpSteps) turn += stroke;
        jumpsAt = turn - jumpSteps + spread * drawAround(random);
      }
    }
    if (step < jumpsAt) return false;
    jumpsAt = Infinity;
    restsUntil = step + jumpSteps + 2 + 5 * random();
    return true;
  };
}

/** Over a whole pull, with the way until it is up to speed. */
function averageSpeed({ swing }: Saw): number {
  const { slowest, fastest } = crosscut;
  return 0.8 * (slowest + (fastest - slowest) * swing);
}
