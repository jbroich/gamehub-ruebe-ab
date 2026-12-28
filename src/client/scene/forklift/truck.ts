import { type Bone, type Group, MathUtils, Vector3 } from "three";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";

/** One team is light and the other one is dark, not only in color. */
export interface CarPaint {
  readonly body: string;
  readonly dark: string;
}
export const carPaints: readonly [CarPaint, CarPaint] = [
  { body: palette.acid, dark: "#c9a30f" },
  { body: "#27506a", dark: "#1b3a50" },
];

/** Where somebody sits or stands, above the ground. */
export const seatHeights = { DRIVER: 0.98, LIFTER: 1.24 } as const;

const wheelRadius = 0.27;
const mastZ = 1.02;
const mastHeight = 2.25;
const hazard = createHazardStripes(1.1, 0.24, 7);

/** What changes from one frame to the next. */
export interface CarMood {
  /** How far it drove, for its wheels. Negative in reverse. */
  readonly way: number;
  readonly speed: number;
  /** How quickly it turns, in radians per second. */
  readonly turn: number;
  readonly fork: number;
  readonly beat: number;
}

/** A forklift whose roof somebody has already lost. It looks to the south. */
export class Forklift {
  readonly body: Bone;
  readonly #carriage: Bone;
  readonly #wheels: readonly Bone[];
  readonly #wheel: Bone;
  readonly #beacon: Bone;

  constructor(pieces: Pieces, paint: CarPaint) {
    const [body, carriage, steeringWheel, beacon, ...wheels] = pieces.addLinked(
      [
        (part) => buildBody(part, paint),
        buildCarriage,
        buildSteeringWheel,
        buildBeacon,
        buildWheel,
        buildWheel,
        buildWheel,
        buildWheel,
      ],
    ) as [Bone, Bone, Bone, Bone, ...Bone[]];
    this.body = body;
    this.#carriage = carriage;
    this.#wheel = steeringWheel;
    this.#beacon = beacon;
    this.#wheels = wheels;
    body.add(carriage, steeringWheel, beacon, ...wheels);
    steeringWheel.position.set(0, 1.22, 0.42);
    steeringWheel.rotation.order = "YXZ";
    beacon.position.set(0.44, 2.08, -0.5);
    wheels.forEach((wheel, index) => {
      const side = index % 2 === 0 ? -1 : 1;
      wheel.position.set(side * 0.56, wheelRadius, index < 2 ? 0.62 : -0.72);
      wheel.rotation.order = "YXZ";
    });
  }

  show({ way, speed, turn, fork, beat }: CarMood): void {
    this.#carriage.position.y = fork;
    const angle = way / wheelRadius;
    const steering = MathUtils.clamp(turn * 0.28, -0.6, 0.6);
    this.#wheels.forEach((wheel, index) => {
      wheel.rotation.x = angle;
      // Forklifts steer with the wheels at the back.
      wheel.rotation.y = index < 2 ? 0 : -steering;
    });
    this.#wheel.rotation.set(-0.95, 0, -steering * 4);
    // It wobbles as if nothing had been tightened since it was built.
    const wobble = Math.min(1, Math.abs(speed) / 4);
    this.body.rotation.z = -turn * 0.022 + 0.008 * wobble * Math.sin(beat * 31);
    this.body.position.y += 0.012 * wobble * Math.abs(Math.sin(beat * 23));
    this.#beacon.rotation.y = beat * 6;
  }
}

