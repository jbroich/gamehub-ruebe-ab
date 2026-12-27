import { type Bone, Vector3 } from "three";
import type { FigureName } from "../figures/cast.ts";
import { cel, type Paint } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createRing,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** What can fly out of the machine. */
export type Filling = "CRATE" | "BARREL" | FigureName;

type BuildPiece = (piece: Thing) => void;

interface Splinter {
  readonly joint: Bone;
  readonly from: Vector3;
  readonly speed: Vector3;
  readonly spin: Vector3;
  age: number;
}

/** A bit slower than in reality, so that everybody can enjoy the view. */
const gravity = 13;
/** Larger than what they were a part of, or nobody would recognize them. */
const size = 1.4;
const longestFlight = 2.2;
/** Below the belt, nobody sees them anymore. */
const lowestY = -0.4;
const poolSizes = { CRATE: 34, BARREL: 12, figure: 26 };

/** Everything the machine spits out. */
export class Splinters {
  readonly #pools = new Map<Filling, { splinters: Splinter[]; next: number }>();
  /** The same game always throws the same splinters. */
  readonly #random = createRandom(4711);

  /** @param cast Only what can be shredded gets splinters. */
  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    const fill = (filling: Filling, size: number) => {
      const shapes = shapesOf[filling];
      const splinters = Array.from({ length: size }, (_, index) => {
        const build = shapes[index % shapes.length];
        if (!build) throw new Error(`${filling} leaves nothing behind`);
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
      this.#pools.set(filling, { splinters, next: 0 });
    };
    fill("CRATE", poolSizes.CRATE);
    fill("BARREL", poolSizes.BARREL);
    for (const name of cast) fill(name, poolSizes.figure);
  }

  /** Throws some splinters. If there are not enough, the oldest fly again. */
  burst(
    filling: Filling,
    { x, y, z }: { x: number; y: number; z: number },
    count: number,
    strength: number,
  ): void {
    const pool = this.#pools.get(filling);
    if (!pool) return;
    const { between } = this.#random;
    for (let thrown = 0; thrown < count; thrown++) {
      const splinter = pool.splinters[pool.next];
      pool.next = (pool.next + 1) % pool.splinters.length;
      if (!splinter) return;
      splinter.age = 0;
      splinter.from.set(
        x + between(-0.4, 0.4),
        y + between(-0.2, 0.5),
        z + between(0, 0.3),
      );
      splinter.speed.set(
        between(-3.4, 3.4) * strength,
        between(3.6, 8.2) * strength,
        // Out of the shadow of the machine, towards the camera.
        between(2, 7) * strength,
      );
      splinter.spin.set(between(-9, 9), between(-9, 9), between(-9, 9));
    }
  }

  /** Throws everything a figure consisted of. */
  burstAll(name: FigureName, place: { x: number; y: number; z: number }): void {
    this.burst(name, place, poolSizes.figure, 1);
  }

  advance(seconds: number): void {
    for (const { splinters } of this.#pools.values()) {
      for (const splinter of splinters) {
        if (splinter.age === Infinity) continue;
        splinter.age += seconds;
        fly(splinter);
      }
    }
  }
}

function fly(splinter: Splinter): void {
  const { joint, from, speed, spin, age } = splinter;
  joint.position.copy(from).addScaledVector(speed, age);
  joint.position.y -= (gravity / 2) * age * age;
  if (age > longestFlight || joint.position.y < lowestY) {
    splinter.age = Infinity;
    return hidePiece(joint);
  }
  joint.rotation.set(spin.x * age, spin.y * age, spin.z * age);
  joint.scale.setScalar(size);
}

function chip(
  width: number,
  height: number,
  color: string,
  depth = 0.05,
): BuildPiece {
  return (piece) => {
    addPart(piece, createBlock(width, height, depth), cel(color));
  };
}

/** A slice of a vegetable: its skin, and what is inside. */
function slice(
  radius: number,
  skin: string,
  flesh: string,
  core?: string,
): BuildPiece {
  return (piece) => {
    const layers: [radius: number, height: number, color: string][] = [
      [radius, 0.07, skin],
      [radius * 0.82, 0.09, flesh],
    ];
    if (core) layers.push([radius * 0.34, 0.11, core]);
    for (const [size, height, color] of layers) {
      addPart(piece, createCylinder(size, size, height, 14), cel(color));
    }
  };
}

function ring(radius: number, thickness: number, color: string): BuildPiece {
  return (piece) => {
    const part = addPart(piece, createRing(radius, thickness, 6), cel(color));
    part.scale.z = 1.6;
  };
}

function scrap(corners: readonly FlatPoint[], paint: Paint): BuildPiece {
  return (piece) => {
    addPart(piece, createCutout(corners), paint);
  };
}

const peel: FlatPoint[] = [
  [-0.24, -0.1],
  [0.02, -0.2],
  [0.26, -0.04],
  [0.14, 0.16],
  [-0.12, 0.2],
];
const longLeaf: FlatPoint[] = [
  [-0.08, -0.5],
  [0.08, -0.5],
  [0.1, 0.1],
  [0, 0.55],
  [-0.1, 0.1],
];

/** Nobody gets out of there without losing a boot. */
function boot(color: string): BuildPiece {
  return (piece) => {
    addPart(piece, createBlock(0.2, 0.3, 0.22), cel(color), [0, 0.12, -0.06]);
    addPart(piece, createBlock(0.21, 0.16, 0.42), cel(color), [0, -0.06, 0.04]);
    const sole = createBlock(0.23, 0.05, 0.45);
    addPart(piece, sole, cel("#15111b"), [0, -0.16, 0.04]);
  };
}

/** Bent like the one on top of a chili or an aubergine. */
function stalk(color: string): BuildPiece {
  return (piece) => {
    const points = [
      new Vector3(-0.05, -0.22, 0),
      new Vector3(-0.02, 0.02, 0),
      new Vector3(0.16, 0.18, 0),
    ];
    const tube = createTube(points, { radius: 0.05, segments: 8, sides: 6 });
    addPart(piece, tube, cel(color));
    const cap = createCylinder(0.2, 0.14, 0.07, 9);
    addPart(piece, cap, cel(color), [-0.05, -0.22, 0]);
  };
}

/** Small balls that grew together: a floret of cauliflower or popped corn. */
function clump(radius: number, colors: readonly string[]): BuildPiece {
  return (piece) => {
    colors.forEach((color, index) => {
      const angle = (index / colors.length) * 2 * Math.PI;
      const ball = createBall(radius, 9, 6);
      addPart(piece, ball, cel(color), [
        Math.cos(angle) * radius * 0.85,
        Math.sin(angle) * radius * 0.85,
        (index % 2) * radius * 0.6,
      ]);
    });
  };
}

/** A piece of her Sunday dress. */
function floweredScrap(piece: Thing): void {
  addPart(piece, createCutout(peel), cel("#1f6b6e"));
  for (const [x, y, color] of [
    [-0.08, -0.02, "#e07a3a"],
    [0.1, 0.02, palette.bone],
    [0, 0.12, palette.rust],
  ] as const) {
    const petals = createCylinder(0.045, 0.045, 0.03, 5);
    addPart(piece, petals, cel(color), [x, y, 0]).rotation.x = Math.PI / 2;
  }
}

/** Whatever is in there, it survives everything. */
function handbag(piece: Thing): void {
  const gold = cel(palette.acid);
  addPart(piece, createBlock(0.36, 0.25, 0.14), cel("#a3271f"));
  addPart(piece, createBlock(0.38, 0.05, 0.16), gold, [0, 0.12, 0]);
  addPart(piece, createRing(0.1, 0.02, 6), cel("#5a1410"), [0, 0.17, 0]);
}

/** Salad, sorted by its ingredients. */
const shapesOf: Record<Filling, readonly BuildPiece[]> = {
  CRATE: [
    chip(0.1, 0.42, palette.plank),
    chip(0.14, 0.3, palette.palePlank),
    chip(0.08, 0.5, palette.darkPlank),
    chip(0.16, 0.24, palette.plank),
  ],
  BARREL: [
    chip(0.24, 0.3, "#2c93b8", 0.03),
    chip(0.08, 0.5, "#1f5a6c", 0.03),
    chip(0.18, 0.2, "#2c93b8", 0.03),
  ],
  KNARZ: [
    ring(0.26, 0.035, "#f0dfae"),
    scrap(peel, cel("#cf8a2e")),
    ring(0.19, 0.03, "#e6d9b0"),
    scrap(peel, cel("#a4611c")),
    ring(0.12, 0.03, "#f0dfae"),
    boot("#3a2a22"),
    chip(0.05, 0.42, "#8a5a20"),
    slice(0.24, "#cf8a2e", "#f0dfae", "#e0cf98"),
    scrap(peel, cel("#e0a24a")),
  ],
  ZUNDER: [
    ring(0.14, 0.045, "#d92a1a"),
    chip(0.12, 0.26, "#c02015"),
    slice(0.15, "#d92a1a", "#ffb18a", palette.bone),
    chip(0.09, 0.32, "#d92a1a"),
    stalk("#4f7f2a"),
    ring(0.11, 0.04, "#ef4a2a"),
    boot("#2a2530"),
    chip(0.07, 0.4, palette.bone, 0.02),
    scrap(peel, cel(palette.acid)),
  ],
  BARON: [
    slice(0.27, "#74408f", "#e9e0b8", "#cbbf8c"),
    scrap(peel, cel("#4a3f5e")),
    slice(0.2, "#74408f", "#e9e0b8"),
    chip(0.14, 0.26, "#74408f"),
    stalk("#5d7a45"),
    boot("#e8dcc0"),
    scrap(peel, cel("#8d5ab5")),
    chip(0.2, 0.2, "#d8b27a", 0.08),
    chip(0.03, 0.4, "#f0d79a", 0.03),
  ],
  SPLITTER: [
    slice(0.17, "#dfe0ac", "#f3ecd0", "#9fbf52"),
    scrap(longLeaf, cel(palette.leaf)),
    ring(0.15, 0.03, "#cfdc8c"),
    scrap(longLeaf, cel(palette.darkLeaf)),
    ring(0.1, 0.03, "#f3ecd0"),
    boot("#7a1f1c"),
    chip(0.12, 0.24, "#9fbf52"),
    slice(0.13, "#cfdc8c", "#f3ecd0"),
  ],
  LOCKE: [
    clump(0.12, ["#fbf6e4", "#f3ecd2", "#fffaf0", "#f3ecd2"]),
    floweredScrap,
    clump(0.09, ["#fffaf0", "#f3ecd2", "#fbf6e4"]),
    scrap(longLeaf, cel("#5d8f30")),
    clump(0.14, ["#f3ecd2", "#fffaf0", "#fbf6e4", "#f3ecd2", "#fffaf0"]),
    boot("#5a3a26"),
    clump(0.07, ["#fbf6e4", "#fffaf0"]),
    handbag,
    scrap(peel, cel(palette.darkLeaf)),
  ],
  KOLBEN: [
    clump(0.1, ["#fff6dc", "#ffffff", "#fff6dc", "#f3e4b8"]),
    chip(0.11, 0.13, "#f0bd17", 0.09),
    chip(0.1, 0.12, "#ffd34a", 0.09),
    clump(0.08, ["#ffffff", "#fff6dc", "#f3e4b8"]),
    scrap(longLeaf, cel("#8c9c3e")),
    chip(0.12, 0.14, "#f0bd17", 0.1),
    boot(palette.bone),
    scrap(longLeaf, cel("#74842c")),
    slice(0.2, "#f0bd17", "#fff6dc", "#e8d59a"),
    ring(0.09, 0.03, palette.acid),
  ],
};
