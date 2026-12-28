import {
  findCrew,
  type Mallet,
  readMallet,
  readSaw,
  type Saw,
  teamOf,
} from "../../shared/minigames/crosscut.ts";
import { idle } from "../../shared/movement.ts";
import type { Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How late it usually takes over and lets go. */
  delay: number;
  spread: number;
  /** How late whoever has the mallet sees the light. */
  reaction: number;
  /** How often they really wait for it. */
  care: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { delay: 6.6, spread: 7, reaction: 15, care: 0.75 },
  AVERAGE: { delay: 5.2, spread: 6.4, reaction: 11, care: 0.87 },
  STRONG: { delay: 3, spread: 4.8, reaction: 8, care: 0.97 },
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
    const steer = createHammerer(options);
    return (pawns, step) => {
      const pawn = pawns[position];
      return { ...idle, jump: !!pawn && steer(readMallet(pawn), step) };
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

/** Hits the wedge once it is lit, and now and then a bit too early. */
function createHammerer({
  reaction,
  spread,
  care,
  random,
}: Options): (mallet: Mallet, step: number) => boolean {
  let strikesAt = Infinity;
  let known = -1;

  return ({ litSteps, waitSteps, count, busySteps }, step) => {
    if (count !== known && waitSteps <= 12 && busySteps === 0) {
      // Everybody gets nervous when it has been dark for that long.
      known = count;
      const isPatient = random() < care;
      strikesAt = isPatient ? Infinity : step + 9 * random();
    }
    if (litSteps > 0 && strikesAt === Infinity) {
      strikesAt = step + reaction + spread * drawAround(random);
    }
    if (step < strikesAt || busySteps > 0) return false;
    strikesAt = Infinity;
    return true;
  };
}
