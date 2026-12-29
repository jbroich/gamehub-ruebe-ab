import { type Bone, Euler, type Object3D, Quaternion, Vector3 } from "three";
import { safeCracker } from "../../../shared/minigames/safe-cracker.ts";
import { dialSize, drawDial } from "../../minigames/safe-cracker/draw-dial.ts";
import { needleAngleAt } from "../../minigames/safe-cracker/flat-picture.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { dialPlace, door, gaugePlace, lampPlace, safe } from "./measures.ts";

const { boltCount, marks } = safeCracker;
const openAngle = 1.95;
const dustCount = 10;
const lootCount = 12;
const doorZ = safe.frontZ + door.depth / 2;

const dialFace: Drawing = {
  width: dialSize,
  height: dialSize,
  draw: drawDial,
};

export interface SafeColors {
  readonly body: string;
  readonly door: string;
}

/** What a safe shows at one moment. */
export interface SafeState {
  /** How far the dial was turned to the right, in marks. */
  readonly dial: number;
  /** From 0 to 1, see `findTremble`. */
  readonly tremble: number;
  /** Whether a bolt is about to spring open. */
  readonly hasCaught: boolean;
  readonly openCount: number;
  /** Since the last bolt sprang open, in steps. */
  readonly sinceBolt: number;
  /** From 0, closed, to 1, wide open. */
  readonly openShare: number;
  /** Whether the next safe is about to stand there. */
  readonly isClosing: boolean;
  readonly step: number;
  readonly isCalm: boolean;
}

/** The part of a safe that never moves. */
export function addSafeBody(
  room: Object3D,
  side: number,
  colors: SafeColors,
): void {
  const { width, height, depth, frontZ } = safe;
  const x = side * safe.x;
  const body = addThing(room, [x, 0, frontZ - depth / 2]);
  const steel = cel(colors.body);
  const wall = 0.17;
  for (const end of [-1, 1]) {
    addPart(body, createBox(wall, height, depth, 0.04), steel, [
      end * (width / 2 - wall / 2),
      height / 2 + 0.1,
      0,
    ]);
    addPart(body, createBox(width, wall, depth, 0.04), steel, [
      0,
      0.1 + (end > 0 ? height - wall / 2 : wall / 2),
      0,
    ]);
    addPart(body, createBox(0.4, 0.2, 0.4, 0.03), cel(palette.ink), [
      end * (width / 2 - 0.35),
      0.05,
      depth / 2 - 0.3,
    ]);
  }
  // Inside, it shines. Nobody sees that before the door is open.
  addPart(body, createPanel(width, height), flat("#f7b52c"), [
    0,
    height / 2 + 0.1,
    -depth / 2 + 0.06,
  ]);
  for (const y of [1.05, 2]) {
    const shelf = createBox(width - 0.3, 0.07, depth - 0.3, 0.01);
    addPart(body, shelf, cel("#8a5a2a"), [0, y, -0.05]);
  }
  addLoot(room, x);
  for (const [cornerX, cornerY] of [
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ] as const) {
    const rivet = createCylinder(0.07, 0.07, 0.05, 8);
    const part = addPart(body, rivet, cel(palette.bone), [
      cornerX * (width / 2 - 0.085),
      0.2 + cornerY * (height - 0.2),
      depth / 2 + 0.01,
    ]);
    part.rotation.x = Math.PI / 2;
  }
}

