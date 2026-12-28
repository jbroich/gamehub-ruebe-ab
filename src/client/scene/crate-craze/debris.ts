import { type Bone, Vector3 } from "three";
import type { CrateKind } from "../../../shared/minigames/crate-tower.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCylinder,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { groundY } from "./measures.ts";

type Material = CrateKind | "GOODS" | "DUST";

interface Scrap {
  readonly joint: Bone;
  readonly from: Vector3;
  readonly speed: Vector3;
  readonly spin: Vector3;
  size: number;
  age: number;
  lifetime: number;
}

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const gravity = 15;
/** What is left of the speed after a bounce. */
const bounce = 0.38;
const poolSizes: Readonly<Record<Material, number>> = {
  FLAT: 40,
  USUAL: 40,
  TALL: 34,
  GOODS: 78,
  DUST: 50,
};

/** Planks, dust, and the vegetables that did not make it to the market. */
export class Debris {
  readonly #pools: Readonly<
    Record<Material, { readonly scraps: readonly Scrap[]; next: number }>
  >;
  /** The same round always leaves the same mess. */
  readonly #random = createRandom(2311);

  constructor(pieces: Pieces) {
    const createPool = (material: Material) => {
      const shapes = shapesOf[material];
      const scraps = Array.from(
        { length: poolSizes[material] },
        (_, index): Scrap => {
          const build = shapes[index % shapes.length];
          if (!build) throw new Error(`${material} leaves nothing behind`);
          const joint = pieces.add(build);
          hidePiece(joint);
          return {
            joint,
            from: new Vector3(),
            speed: new Vector3(),
            spin: new Vector3(),
            size: 1,
            age: Infinity,
            lifetime: 0,
          };
        },
      );
      return { scraps, next: 0 };
    };
    this.#pools = {
      FLAT: createPool("FLAT"),
      USUAL: createPool("USUAL"),
      TALL: createPool("TALL"),
      GOODS: createPool("GOODS"),
      DUST: createPool("DUST"),
    };
  }

  /** A crate hits the ground. */
  burst(kind: CrateKind, spot: Spot): void {
    const { between } = this.#random;
    for (let plank = 0; plank < 7; plank++) {
      this.#throw(kind, spot, {
        speed: [between(-3.4, 3.4), between(2, 6), between(-0.5, 3)],
        spin: 11,
        lifetime: between(1.1, 1.9),
      });
    }
    for (let good = 0; good < 5; good++) {
      this.#throw("GOODS", spot, {
        speed: [between(-2.8, 2.8), between(2.5, 6.5), between(0.2, 3)],
        spin: 7,
        lifetime: between(1.6, 2.4),
      });
    }
    for (const side of [-1, 1]) {
      this.#puff(spot, side * between(0.8, 1.7), between(0.8, 1.3));
    }
  }

  /** A crate lands on a tower and blows the dust out of the one below. */
  thud({ x, y, z }: Spot, halfWidth: number): void {
    const { between } = this.#random;
    for (const side of [-1, 1]) {
      const spot = { x: x + side * halfWidth, y, z: z + 0.45 };
      this.#puff(spot, side * between(0.9, 1.5), between(0.4, 0.6));
    }
  }

  #puff(spot: Spot, speedX: number, size: number): void {
    const scrap = this.#take("DUST");
    if (!scrap) return;
    const { between } = this.#random;
    scrap.from.set(spot.x, spot.y, spot.z);
    scrap.speed.set(speedX, between(0.3, 0.8), between(0.2, 0.6));
    scrap.spin.set(0, 0, between(-1.5, 1.5));
    scrap.size = size;
    scrap.lifetime = between(0.4, 0.6);
  }

  #throw(
    material: Material,
    spot: Spot,
    options: {
      speed: readonly [number, number, number];
      spin: number;
      lifetime: number;
    },
  ): void {
    const scrap = this.#take(material);
    if (!scrap) return;
    const { between } = this.#random;
    const { speed, spin, lifetime } = options;
    scrap.from.set(
      spot.x + between(-0.45, 0.45),
      spot.y + between(0, 0.35),
      spot.z + between(-0.2, 0.4),
    );
    scrap.speed.set(...speed);
    scrap.spin.set(
      between(-spin, spin),
      between(-spin, spin),
      between(-spin, spin),
    );
    scrap.size = 1;
    scrap.lifetime = lifetime;
  }

  /** If there are not enough, the oldest one flies again. */
  #take(material: Material): Scrap | undefined {
    const pool = this.#pools[material];
    const scrap = pool.scraps[pool.next];
    pool.next = (pool.next + 1) % pool.scraps.length;
    if (scrap) scrap.age = 0;
    return scrap;
  }

  /** @param wind Blows everything to the right that is light enough. */
  advance(seconds: number, wind: number): void {
    for (const [material, { scraps }] of Object.entries(this.#pools)) {
      for (const scrap of scraps) {
        if (scrap.age === Infinity) continue;
        scrap.age += seconds;
        if (scrap.age > scrap.lifetime) {
          scrap.age = Infinity;
          hidePiece(scrap.joint);
        } else if (material === "DUST") float(scrap, wind);
        else fly(scrap);
      }
    }
  }
}

