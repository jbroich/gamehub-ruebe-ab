import type { Pawn } from "../shared/movement.ts";

/**
 * How quickly a correction disappears, as a rate per second. Slow enough that a
 * vehicle never moves like nothing on wheels could.
 */
const stiffness = 6;
/** Nothing gets this far by accident, so it was put somewhere else. */
const largestCorrection = 6;
/** What is left after that is less than a pixel. */
const smallest = 0.0005;
/** Pawns are solved in slices, so that the number of frames does not matter. */
const longestSlice = 1 / 60;

const fullTurn = 2 * Math.PI;

/**
 * Everything that a page shows of a pawn on a vehicle, as numbers that can be
 * added: its place, its heading and its gauges.
 */
export type Motion = readonly number[];

export function motionOf(pawn: Pawn): Motion {
  const { x, y, z, facingX, facingZ, ride } = pawn;
  return [x, y, z, Math.atan2(facingX, facingZ), ...(ride?.gauges ?? [])];
}

/** The same pawn, moved a bit. */
export function moveBy(pawn: Pawn, offset: Motion): Pawn {
  if (offset.every((number) => number === 0)) return pawn;
  const [x = 0, y = 0, z = 0, angle = 0, ...gauges] = offset;
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
  const { facingX, facingZ, ride } = pawn;
  return {
    ...pawn,
    x: pawn.x + x,
    // A correction must not look as if something sank into the ground.
    y: pawn.y < 0 ? pawn.y + y : Math.max(0, pawn.y + y),
    z: pawn.z + z,
    facingX: facingX * cosine + facingZ * sine,
    facingZ: facingZ * cosine - facingX * sine,
    ...(ride && {
      ride: {
        ...ride,
        gauges: ride.gauges.map((gauge, index) => gauge + (gauges[index] ?? 0)),
      },
    }),
  };
}

/** From one motion to another, the shorter way around. */
export function differenceOf(to: Motion, from: Motion): number[] {
  return to.map((value, index) => {
    const difference = value - (from[index] ?? 0);
    return index === 3
      ? difference - fullTurn * Math.round(difference / fullTurn)
      : difference;
  });
}

/**
 * Hides that a guess was wrong. A pawn that turns out to be somewhere else goes
 * there like something heavy: at the moment of the correction, neither its place
 * nor its speed changes. So whoever sits next to the driver does not notice that
 * the page only learns afterwards what the driver does.
 */
export class Glide {
  #offset: number[] = [];
  #speed: number[] = [];

  get offset(): Motion {
    return this.#offset;
  }

  get speed(): Motion {
    return this.#speed;
  }

  /**
   * @param offset From where the pawn is to where it is still shown.
   * @param speed The same for how fast it moves, per second.
   */
  start(offset: number[], speed: number[]): void {
    const [x = 0, y = 0, z = 0] = offset;
    const isElsewhere = Math.hypot(x, y, z) > largestCorrection;
    this.#offset = isElsewhere ? [] : offset;
    this.#speed = isElsewhere ? [] : speed;
  }

  settle(seconds: number): void {
    if (this.#offset.length === 0) return;
    for (let left = seconds; left > 0; left -= longestSlice) {
      this.#pass(Math.min(left, longestSlice));
    }
    const isDone = [...this.#offset, ...this.#speed].every(
      (number) => Math.abs(number) < smallest,
    );
    if (isDone) this.#offset = this.#speed = [];
  }

  /** A spring that is damped just enough not to swing back. */
  #pass(seconds: number): void {
    const left = Math.exp(-stiffness * seconds);
    this.#offset = this.#offset.map((offset, index) => {
      const speed = this.#speed[index] ?? 0;
      const pull = speed + stiffness * offset;
      this.#speed[index] = (speed - stiffness * pull * seconds) * left;
      return (offset + pull * seconds) * left;
    });
  }
}
