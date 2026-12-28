import { type Bone, Vector3 } from "three";
import type { Thing } from "../ink/parts.ts";
import { createRandom } from "../shapes/random.ts";
import { hidePiece, type Pieces } from "./pieces.ts";

/** What flies around once something breaks, splashes or bursts. */
export interface ShowerPlan {
  /** Different shapes take turns. */
  readonly shapes: readonly ((piece: Thing) => void)[];
  /** So many of them can be in the air at once. */
  readonly count: number;
  /** In meters per second squared. */
  readonly gravity: number;
  /** After that, they are gone, or earlier if they get below `lowestY`. */
  readonly seconds: number;
  readonly lowestY: number;
}

interface Drop {
  readonly joint: Bone;
  readonly from: Vector3;
  readonly speed: Vector3;
  readonly spin: Vector3;
  age: number;
}

export interface Burst {
  readonly count: number;
  /** How fast they fly to the side and up, in meters per second. */
  readonly spread: number;
  readonly rise: number;
  /** Where all of them fly on top of that. */
  readonly drift?: { readonly x: number; readonly z: number };
}

/** Small things that fly, fall and disappear. The same game always looks alike. */
export class Shower {
  readonly #plan: ShowerPlan;
  readonly #drops: readonly Drop[];
  readonly #random = createRandom(815);
  #next = 0;

  constructor(pieces: Pieces, plan: ShowerPlan) {
    this.#plan = plan;
    this.#drops = Array.from({ length: plan.count }, (_, index) => {
      const build = plan.shapes[index % plan.shapes.length];
      if (!build) throw new Error("A shower needs at least one shape");
      const joint = pieces.add(build);
      hidePiece(joint);
      return {
        joint,
        from: new Vector3(),
        speed: new Vector3(),
        spin: new Vector3(),
        age: Infinity,
      };
    });
  }

  /** If there are not enough drops, the oldest ones fly again. */
  burst(
    { x, y, z }: { x: number; y: number; z: number },
    { count, spread, rise, drift = { x: 0, z: 0 } }: Burst,
  ): void {
    const { between } = this.#random;
    for (let thrown = 0; thrown < count; thrown++) {
      const drop = this.#drops[this.#next];
      this.#next = (this.#next + 1) % this.#drops.length;
      if (!drop) return;
      const angle = between(0, 2 * Math.PI);
      const speed = spread * between(0.3, 1);
      drop.age = 0;
      drop.from.set(x, y, z);
      drop.speed.set(
        Math.cos(angle) * speed + drift.x,
        rise * between(0.45, 1),
        Math.sin(angle) * speed + drift.z,
      );
      drop.spin.set(between(-9, 9), between(-9, 9), between(-9, 9));
    }
  }

  advance(seconds: number): void {
    const { gravity, seconds: longest, lowestY } = this.#plan;
    for (const drop of this.#drops) {
      if (drop.age === Infinity) continue;
      drop.age += seconds;
      const { joint, from, speed, spin, age } = drop;
      joint.position.copy(from).addScaledVector(speed, age);
      joint.position.y -= (gravity / 2) * age * age;
      if (age > longest || joint.position.y < lowestY) {
        drop.age = Infinity;
        hidePiece(joint);
        continue;
      }
      joint.rotation.set(spin.x * age, spin.y * age, spin.z * age);
      // They get smaller instead of vanishing from one frame to the next.
      joint.scale.setScalar(Math.min(1, (3 * (longest - age)) / longest));
    }
  }
}
