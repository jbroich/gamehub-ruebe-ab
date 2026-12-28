import { type Bone, type Group, Quaternion, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCylinder,
} from "../shapes/geometries.ts";
import { Bursts } from "./particles.ts";

// What the gang breaks, burns and scatters: for the winners after a game, and
// on the board, where everybody is half as large again.

interface DebrisPlan {
  readonly count: number;
  readonly seed: number;
  /** Compared to the size on the stage of the winner. */
  readonly scale?: number;
}

/** What is left of a crate. */
export function createSplinters(
  pieces: Pieces,
  { count, seed, scale = 1 }: DebrisPlan,
): Bursts {
  return new Bursts(pieces, {
    count,
    shapes: [
      [0.42, 0.07, 0.03],
      [0.24, 0.09, 0.03],
      [0.32, 0.05, 0.04],
    ].map(([width = 0, height = 0, depth = 0], index) => (part) => {
      const color = index % 2 ? palette.palePlank : palette.plank;
      const board = createBlock(width * scale, height * scale, depth * scale);
      addPart(part, board, cel(color));
    }),
    gravity: 11,
    seconds: 1.5,
    seed,
  });
}

/** Dark puffs that rise. */
export function createSmoke(
  pieces: Pieces,
  { count, seed, scale = 1 }: DebrisPlan,
): Bursts {
  return new Bursts(pieces, {
    count,
    shapes: [0.11, 0.08, 0.14].map((radius) => (puff) => {
      addPart(puff, createBall(radius * scale, 10, 7), cel("#6a6470"));
    }),
    gravity: -1.6,
    seconds: 1.3,
    seed,
  });
}

export function createPopcorn(
  pieces: Pieces,
  { count, seed, scale = 1 }: DebrisPlan,
): Bursts {
  return new Bursts(pieces, {
    count,
    shapes: [0.05, 0.065, 0.045].map((size) => (part) => {
      const radius = size * scale;
      const paint = cel("#fff6dc");
      for (const [x, y, z] of [
        [0, 0, 0],
        [radius, radius * 0.5, 0],
        [-radius * 0.6, radius * 0.8, radius * 0.4],
        [0, radius * 0.3, -radius],
      ] as const) {
        addPart(part, createBall(radius, 7, 5), paint, [x, y, z]);
      }
    }),
    gravity: 8,
    seconds: 1.9,
    seed,
  });
}

export function buildCoin(parent: Group, radius: number): void {
  const gold = cel(palette.acid);
  const coin = addPart(parent, createCylinder(radius, radius, 0.03, 14), gold);
  coin.rotation.x = Math.PI / 2;
  const inner = createCylinder(radius * 0.62, radius * 0.62, 0.036, 10);
  addPart(parent, inner, cel("#d9a514")).rotation.x = Math.PI / 2;
}

const flameColors = [palette.neonOrange, palette.fire, palette.neonYellow];
const upwards = new Vector3(0, 1, 0);
const turn = new Quaternion();

/** Fire out of a mouth. Follows from the time alone. */
export class FlameJet {
  readonly #flames: readonly Bone[];
  readonly #seconds: number;
  readonly #reach: number;
  readonly #scale: number;

  /**
   * @param options.seconds How long a single flame is on its way.
   * @param options.reach How far it gets, in meters.
   */
  constructor(
    pieces: Pieces,
    options: {
      readonly count: number;
      readonly seconds: number;
      readonly reach: number;
      readonly scale?: number;
    },
  ) {
    const { count, seconds, reach, scale = 1 } = options;
    this.#seconds = seconds;
    this.#reach = reach;
    this.#scale = scale;
    this.#flames = pieces.addLinked(
      Array.from({ length: count }, (_, index) => (flame) => {
        const color = flameColors[index % 3] ?? palette.fire;
        const body = addPart(flame, createBall(0.16, 9, 6), flat(color));
        body.scale.set(1, 1.35, 1);
        body.castShadow = false;
      }),
    );
  }

  /**
   * @param spitting In seconds, just like the time.
   * @param direction Has to have a length of 1.
   */
  show(
    seconds: number,
    spitting: { readonly from: number; readonly until: number },
    mouth: Vector3,
    direction: Vector3,
  ): void {
    const { length } = this.#flames;
    turn.setFromUnitVectors(upwards, direction);
    this.#flames.forEach((flame, index) => {
      const cycle = seconds / this.#seconds + index / length;
      const share = cycle % 1;
      const leftMouthAt = seconds - share * this.#seconds;
      if (leftMouthAt < spitting.from || leftMouthAt > spitting.until) {
        hidePiece(flame);
        return;
      }
      const round = Math.floor(cycle) * 7 + index * 3;
      const reach = 0.12 + share * this.#reach;
      flame.position.copy(mouth).addScaledVector(direction, reach);
      const wobble = share * 0.34 * this.#scale;
      flame.position.x += wobble * Math.sin(round);
      flame.position.y += wobble * Math.cos(round * 1.7);
      flame.quaternion.copy(turn);
      const size = (0.35 + 2.1 * share) * Math.min(1, (1 - share) * 3.4);
      flame.scale.setScalar(size * this.#scale);
    });
  }

  hide(): void {
    this.#flames.forEach(hidePiece);
  }
}