/** Gold, notes and a toaster's worth of jewelry. */
function addLoot(room: Object3D, x: number): void {
  const z = safe.frontZ - 0.55;
  for (const [across, y, count] of [
    [-0.55, 0.3, 3],
    [0.5, 0.3, 2],
    [-0.1, 1.12, 3],
    [0.6, 2.07, 2],
  ] as const) {
    const pile = addThing(room, [x + across, y, z]);
    for (let row = 0; row < count; row++) {
      for (let bar = 0; bar < count - row; bar++) {
        const gold = createBox(0.36, 0.14, 0.5, 0.03);
        addPart(pile, gold, cel(palette.acid), [
          (bar - (count - row - 1) / 2) * 0.4,
          0.08 + row * 0.15,
          0,
        ]);
      }
    }
  }
  for (const [across, y] of [
    [-0.75, 1.17],
    [0.72, 1.17],
    [-0.5, 2.12],
  ] as const) {
    const bundle = addThing(room, [x + across, y, z + 0.1], across);
    addPart(bundle, createBox(0.44, 0.2, 0.28, 0.01), cel("#b9c795"));
    addPart(bundle, createBox(0.12, 0.21, 0.29, 0.01), cel(palette.bone));
  }
}

/** A door with everything on it. All of it swings open together. */
export class SafeDoor {
  readonly #hinge: Vector3;
  readonly #side: number;
  readonly #door: Bone;
  readonly #dial: Bone;
  readonly #needle: Bone;
  readonly #lamps: readonly Bone[];
  readonly #bolts: readonly Bone[];
  readonly #dust: readonly Bone[];
  readonly #loot: readonly Bone[];
  readonly #offset = new Vector3();
  readonly #swing = new Quaternion();
  readonly #turn = new Quaternion();

