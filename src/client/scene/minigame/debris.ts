import { type Bone, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { addPart, type Position, type Thing } from "../ink/parts.ts";
import { createBall, createBlock } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { hidePiece, type Pieces } from "./pieces.ts";

export type BuildPiece = (piece: Thing) => void;

interface Flight {
  readonly joint: Bone;
  readonly from: Vector3;
  readonly speed: Vector3;
  readonly spin: Vector3;
  age: number;
}

export interface DebrisPlan {
  /** What it consists of, one after the other. */
  readonly shapes: readonly BuildPiece[];
  readonly count: number;
  /** In seconds. In the end, everything shrinks. */
  readonly life: number;
  /** In meters per second squared. Below 0, it rises like smoke. */
  readonly gravity: number;
  /** How large it is at the beginning and at the end. */
  readonly size?: readonly [from: number, to: number];
  /** Height at which it disappears. */
  readonly lowest?: number;
  /** Compared to how much everything turns that flies. */
  readonly spin?: number;
}

/** Things that fly around for a moment: rubbish, splinters, dust or drops. */
export class Debris {
  readonly #flights: readonly Flight[];
  readonly #plan: DebrisPlan;
  /** The same game always throws the same pieces. */
  readonly #random = createRandom(4711);
  #next = 0;

  constructor(pieces: Pieces, plan: DebrisPlan) {
    this.#plan = plan;
    this.#flights = Array.from({ length: plan.count }, (_, index) => {
      const build = plan.shapes[index % plan.shapes.length];
      if (!build) throw new Error("Debris needs at least one shape");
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

  /**
   * Throws some pieces. If there are not enough, the oldest fly again.
   * @param speed On average, in meters per second.
   * @param spread How far the direction and the place of each may differ.
   */
  burst(place: Position, count: number, speed: Position, spread: number): void {
    const { between } = this.#random;
    const { spin = 1 } = this.#plan;
    const turn = () => between(-9, 9) * spin;
    for (; count > 0; count--) {
      const flight = this.#flights[this.#next];
      this.#next = (this.#next + 1) % this.#flights.length;
      if (!flight) return;
      flight.age = 0;
      const vary = (value: number, share: number) =>
        value + between(-spread, spread) * share;
      flight.from.set(
        vary(place[0], 0.15),
        vary(place[1], 0.08),
        vary(place[2], 0.15),
      );
      flight.speed.set(
        vary(speed[0], 1),
        vary(speed[1], 0.6),
        vary(speed[2], 1),
      );
      flight.spin.set(turn(), turn(), turn());
    }
  }

  advance(seconds: number): void {
    const { life, gravity, size = [1, 1], lowest = 0 } = this.#plan;
    for (const flight of this.#flights) {
      if (flight.age === Infinity) continue;
      flight.age += seconds;
      const { joint, from, speed, spin, age } = flight;
      joint.position.copy(from).addScaledVector(speed, age);
      joint.position.y -= (gravity / 2) * age * age;
      if (age > life || joint.position.y < lowest) {
        flight.age = Infinity;
        hidePiece(joint);
        continue;
      }
      joint.rotation.set(spin.x * age, spin.y * age, spin.z * age);
      const share = age / life;
      const fading = Math.min(1, (1 - share) * 4);
      joint.scale.setScalar((size[0] + (size[1] - size[0]) * share) * fading);
    }
  }
}

/** A small board, a scrap of paper or whatever has corners. */
export function chip(
  width: number,
  height: number,
  color: string,
  depth = 0.05,
): BuildPiece {
  return (piece) => {
    addPart(piece, createBlock(width, height, depth), cel(color));
  };
}

/** Dust, as it is drawn in every comic: round, and several at once. */
export function cloud(radius: number, color: string): BuildPiece {
  return (piece) => {
    for (const [x, y, z, size] of [
      [0, 0, 0, 1],
      [0.85, -0.15, 0.1, 0.72],
      [-0.8, -0.2, 0, 0.66],
      [0.1, 0.55, -0.1, 0.62],
    ] as const) {
      const ball = createBall(radius * size, 10, 7);
      const place = [x * radius, y * radius, z * radius] as const;
      // Without light and shadow, or it would look like stones.
      addPart(piece, ball, flat(color), place).castShadow = false;
    }
  };
}

/** A single ball, such as a drop. */
export function puff(radius: number, color: string): BuildPiece {
  return (piece) => {
    addPart(piece, createBall(radius, 9, 6), cel(color));
  };
}
