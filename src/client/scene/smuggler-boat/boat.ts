import { type Bone, type Group, MathUtils, Vector3 } from "three";
import { benchPlaces } from "../../../shared/minigames/smuggler-boat.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, layDown } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** One boat is light and the other one is dark, not only in color. */
export interface BoatPaint {
  readonly hull: string;
  readonly rim: string;
  readonly stripe: string;
}
export const boatPaints: readonly [BoatPaint, BoatPaint] = [
  { hull: "#d8b25a", rim: palette.bone, stripe: palette.rust },
  { hull: "#3a3350", rim: "#5d5478", stripe: palette.teal },
];

/** Above the water. */
export const boatHeights = { bench: 0.5, floor: 0.16 } as const;

/** Between the oar in front and behind. */
const swing = 0.92;

export interface BoatMood {
  /** From the bow to the stern, each from -1, far in front, to 1. */
  readonly oars: readonly number[];
  /** How deep they are in the water, from 0 to 1. */
  readonly depths: readonly number[];
  readonly speed: number;
  /** From 0 to 1, for a moment after the whole crew pulled together. */
  readonly leap: number;
  readonly beat: number;
}

/** On which side the oar of each bench is. Left is towards the camera. */
const sides = [1, -1, 1] as const;

/** A rowing boat that was never meant to be seen. It looks to the south. */
export class Boat {
  readonly body: Bone;
  readonly #oars: readonly Bone[];
  readonly #wake: Bone;

  constructor(pieces: Pieces, paint: BoatPaint, crewSize: number) {
    const crewSides = sides.slice(0, crewSize);
    const [body, ...oars] = pieces.addLinked([
      (part) => buildHull(part, paint, crewSize),
      ...crewSides.map((side) => (part: Group) => buildOar(part, side, paint)),
    ]) as [Bone, ...Bone[]];
    this.#wake = pieces.add(buildWake);
    this.body = body;
    this.#oars = oars;
    body.add(...oars);
    oars.forEach((oar, bench) => {
      const side = sides[bench] ?? 1;
      oar.position.set(side * 0.62, 0.58, oarOffset(bench));
      oar.rotation.order = "YZX";
    });
  }

  show({ oars, depths, speed, leap, beat }: BoatMood): void {
    this.body.position.y = 0.035 * Math.sin(beat * 2.1) + 0.1 * leap;
    this.body.rotation.z = 0.03 * Math.sin(beat * 1.6);
    this.body.rotation.x =
      -0.02 - 0.012 * speed - 0.1 * leap + 0.02 * Math.sin(beat * 1.9);
    this.#oars.forEach((oar, bench) => {
      const side = sides[bench] ?? 1;
      oar.rotation.y = side * (oars[bench] ?? -1) * swing;
      oar.rotation.z = side * MathUtils.lerp(0.17, -0.3, depths[bench] ?? 0);
    });
    const strength = MathUtils.clamp(speed / 5, 0, 1.25);
    this.#wake.position.copy(this.body.position).setY(0.02);
    this.#wake.rotation.y = this.body.rotation.y;
    const flicker = 1 + 0.06 * Math.sin(beat * 12);
    this.#wake.scale.set(0.5 + 0.55 * strength, 1, strength * flicker);
  }

  /** Where the blade of an oar is, for drops and foam. */
  findBlade(bench: number, target: Vector3): Vector3 {
    target.set((sides[bench] ?? 1) * 1.45, 0, 0);
    return this.#oars[bench]?.localToWorld(target) ?? target;
  }
}

/** The rowlocks are a bit behind the benches. */
function oarOffset(bench: number): number {
  return (benchPlaces[bench] ?? 0) - 0.13;
}

/** Seen from above, with the bow at the top. */
function outlineOf(width: number, length: number): FlatPoint[] {
  const side: FlatPoint[] = [
    [0.42, -1],
    [0.86, -0.72],
    [1, -0.2],
    [0.98, 0.28],
    [0.72, 0.66],
    [0.28, 0.92],
    [0, 1],
  ];
  const scale = ([x, y]: FlatPoint, sign: number): FlatPoint => [
    x * width * sign,
    y * length,
  ];
  return [
    ...side.map((point) => scale(point, 1)),
    ...side
      .slice(0, -1)
      .toReversed()
      .map((point) => scale(point, -1)),
  ];
}