  constructor(pieces: Pieces, side: number, colors: SafeColors) {
    this.#side = side;
    // The hinge is on the inner side. On the other one, the open door would hide
    // whoever has just won.
    this.#hinge = new Vector3(
      side * (safe.x - door.width / 2),
      door.y + 0.1,
      doorZ - door.depth / 2,
    );
    this.#door = pieces.add((piece) => buildDoor(piece, colors));
    this.#dial = pieces.add(buildDial);
    this.#needle = pieces.add((piece) => {
      const shape: FlatPoint[] = [
        [-0.035, -0.04],
        [0.035, -0.04],
        [0.012, 0.31],
        [-0.012, 0.31],
      ];
      addPart(piece, createCutout(shape), flat(palette.red));
      const cap = createCylinder(0.055, 0.055, 0.04, 14);
      addPart(piece, cap, cel(palette.ink)).rotation.x = Math.PI / 2;
    });
    this.#lamps = Array.from({ length: boltCount }, () =>
      pieces.add((piece) => {
        addPart(piece, createBall(0.125, 16, 10), flat("#ffd23a"));
        addDecal(
          piece,
          createDisc(0.05, 12),
          flat("#fff8d0"),
          [-0.03, 0.04, 0.125],
        );
      }),
    );
    this.#bolts = Array.from({ length: boltCount }, () =>
      pieces.add((piece) => {
        const rod = createCylinder(0.1, 0.1, 0.5, 14);
        addPart(piece, rod, cel(palette.steel)).rotation.z = Math.PI / 2;
      }),
    );
    this.#dust = Array.from({ length: dustCount }, (_, index) =>
      pieces.add((piece) => {
        const size = 0.028 + (index % 3) * 0.014;
        addPart(piece, createBlock(size, size, size), cel("#d9cfae"));
      }),
    );
    this.#loot = Array.from({ length: lootCount }, (_, index) =>
      pieces.add((piece) => {
        if (index % 3 === 0) {
          const gold = createBox(0.3, 0.12, 0.16, 0.02);
          addPart(piece, gold, cel(palette.acid));
          return;
        }
        addPart(piece, createBlock(0.34, 0.015, 0.17), flat("#d3dcb0"));
        addPart(piece, createBlock(0.1, 0.02, 0.12), flat("#4f7f34"));
      }),
    );
  }

  show(state: SafeState): void {
    const { dial, tremble, hasCaught, openCount, sinceBolt } = state;
    const { openShare, isClosing, step, isCalm } = state;
    this.#swing.setFromEuler(
      new Euler(0, -this.#side * openAngle * openShare, 0),
    );
    // When a bolt springs open, the whole door notices.
    const kick = isCalm ? 0 : Math.max(0, 1 - sinceBolt / 7);
    const jolt = kick * 0.035 * Math.sin(sinceBolt * 2.6);
    this.#place(this.#door, jolt, 0, 0, 0);
    const front = door.depth / 2;
    const angle = (-dial / marks) * 2 * Math.PI;
    this.#place(this.#dial, jolt, dialPlace.y, front + 0.05, angle);
    const needle = needleAngleAt(tremble, isCalm ? 0 : step, hasCaught);
    this.#place(
      this.#needle,
      gaugePlace.x + jolt,
      gaugePlace.y,
      front + 0.09,
      -needle,
    );
    this.#lamps.forEach((lamp, index) => {
      if (index >= openCount) return hidePiece(lamp);
      const x = lampX(index);
      this.#place(lamp, x + jolt, lampPlace.y, front + 0.06, 0);
      const isNew = index === openCount - 1;
      lamp.scale.setScalar(isNew ? 1 + 0.5 * kick : 1);
    });
    this.#bolts.forEach((bolt, index) => {
      const isOpen = index < openCount;
      const isNew = index === openCount - 1;
      const drawn = isOpen ? (isNew ? Math.min(1, sinceBolt / 4) : 1) : 0;
      const x = this.#side * (door.width / 2 - 0.02 - drawn * 0.3);
      this.#place(bolt, x, (index - 1) * 0.72 - 0.1, -0.04, 0);
    });
    this.#fallDust(tremble, step, isCalm);
    this.#throwLoot(isClosing ? 0 : openShare);
  }

  /** Puts something where it belongs on the door, however far that is open. */
  #place(joint: Bone, x: number, y: number, z: number, roll: number): void {
    // From the hinge, the middle of the door is half its width further inside.
    this.#offset
      .set(x + (this.#side * door.width) / 2, y, z + door.depth / 2)
      .applyQuaternion(this.#swing);
    joint.position.copy(this.#hinge).add(this.#offset);
    this.#turn.setFromEuler(new Euler(0, 0, roll));
    joint.quaternion.copy(this.#swing).multiply(this.#turn);
    joint.scale.setScalar(1);
  }

  /** Trickles from the edge of the door as soon as something moves inside. */
  #fallDust(tremble: number, step: number, isCalm: boolean): void {
    const { between } = createRandom(this.#side > 0 ? 71 : 23);
    between(0, 1);
    this.#dust.forEach((grain, index) => {
      const x = between(-1.05, 1.05);
      const start = between(0, 1);
      const pace = between(0.8, 1.3);
      if (tremble * dustCount <= index || isCalm) return hidePiece(grain);
      const share = (start + (step * pace) / 26) % 1;
      const top = door.y + 0.1 + door.height / 2;
      grain.position.set(
        this.#side * safe.x + x,
        top - share * share * 2.4,
        doorZ + door.depth / 2 + 0.06 + share * 0.1,
      );
      grain.rotation.set(step * 0.2 + index, step * 0.3, 0);
      grain.scale.setScalar(1);
    });
  }

  #throwLoot(openShare: number): void {
    const { between } = createRandom(907);
    between(0, 1);
    this.#loot.forEach((piece) => {
      const [across, rise, towards, spin] = [
        between(-1.1, 1.1),
        between(1.2, 2.6),
        between(1.2, 3),
        between(-7, 7),
      ];
      // Lies on the floor in the end.
      const age = openShare * 1.05;
      const y = Math.max(0.03, 1.4 + rise * age - 4.2 * age * age);
      if (openShare === 0) return hidePiece(piece);
      const isLying = y === 0.03;
      const landed = (rise + Math.sqrt(rise * rise + 4 * 4.2 * 1.37)) / 8.4;
      const time = Math.min(age, landed);
      piece.position.set(
        this.#side * safe.x + across * time,
        y,
        safe.frontZ + 0.1 + towards * time,
      );
      piece.rotation.set(isLying ? 0 : spin * time, spin * time, 0);
      piece.scale.setScalar(1);
    });
  }
}

