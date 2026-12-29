import { findGround, type Obstacle, type Pawn } from "../movement.ts";
import type { Random } from "../random.ts";

/** Which way somebody walks, as with four keys: -1, 0 or 1 each. */
export interface Direction {
  readonly x: number;
  readonly z: number;
}

export const still: Direction = { x: 0, z: 0 };

/** Somebody looks out of the window, and everybody plays innocent. */
export interface Look {
  /** When the shutters begin to rattle. */
  readonly from: number;
  /** When they are closed again. */
  readonly until: number;
}

export interface Place {
  readonly x: number;
  readonly z: number;
}

/** What somebody can stroll around on. */
export interface Ground {
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly obstacles: readonly Obstacle[];
  /** Where there is something to look at, such as in front of a stall. */
  readonly spots: readonly Place[];
}

/** Closer than this in one direction, nobody presses that key any longer. */
const closeEnough = 0.28;
/** Slower than this, in meters per second, somebody is stuck. */
const stuckSpeed = 0.7;
const mostStuckSteps = 9;
/** Nobody keeps on going somewhere for longer. */
const longestWay = 150;
/** Next to whomever they want to talk to. */
const talkingDistance = 1.35;

/** All of them in steps. */
export const strollerTimes = {
  /** From the first rattling until somebody stands still, */
  startle: { least: 6, most: 22 },
  /** and from the last one until they dare to go on. */
  relief: { least: 2, most: 26 },
  rest: { least: 8, most: 74 },
  hesitation: { least: 5, most: 16 },
  /** They only stay on their way for so long before they hesitate. */
  stretch: { least: 18, most: 80 },
} as const;

/**
 * Walks around like somebody with a keyboard and nothing to do: from stall to
 * stall, to somebody else for a chat, or nowhere in particular. Only ever goes in
 * eight directions and at one speed, stops at odd moments, and changes its mind.
 * So whoever hides among them has everything it takes to look the same.
 */
export class Stroller {
  readonly #random: Random;
  readonly #ground: Ground;
  #goal: Place | undefined;
  #restsUntil: number;
  #hesitatesAt = Infinity;
  #givesUpAt = Infinity;
  #stuckSteps = 0;
  #look: Look | undefined;
  #stopsAt = Infinity;
  #goesAt = Infinity;

  constructor(random: Random, ground: Ground, step = 0) {
    this.#random = random;
    this.#ground = ground;
    this.#restsUntil = step + this.#draw({ least: 0, most: 40 });
  }

  /** What it does in this step. It sees everybody, but knows nothing of them. */
  steer(
    bodies: readonly Pawn[],
    own: number,
    step: number,
    look: Look | undefined,
  ): Direction {
    const body = bodies[own];
    if (!body) return still;
    if (look && look.from !== this.#look?.from) {
      const { startle, relief } = strollerTimes;
      this.#look = look;
      this.#stopsAt = look.from + this.#draw(startle);
      this.#goesAt = look.until + this.#draw(relief);
    }
    if (step >= this.#stopsAt && step < this.#goesAt) return still;
    if (step < this.#restsUntil) return still;
    if (step >= this.#hesitatesAt) {
      this.#rest(step, strollerTimes.hesitation);
      this.#hesitatesAt = step + this.#draw(strollerTimes.stretch);
      return still;
    }
    if (!this.#goal) {
      this.#goal = this.#chooseQuietGoal(bodies, own);
      this.#givesUpAt = step + longestWay;
      this.#hesitatesAt = step + this.#draw(strollerTimes.stretch);
      this.#stuckSteps = 0;
    }
    const way = findDirection(body, this.#goal);
    const speed = Math.abs(body.velocityX) + Math.abs(body.velocityZ);
    this.#stuckSteps = speed < stuckSpeed ? this.#stuckSteps + 1 : 0;
    const isStuck = this.#stuckSteps > mostStuckSteps;
    const isThere = way.x === 0 && way.z === 0;
    if (!isThere && !isStuck && step < this.#givesUpAt) return way;
    this.#goal = undefined;
    // Whoever ran into something turns around at once, most of the time.
    if (!isStuck || this.#random() < 0.4) this.#rest(step, strollerTimes.rest);
    return still;
  }

  #rest(step: number, length: { least: number; most: number }): void {
    this.#restsUntil = step + this.#draw(length);
  }

  /** Of a few ideas the one with the most room, or all of them end up in a heap. */
  #chooseQuietGoal(bodies: readonly Pawn[], own: number): Place {
    const ideas = [1, 2, 3].map(() => this.#chooseGoal(bodies, own));
    const crowds = ideas.map(({ x, z }) =>
      bodies.reduce((sum, body, index) => {
        const isClose =
          Math.abs(body.x - x) < 2.2 && Math.abs(body.z - z) < 1.8;
        return sum + (isClose && index !== own ? 1 : 0);
      }, 0),
    );
    const least = Math.min(...crowds);
    return ideas[crowds.indexOf(least)] as Place;
  }

  #chooseGoal(bodies: readonly Pawn[], own: number): Place {
    const { spots, halfWidth, halfDepth } = this.#ground;
    const random = this.#random;
    const wish = random();
    const other = bodies[Math.floor(random() * bodies.length)];
    if (wish < 0.35) {
      const spot = spots[Math.floor(random() * spots.length)];
      if (spot) {
        const [x, z] = [random() - 0.5, random() - 0.5];
        return { x: spot.x + 1.6 * x, z: spot.z + 0.6 * z };
      }
    }
    if (wish < 0.6 && other && other !== bodies[own]) {
      const side = random() < 0.5 ? -1 : 1;
      return {
        x: other.x + side * talkingDistance,
        z: other.z + 0.8 * (random() - 0.5),
      };
    }
    return {
      x: (2 * random() - 1) * (halfWidth - 0.7),
      z: (2 * random() - 1) * (halfDepth - 0.7),
    };
  }

  #draw({ least, most }: { least: number; most: number }): number {
    return Math.round(least + this.#random() * (most - least));
  }
}

/** The keys that lead there: diagonally first, and then straight ahead. */
export function findDirection(from: Place, to: Place): Direction {
  const x = to.x - from.x;
  const z = to.z - from.z;
  return {
    x: Math.abs(x) < closeEnough ? 0 : Math.sign(x),
    z: Math.abs(z) < closeEnough ? 0 : Math.sign(z),
  };
}

/** Whether nothing stands there. */
export function isFree({ x, z }: Place, { obstacles }: Ground): boolean {
  return findGround(x, z, Infinity, { obstacles }) === 0;
}