function buildBody(part: Group, { body, dark }: CarPaint): void {
  const paint = cel(body);
  const shade = cel(dark);
  const black = cel(palette.rubber);
  const iron = cel(palette.iron);
  addPart(part, createBox(1.12, 0.42, 1.5, 0.07), paint, [0, 0.5, 0.05]);
  addPart(part, createBox(1.02, 0.3, 0.46, 0.06), paint, [0, 0.82, 0.58]);
  // The heavy end, on which there is room for one more.
  addPart(part, createBox(1.16, 0.72, 0.62, 0.12), shade, [0, 0.72, -0.82]);
  addPart(part, createBox(0.96, 0.06, 0.5, 0.02), black, [0, 1.11, -0.82]);
  const stripes = cel("#ffffff", { drawing: hazard });
  const back = addDecal(
    part,
    createPanel(1.02, 0.22),
    stripes,
    [0, 0.56, -1.135],
  );
  back.rotation.y = Math.PI;
  for (const side of [-1, 1]) {
    const flank = addDecal(part, createPanel(0.9, 0.2), stripes, [
      side * 0.565,
      0.52,
      0.02,
    ]);
    flank.rotation.y = (side * Math.PI) / 2;
    // Two posts are all that is left of the roof.
    const post = createBox(0.08, 1.02, 0.08, 0.02);
    addPart(part, post, iron, [side * 0.46, 1.52, -0.5]);
    const mast = createBox(0.11, mastHeight, 0.14, 0.02);
    addPart(part, mast, iron, [side * 0.36, mastHeight / 2 + 0.08, mastZ]);
    const light = createBall(0.1, 14, 10);
    addPart(part, light, cel(palette.bone), [side * 0.42, 0.9, 0.82]);
    addDecal(part, createBall(0.075, 12, 8), flat(palette.lampCore), [
      side * 0.42,
      0.9,
      0.86,
    ]);
  }
  addPart(part, createBox(1, 0.08, 0.08, 0.02), iron, [0, 1.99, -0.5]);
  for (const y of [0.35, 1.28, mastHeight]) {
    addPart(part, createBox(0.8, 0.1, 0.1, 0.02), iron, [0, y, mastZ]);
  }
  addPart(part, createBox(0.62, 0.12, 0.5, 0.05), black, [0, 0.94, 0]);
  addPart(part, createBox(0.62, 0.46, 0.1, 0.04), black, [0, 1.2, -0.3]);
  addRod(
    part,
    new Vector3(0, 0.8, 0.62),
    new Vector3(0, 1.22, 0.42),
    0.04,
    black,
  );
  const exhaust = createCylinder(0.05, 0.05, 0.5, 10);
  addPart(part, exhaust, iron, [-0.46, 1.3, -1.02]);
}

/** Slides up and down the mast. At its origin, the fork lies on the ground. */
function buildCarriage(part: Group): void {
  const steel = cel(palette.steel);
  const iron = cel(palette.slate);
  for (const y of [0.12, 0.5]) {
    addPart(part, createBox(0.98, 0.12, 0.08, 0.02), iron, [
      0,
      y,
      mastZ + 0.12,
    ]);
  }
  for (const side of [-1, 1]) {
    const upright = createBox(0.13, 0.62, 0.06, 0.01);
    addPart(part, upright, steel, [side * 0.27, 0.31, mastZ + 0.18]);
    const prong = createBlock(0.14, 0.05, 1.02);
    addPart(part, prong, steel, [side * 0.27, 0.035, mastZ + 0.68]);
  }
}

function buildSteeringWheel(part: Group): void {
  addPart(part, createRing(0.2, 0.03, 8, 20), cel(palette.ink));
  addPart(part, createBlock(0.36, 0.04, 0.03), cel(palette.iron));
}

/** Blinks because it turns: half of it is dark. */
function buildBeacon(part: Group): void {
  addPart(part, createCylinder(0.09, 0.1, 0.06, 14), cel(palette.ink));
  addPart(
    part,
    createCylinder(0.075, 0.075, 0.15, 14),
    flat(palette.fire),
    [0, 0.1, 0],
  );
  addPart(
    part,
    createBlock(0.16, 0.16, 0.05),
    cel(palette.darkRust),
    [0, 0.1, -0.05],
  );
}

function buildWheel(part: Group): void {
  const tire = createCylinder(wheelRadius, wheelRadius, 0.2, 22);
  addPart(part, tire, cel(palette.rubber)).rotation.z = Math.PI / 2;
  const hub = createCylinder(0.13, 0.13, 0.22, 14);
  addPart(part, hub, cel(palette.bone)).rotation.z = Math.PI / 2;
  // Without the nuts, nobody would see that it turns.
  for (const angle of [0, 2.1, 4.2]) {
    const nut = createBlock(0.23, 0.05, 0.05);
    addPart(part, nut, cel(palette.iron), [
      0,
      Math.cos(angle) * 0.08,
      Math.sin(angle) * 0.08,
    ]);
  }
}
