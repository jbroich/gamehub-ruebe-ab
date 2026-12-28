import {
  hasFallen,
  type Pawn,
  shoveCoolDown,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { type Action, jumpSeconds, staggerSeconds } from "./animation.ts";
import type { Figure } from "./figure.ts";

// The jump of `movement.ts`. The tests jump there and compare.
const gravity = 30;
const jumpSpeed = 9;
/** After that, the arms are free again, long before the next shove. */
const shoveSeconds = 0.45;

/** Slower than this, a pawn only comes to rest. */
const walkFrom = 0.4;
/** In meters per second. The keyboard only knows running at full speed. */
const runFrom = 3;

function speedOf({ velocityX, velocityZ }: Pawn): number {
  return Math.hypot(velocityX, velocityZ);
}

function secondsSinceShove({ shoveCoolDownSteps }: Pawn): number {
  return (shoveCoolDown - shoveCoolDownSteps) / stepsPerSecond;
}

/**
 * What somebody has to see who looks at this pawn. Standing on something is not
 * jumping, however high it is. In a scene, `Footing` takes care that nobody
 * rests at the top of a jump.
 */
export function actionOf(pawn: Pawn): Action {
  if (hasFallen(pawn)) return "FALL";
  if (pawn.staggerSteps > 0) return "STAGGER";
  if (secondsSinceShove(pawn) < shoveSeconds) return "SHOVE";
  if (pawn.y > 0 && pawn.velocityY !== 0) return "JUMP";
  const speed = speedOf(pawn);
  if (speed < walkFrom) return "STAND";
  return speed < runFrom ? "WALK" : "RUN";
}

/**
 * How long it has been doing that. Follows from the pawn alone, so that a page
 * that was just loaded joins in at the right moment. Undefined if the pawn does
 * not tell.
 */
export function secondsOf(pawn: Pawn, action: Action): number | undefined {
  switch (action) {
    case "JUMP":
      return (jumpSpeed - pawn.velocityY) / gravity;
    case "STAGGER":
      // The body already gives way while the feet still stand.
      if (pawn.stopSteps) return 0;
      return staggerSeconds - pawn.staggerSteps / stepsPerSecond;
    case "SHOVE":
      return secondsSinceShove(pawn);
    default:
      return undefined;
  }
}

/** What a figure does, and for how long already, if anybody knows. */
export interface Performance {
  readonly action: Action;
  readonly seconds?: number;
  /** Where it looks, if not where its pawn does. At 0, into the camera. */
  readonly heading?: number;
  /**
   * How far whatever is below the feet leans, as an angle around z. Positive to
   * the left side of the picture.
   */
  readonly tilt?: number;
}

/** The angle a pawn looks at, as a figure understands it. */
export function headingOf({ facingX, facingZ }: Pawn): number {
  return Math.atan2(facingX, facingZ);
}

/**
 * Lets a figure do what its pawn does. Call it before every frame, with the pawn
 * as it is shown. Minigames need nothing else to move the gang.
 * @param action Only for games in which pawns do something else than walking.
 */
export function followPawn(
  figure: Figure,
  pawn: Pawn,
  /** See `Scenery.turnToCamera`. */
  turnToCamera = 0,
  action = actionOf(pawn),
  seconds = secondsOf(pawn, action),
): void {
  figure.position.set(pawn.x, pawn.y, pawn.z);
  // Nothing at all for whoever looks into the camera or away from it, so that
  // nobody ever jumps from one side to the other.
  const heading = headingOf(pawn);
  figure.heading = heading - turnToCamera * Math.sin(heading);
  figure.speed = speedOf(pawn);
  figure.course =
    figure.speed > 0
      ? Math.atan2(pawn.velocityX, pawn.velocityZ) - figure.heading
      : 0;
  figure.airSeconds = jumpSeconds;
  figure.perform(action, seconds);
}