const lampX = (lamp: number) =>
  lampPlace.x + (lamp - (boltCount - 1) / 2) * lampPlace.distance;

function buildDoor(piece: Thing, colors: SafeColors): void {
  const { width, height, depth } = door;
  addPart(piece, createBox(width, height, depth, 0.05), cel(colors.door));
  const frame = createBox(width - 0.24, height - 0.24, 0.05, 0.02);
  addPart(piece, frame, cel(colors.body), [0, 0, depth / 2 + 0.005]);
  const inside = createBox(width - 0.36, height - 0.36, 0.05, 0.02);
  addPart(piece, inside, cel(colors.door), [0, 0, depth / 2 + 0.015]);
  const front = depth / 2 + 0.04;
  const gaugeRim = createCylinder(
    gaugePlace.radius + 0.07,
    gaugePlace.radius + 0.07,
    0.05,
    30,
  );
  addPart(piece, gaugeRim, cel(palette.ink), [
    gaugePlace.x,
    gaugePlace.y,
    front,
  ]).rotation.x = Math.PI / 2;
  addDecal(piece, createDisc(gaugePlace.radius, 30), flat(palette.bone), [
    gaugePlace.x,
    gaugePlace.y,
    front + 0.03,
  ]);
  for (let mark = 0; mark < 7; mark++) {
    const angle = 1.15 - mark * 0.38;
    const isLoud = mark > 4;
    const line = createPanel(isLoud ? 0.055 : 0.03, 0.1);
    const reach = gaugePlace.radius - 0.08;
    const part = addDecal(
      piece,
      line,
      flat(isLoud ? palette.red : palette.ink),
      [
        gaugePlace.x - Math.sin(angle) * reach,
        gaugePlace.y + Math.cos(angle) * reach,
        front + 0.034,
      ],
    );
    part.rotation.z = angle;
  }
  for (let lamp = 0; lamp < boltCount; lamp++) {
    const socket = createCylinder(0.155, 0.155, 0.06, 18);
    addPart(piece, socket, cel(palette.ink), [
      lampX(lamp),
      lampPlace.y,
      front - 0.01,
    ]).rotation.x = Math.PI / 2;
    addDecal(piece, createDisc(0.11, 18), flat("#4a3a3a"), [
      lampX(lamp),
      lampPlace.y,
      front + 0.024,
    ]);
  }
  // Where the dial is read
  const pointer: FlatPoint[] = [
    [-0.12, 0.17],
    [0.12, 0.17],
    [0, -0.08],
  ];
  addPart(piece, createCutout(pointer), flat(palette.red), [
    0,
    dialPlace.y + dialPlace.radius + 0.02,
    front + 0.14,
  ]);
  for (const end of [-1, 1]) {
    const hinge = createCylinder(0.09, 0.09, 0.5, 14);
    addPart(piece, hinge, cel(palette.iron), [
      0,
      end * 0.85,
      -depth / 2 - 0.02,
    ]);
  }
}

function buildDial(piece: Thing): void {
  const { radius } = dialPlace;
  const plate = createCylinder(radius, radius, 0.1, 48);
  addPart(piece, plate, cel(palette.ink)).rotation.x = Math.PI / 2;
  const face = createPanel(2 * radius, 2 * radius);
  const paint = cel("#ffffff", { drawing: dialFace, isPulledForward: true });
  addDecal(piece, face, paint, [0, 0, 0.056]);
  const knob = createCylinder(0.25, 0.29, 0.2, 10);
  addPart(piece, knob, cel(palette.steel), [0, 0, 0.13]).rotation.x =
    Math.PI / 2;
  // One of the grips has a color, so that everybody sees how far it turned.
  addPart(
    piece,
    createBox(0.09, 0.2, 0.1, 0.02),
    cel(palette.red),
    [0, 0.14, 0.23],
  );
  addPart(
    piece,
    createRing(radius - 0.02, 0.035, 8, 48),
    cel(palette.steel),
    [0, 0, 0.05],
  );
}
