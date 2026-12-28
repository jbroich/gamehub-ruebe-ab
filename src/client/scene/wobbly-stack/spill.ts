import { type Bone, MathUtils } from "three";
import type { Seat } from "../../../shared/minigames/balance.ts";
import type { Fall } from "../../minigames/toppling.ts";
import { hidePiece } from "../minigame/pieces.ts";

/** Half of the size, and how it wants to lie. */
export interface Bulk {
  /** From its middle to the side, along the ground while it stands. */
  readonly halfWidth: number;
  readonly halfHeight: number;
  /** Barrels end up on their side, boards flat on the ground. */
  readonly restsOnSide: boolean;
}

interface Loose {
  readonly joint: Bone;
  readonly bulk: Bulk;
  readonly fall: Fall;
  /** Towards the camera, in meters per second. */
  readonly speedZ: number;
  readonly z: number;
  seconds: number;
  landing?: Landing;
}

interface Landing {
  readonly at: number;
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly speedX: number;
}

const quarter = Math.PI / 2;

/** How long something slides and rolls on after it has landed. */
const slideRate = 2.2;

/** Everything that lands on the floor, bounces, rolls and stays there. */
export class Spill {
  #things: Loose[] = [];
  readonly #onLanding: (x: number, z: number) => void;

  /** @param onLanding Is called for everything that hits the floor. */
  constructor(onLanding: (x: number, z: number) => void) {
    this.#onLanding = onLanding;
  }

  add(
    joint: Bone,
    bulk: Bulk,
    fall: Fall,
    options: { readonly z: number; readonly speedZ: number; seconds: number },
  ): void {
    this.#things.push({ joint, bulk, fall, ...options });
  }

  get isEmpty(): boolean {
    return this.#things.length === 0;
  }

  advance(seconds: number): void {
    for (const thing of this.#things) {
      thing.seconds += seconds;
      this.#place(thing);
    }
  }

  #place(thing: Loose): void {
    const { joint, bulk, fall, speedZ, z: startZ, seconds } = thing;
    joint.scale.setScalar(1);
    if (!thing.landing) {
      const seat = fall.placeAt(seconds);
      const middle = findMiddle(seat, bulk);
      const z = startZ + speedZ * Math.max(0, fall.flightAt(seconds));
      if (middle.y > reachBelow(seat.angle, bulk)) {
        joint.position.set(seat.x, seat.y, z);
        joint.rotation.set(0, 0, -seat.angle);
        return;
      }
      const before = fall.placeAt(Math.max(0, seconds - 0.02));
      thing.landing = {
        at: seconds,
        x: middle.x,
        z,
        angle: seat.angle,
        speedX: MathUtils.clamp((seat.x - before.x) / 0.02, -4, 4),
      };
      this.#onLanding(middle.x, z);
    }
    const { at, x, z, angle, speedX } = thing.landing;
    const age = seconds - at;
    const goal = findRestAngle(angle, bulk);
    const turned = MathUtils.lerp(
      angle,
      goal,
      MathUtils.smoothstep(age, 0, 0.34),
    );
    const slid = (1 - Math.exp(-slideRate * age)) / slideRate;
    const hop = 0.3 * Math.abs(Math.sin(age * 9)) * Math.exp(-5 * age);
    const y = reachBelow(turned, bulk) + hop;
    const rolled = speedZ * slid;
    // Only what is round and lies on its side rolls on.
    const roll = bulk.restsOnSide ? rolled / bulk.halfWidth : 0;
    joint.position.set(x + 0.7 * speedX * slid, y, z + rolled);
    joint.rotation.set(roll, 0, -turned);
    // The origin of every piece is in the middle of its bottom.
    joint.translateY(-bulk.halfHeight);
  }

  clear(): void {
    for (const { joint } of this.#things) hidePiece(joint);
    this.#things = [];
  }
}

function findMiddle({ x, y, angle }: Seat, { halfHeight }: Bulk) {
  return {
    x: x + halfHeight * Math.sin(angle),
    y: y + halfHeight * Math.cos(angle),
  };
}

/** From the middle to the lowest corner. */
function reachBelow(angle: number, { halfWidth, halfHeight }: Bulk): number {
  return (
    halfWidth * Math.abs(Math.sin(angle)) +
    halfHeight * Math.abs(Math.cos(angle))
  );
}

function findRestAngle(angle: number, { restsOnSide }: Bulk): number {
  if (!restsOnSide) return Math.PI * Math.round(angle / Math.PI);
  const turns = Math.round((angle - quarter) / Math.PI);
  return quarter + turns * Math.PI;
}
