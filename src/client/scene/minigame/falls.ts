import { Vector3 } from "three";
import type { Pawn } from "../../../shared/movement.ts";
import type { Exit } from "./minigame-scene.ts";
import { tumble } from "./tumble.ts";

/** The same as in `movement.ts`, so that a fall looks as heavy as a jump. */
const gravity = 30;
/** Everybody lifts off a little, or nobody would see them go over the edge. */
const hopSpeed = 4;
/** Whoever is shoved is fast, but nobody has to fly across the whole yard. */
const fastest = 5.5;
/** Head over heels, once for so many seconds in the air. */
const secondsPerTurn = 0.62;
/** From the ground to the middle of whoever lies on it, or stands. */
const lyingHeight = 0.34;
const middleHeight = 0.85;

interface Place {
  readonly x: number;
  readonly z: number;
}

interface Fall {
  readonly from: Place;
  readonly to: Place;
  readonly heading: number;
  /** How far they have turned in the end, forwards or backwards. */
  readonly angle: number;
  hasLanded: boolean;
}

/**
 * Lets whoever is out fall like something heavy: over the edge, head over heels,
 * and flat onto the ground, where they stay until their pawn comes back. A pawn
 * alone does not know any ground. It falls and slides on, and a figure that is
 * only kept above the ground floats away with it.
 */
export class Falls {
  /** From the edge to the ground, in seconds. */
  readonly seconds: number;
  readonly #falls = new Map<number, Fall>();
  readonly #middle = new Vector3();

  /** @param floorY How high the ground is on which they land. */
  constructor(floorY: number) {
    const speed = Math.sqrt(hopSpeed ** 2 - 2 * gravity * floorY);
    this.seconds = (hopSpeed + speed) / gravity;
  }

  /**
   * Call it when `seconds` of the exit is 0.
   * @param keepClear Moves the place on the ground out of whatever is there.
   */
  begin(
    position: number,
    pawn: Pawn,
    keepClear: (place: Place) => Place = (place) => place,
  ): void {
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const share = (speed > fastest ? fastest / speed : 1) * this.seconds;
    const to = keepClear({
      x: pawn.x + pawn.velocityX * share,
      z: pawn.z + pawn.velocityZ * share,
    });
    const ahead = pawn.velocityX * pawn.facingX + pawn.velocityZ * pawn.facingZ;
    const turns = Math.floor(this.seconds / secondsPerTurn);
    this.#falls.set(position, {
      from: { x: pawn.x, z: pawn.z },
      to,
      heading: Math.atan2(pawn.facingX, pawn.facingZ),
      // On the belly if they ran, on the back if somebody shoved them.
      angle: (ahead < 0 ? -1 : 1) * (turns * 2 + 0.5) * Math.PI,
      hasLanded: false,
    });
  }

  /** @returns where somebody has just hit the ground, if they have. */
  show({ figure, position, pawn, seconds }: Exit): Place | undefined {
    // Whoever opens the page now only sees them lying there.
    if (!this.#falls.has(position)) this.begin(position, pawn);
    const fall = this.#falls.get(position);
    if (!fall) return undefined;
    const { from, to, heading, angle } = fall;
    const time = Math.min(seconds, this.seconds);
    const share = time / this.seconds;
    const height = hopSpeed * time - (gravity / 2) * time ** 2;
    this.#middle.set(
      from.x + (to.x - from.x) * share,
      height + middleHeight + (lyingHeight - middleHeight) * share,
      from.z + (to.z - from.z) * share,
    );
    figure.object.visible = true;
    figure.speed = 0;
    figure.perform("FALL");
    tumble(figure, this.#middle, heading, angle * share);
    if (share < 1 || fall.hasLanded) return undefined;
    fall.hasLanded = true;
    return to;
  }

  /** They are back on their feet, wherever that is. */
  forget(position: number): void {
    this.#falls.delete(position);
  }
}
