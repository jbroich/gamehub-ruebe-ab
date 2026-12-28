import { type Bone, type Group, MathUtils } from "three";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { safeZ, wheelRadius } from "./measures.ts";

export const safeWidth = 1.3;
const [width, height, depth] = [safeWidth, 1.36, 1];
/** Where the ropes are tied to it, seen from its middle on the floor. */
const eyelet = { x: 0.52, y: 1.12, z: depth / 2 + 0.1 };
const steel = "#5d7486";
const darkSteel = "#3b4d5e";
const gold = "#f4c81c";
/** How far the door hangs open after so many crashes. */
const doorAngles = [0, 0.3, 0.75, 1.5];

export interface SafeState {
  readonly x: number;
  /** Above the ground, without its wheels. */
  readonly y: number;
  readonly roll: number;
  readonly crashes: number;
}

/** What it is all about, and what everybody is tied to. */
export class Safe {
  readonly #body: Bone;
  readonly #door: Bone;
  /** Where the last picture has shown it. */
  readonly #shown = { x: 0, y: 0, roll: 0 };

  constructor(pieces: Pieces) {
    this.#body = pieces.add(buildBody);
    this.#door = pieces.add(buildDoor);
  }

  /** Where the rope of somebody ends who walks on this side of it. */
  findHook(side: -1 | 1): [x: number, y: number, z: number] {
    const { x, y, roll } = this.#shown;
    const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
    const [right, up] = [side * eyelet.x, eyelet.y];
    return [
      x + right * cos - up * sin,
      y + right * sin + up * cos,
      safeZ + eyelet.z,
    ];
  }

  show({ x, y, roll, crashes }: SafeState): void {
    Object.assign(this.#shown, { x, y, roll });
    for (const joint of [this.#body, this.#door]) {
      if (y < -4) {
        hidePiece(joint);
        continue;
      }
      joint.scale.setScalar(1);
      joint.rotation.set(0, 0, roll);
    }
    this.#body.position.set(x, y, safeZ);
    // The hinge is on the left, and turns with everything else.
    const [hingeX, hingeY] = [-width / 2 + 0.1, height / 2];
    const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
    this.#door.position.set(
      x + hingeX * cos - hingeY * sin,
      y + hingeX * sin + hingeY * cos,
      safeZ + depth / 2 + 0.01,
    );
    const last = doorAngles.length - 1;
    const angle = doorAngles[MathUtils.clamp(crashes, 0, last)] ?? 0;
    this.#door.rotation.set(0, -angle, roll);
  }
}

function buildBody(body: Thing): void {
  const middle = height / 2;
  const box = createBox(width, height, depth, 0.06);
  addPart(body, box, cel(steel), [0, middle, 0]);
  const inside = createPanel(width - 0.26, height - 0.26);
  addDecal(body, inside, flat("#17121c"), [0, middle, depth / 2 + 0.004]);
  for (const [x, y] of [
    [-0.28, 0.24],
    [0.02, 0.24],
    [0.3, 0.24],
    [-0.13, 0.36],
    [0.17, 0.36],
    [0.02, 0.48],
  ] as const) {
    const bar = createBlock(0.27, 0.11, 0.03);
    addPart(body, bar, cel(gold), [x, y, depth / 2 + 0.01]);
  }
  for (const side of [-1, 1]) {
    const ring = createRing(0.1, 0.03, 8, 18);
    addPart(body, ring, cel(gold), [side * eyelet.x, eyelet.y, eyelet.z]);
    for (const z of [-0.32, 0.38]) {
      const wheel = createCylinder(wheelRadius, wheelRadius, 0.14, 18);
      const place = [side * 0.44, -0.02, z] as const;
      addPart(body, wheel, cel("#17121c"), place).rotation.x = Math.PI / 2;
    }
  }
}

function buildDoor(door: Group): void {
  const x = (width - 0.2) / 2;
  const slab = createBox(width - 0.2, height - 0.2, 0.12, 0.04);
  addPart(door, slab, cel("#6f899c"), [x, 0, 0.06]);
  const dial = createCylinder(0.17, 0.17, 0.06, 20);
  addPart(door, dial, cel("#efe4c8"), [x, 0.26, 0.15]).rotation.x = Math.PI / 2;
  addDecal(door, createDisc(0.06, 12), flat("#17121c"), [x, 0.26, 0.185]);
  const wheel = createRing(0.2, 0.035, 8, 22);
  addPart(door, wheel, cel(gold), [x, -0.22, 0.24]);
  for (const angle of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    const spoke = createBlock(0.4, 0.045, 0.045);
    addPart(door, spoke, cel(gold), [x, -0.22, 0.23]).rotation.z = angle;
  }
  addPart(door, createBall(0.06, 10, 8), cel(darkSteel), [x, -0.22, 0.26]);
  for (const y of [-0.4, 0.4]) {
    const hinge = createCylinder(0.05, 0.05, 0.22, 10);
    addPart(door, hinge, cel(darkSteel), [0.02, y, 0.1]);
  }
}