function buildHull(
  part: Group,
  { hull, rim, stripe }: BoatPaint,
  crewSize: number,
): void {
  const lay = (
    width: number,
    length: number,
    height: number,
    y: number,
    color: string,
  ) => {
    const slab = createSlab(outlineOf(width, length), height);
    const piece = addPart(part, slab, cel(color), [0, y, 0]);
    // The outline is drawn upright, its top is the bow in the south.
    piece.rotation.x = Math.PI / 2;
    piece.position.y = y + height;
    return piece;
  };
  lay(0.6, 1.62, 0.34, -0.14, hull);
  lay(0.66, 1.72, 0.12, 0.2, stripe);
  lay(0.72, 1.82, 0.24, 0.32, hull);
  lay(0.77, 1.88, 0.07, 0.54, rim);
  const inside = createCutout(outlineOf(0.62, 1.68));
  const floor = addDecal(part, inside, flat("#4a3420"), [0, 0.616, 0]);
  floor.rotation.x = -Math.PI / 2;
  floor.rotation.z = Math.PI;
  const benches = benchPlaces.slice(0, crewSize);
  for (const z of benches) {
    const bench = createBox(1.24, 0.08, 0.34, 0.02);
    addPart(part, bench, cel(palette.palePlank), [0, 0.63, z]);
  }
  benches.forEach((_, bench) => {
    const lock = createRing(0.07, 0.022, 6, 12);
    const x = (sides[bench] ?? 1) * 0.72;
    addPart(part, lock, cel(palette.iron), [x, 0.68, oarOffset(bench)]);
  });
  addCargo(part);
  // Hangs in front, but only so that they do not lose each other.
  addRod(
    part,
    new Vector3(0, 0.5, 1.62),
    new Vector3(0, 1.32, 1.95),
    0.035,
    cel(palette.darkPlank),
  );
  addPart(
    part,
    createCylinder(0.1, 0.1, 0.05, 10),
    cel(palette.iron),
    [0, 1.26, 1.95],
  );
  addPart(
    part,
    createCylinder(0.075, 0.075, 0.17, 10),
    flat(palette.lampCore),
    [0, 1.14, 1.95],
  );
  addPart(
    part,
    createCylinder(0.1, 0.1, 0.05, 10),
    cel(palette.iron),
    [0, 1.03, 1.95],
  );
}

/** Nobody asks what is below the tarp. It is potatoes, untaxed. */
function addCargo(part: Group): void {
  const cloth = cel("#5f6f4c");
  const heap = addPart(part, createBall(0.5, 16, 10), cloth, [0, 0.62, 1.12]);
  heap.scale.set(0.9, 0.72, 0.78);
  const edge = addPart(
    part,
    createCylinder(0.5, 0.54, 0.09, 18),
    cloth,
    [0, 0.62, 1.12],
  );
  edge.scale.set(0.94, 1, 0.84);
  for (const [x, z, size] of [
    [0.3, 0.76, 0.1],
    [-0.24, 0.72, 0.09],
    [0.06, 0.7, 0.11],
  ] as const) {
    addPart(part, createBall(size, 10, 8), cel("#b98a4c"), [x, 0.68, z]);
  }
  const rope = createRing(0.4, 0.022, 5, 22);
  const strap = addPart(part, rope, cel(palette.bone), [0, 0.68, 1.12]);
  strap.scale.set(1.12, 0.78, 1);
}

function buildOar(part: Group, side: number, { rim }: BoatPaint): void {
  const wood = cel(palette.palePlank);
  addRod(
    part,
    new Vector3(-side * 0.5, 0.07, 0),
    new Vector3(side * 1.35, 0, 0),
    [0.035, 0.045],
    wood,
  );
  const blade = createBox(0.62, 0.05, 0.27, 0.02);
  addPart(part, blade, cel(rim), [side * 1.6, -0.01, 0]);
  const band = createCylinder(0.055, 0.055, 0.16, 10);
  addPart(part, band, cel(palette.rust), [side * 1.16, 0, 0]).rotation.z =
    Math.PI / 2;
}

/** Foam on both sides of the bow, and what is left of it behind the boat. */
function buildWake(wake: Group): void {
  const foam = flat("#8fc0c8", { isPulledForward: true });
  const bright = flat("#d6ebe4", { isPulledForward: true });
  for (const side of [-1, 1]) {
    const wave: FlatPoint[] = [
      [0, 1.95],
      [side * 0.95, 0.4],
      [side * 1.5, -1.5],
      [side * 1.18, -1.3],
      [side * 0.72, 0.45],
    ];
    const ridge: FlatPoint[] = [
      [0, 2.02],
      [side * 0.72, 0.95],
      [side * 0.98, 0.25],
      [side * 0.6, 0.85],
    ];
    const corners = (points: FlatPoint[]) =>
      createCutout(side > 0 ? points : points.toReversed());
    for (const [points, paint, height] of [
      [wave, foam, 0],
      [ridge, bright, 0.006],
    ] as const) {
      const piece = addDecal(wake, corners(points), paint, [0, height, 0]);
      piece.rotation.set(-Math.PI / 2, 0, Math.PI);
    }
    for (const [x, from, length] of [
      [0.25, -2.1, 0.9],
      [0.62, -2.5, 0.7],
      [0.42, -3.4, 0.5],
    ] as const) {
      const strip = createCutout([
        [-0.03, 0],
        [0.03, 0],
        [0.02, length],
        [-0.02, length],
      ]);
      const line = addDecal(wake, strip, foam, [side * x, 0.003, from]);
      layDown(line).rotation.z = Math.PI;
    }
  }
}