/** Grows at first and dissolves in the end. */
function float(
  { joint, from, speed, spin, size, age, lifetime }: Scrap,
  wind: number,
) {
  const share = age / lifetime;
  const slowed = age * (1 - 0.4 * share);
  joint.position.copy(from).addScaledVector(speed, slowed);
  joint.position.x += wind * 2 * age * age;
  joint.rotation.set(0, 0, spin.z * age);
  joint.scale.setScalar(size * Math.sqrt(share) * Math.min(1, 3 * (1 - share)));
}

/** Falls, bounces, comes to rest and shrinks away. */
function fly({ joint, from, speed, spin, size, age, lifetime }: Scrap): void {
  let [height, rise, left] = [from.y, speed.y, age];
  let roll = 1;
  const floor = groundY + 0.07;
  for (let landing = 0; landing < 3; landing++) {
    const fall =
      (rise + Math.sqrt(rise * rise + 2 * gravity * (height - floor))) /
      gravity;
    if (left <= fall) break;
    left -= fall;
    height = floor;
    rise = (gravity * fall - rise) * bounce;
    roll *= 0.55;
    if (landing === 2) [rise, left] = [0, 0];
  }
  const moved = age * (0.55 + 0.45 * roll);
  joint.position.set(
    from.x + speed.x * moved,
    height + rise * left - (gravity / 2) * left * left,
    from.z + speed.z * moved,
  );
  joint.rotation.set(spin.x * moved, spin.y * moved, spin.z * moved);
  const vanishing = Math.min(1, (lifetime - age) / 0.25);
  joint.scale.setScalar(size * vanishing);
}

type BuildScrap = (scrap: Thing) => void;

function plank(width: number, length: number, color: string): BuildScrap {
  return (scrap) => {
    addPart(scrap, createBlock(width, length, 0.05), cel(color));
  };
}

function ball(radius: number, color: string, stalk?: string): BuildScrap {
  return (scrap) => {
    addPart(scrap, createBall(radius, 10, 6), cel(color));
    if (!stalk) return;
    const top = createCylinder(0.02, radius * 0.6, 0.05, 6);
    addPart(scrap, top, cel(stalk), [0, radius * 0.95, 0]);
  };
}

function carrot(scrap: Thing): void {
  const root = addPart(scrap, createCone(0.085, 0.42, 9), cel(palette.orange));
  root.rotation.z = Math.PI;
  const green = createCone(0.06, 0.16, 5);
  addPart(scrap, green, cel(palette.leaf), [0, 0.27, 0]);
}

/** Three lumps are enough for a cloud, and it casts no shadow. */
function cloud(scrap: Thing): void {
  for (const [x, y, radius] of [
    [0, 0, 0.26],
    [0.24, -0.06, 0.18],
    [-0.22, -0.07, 0.19],
  ] as const) {
    const lump = createBall(radius, 9, 6);
    addPart(scrap, lump, cel(palette.bone), [x, y, 0]).castShadow = false;
  }
}

const shapesOf: Readonly<Record<Material, readonly BuildScrap[]>> = {
  FLAT: [
    plank(0.13, 0.62, palette.palePlank),
    plank(0.1, 0.44, palette.darkPlank),
  ],
  USUAL: [
    plank(0.13, 0.55, palette.plank),
    plank(0.16, 0.36, palette.palePlank),
  ],
  TALL: [plank(0.15, 0.46, palette.rust), plank(0.12, 0.6, palette.darkRust)],
  GOODS: [
    ball(0.13, palette.red, palette.darkLeaf),
    ball(0.15, "#b98a4e"),
    carrot,
    ball(0.17, "#86b545"),
    ball(0.12, palette.acid),
  ],
  DUST: [cloud],
};
