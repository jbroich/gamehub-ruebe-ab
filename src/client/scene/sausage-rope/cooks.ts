import { type Bone, type Object3D, Vector3 } from "three";
import type { ChainPoint } from "../../minigames/sausage-rope/chain.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Part, type Position } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCapsule,
  createCutout,
  createCylinder,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** From the hands of a cook to the middle of their belly. */
export const cookDistance = 1.35;
const shoulder = { x: 0.72, y: 3, z: 0.62 } as const;
const upperArm = 1.02;
const forearm = 1.02;
/** They look at each other, but also a bit into the camera. */
const turn = 0.62;

interface Arm {
  readonly upper: Bone;
  readonly lower: Bone;
  readonly hand: Bone;
}

interface Cook {
  /** -1 on the left, 1 on the right. */
  readonly side: -1 | 1;
  readonly x: number;
  readonly body: Bone;
  readonly head: Bone;
  /** For the chain in front, and for the one behind it. */
  readonly arms: readonly [Arm, Arm];
}

const whites = "#f4efe0";
const skins = { "-1": "#ef8a24", "1": "#8fbf5a" } as const;

/** Two of them, four meters high, and not one friendly word all evening. */
export class Cooks {
  readonly #cooks: readonly Cook[];
  readonly #from = new Vector3();
  readonly #to = new Vector3();
  readonly #elbow = new Vector3();
  readonly #way = new Vector3();
  static readonly #up = new Vector3(0, 1, 0);

  constructor(pieces: Pieces, handX: number) {
    this.#cooks = ([-1, 1] as const).map((side) => {
      const [body, head] = pieces.addLinked([
        (part) => buildBody(part, side),
        (part) => (side < 0 ? buildPumpkin(part) : buildCabbage(part)),
      ]) as [Bone, Bone];
      const skin = skins[side];
      const addArm = (): Arm => {
        const [upper, lower, hand] = pieces.addLinked([
          (part) => {
            const sleeve = createCapsule(0.31, upperArm - 0.3, 16);
            addPart(part, sleeve, cel(whites));
          },
          (part) => {
            const arm = createCylinder(0.2, 0.26, forearm, 16);
            addPart(part, arm, cel(skin));
            const cuff = createCylinder(0.32, 0.32, 0.24, 18);
            addPart(part, cuff, cel(whites), [0, -forearm / 2 + 0.1, 0]);
          },
          (part) => buildFist(part, skin),
        ]) as [Bone, Bone, Bone];
        return { upper, lower, hand };
      };
      return {
        side,
        x: side * (handX + cookDistance),
        body,
        head,
        arms: [addArm(), addArm()],
      };
    });
  }

  /**
   * @param hands Where each chain ends, first on the left and then on the right,
   * or nothing for one that hangs on the wall.
   * @param effort From 0 to 1, how hard they are swinging right now.
   * @param isTeasing Whether they hold it up there and enjoy that.
   */
  show(
    hands: readonly {
      readonly ends: readonly [ChainPoint, ChainPoint];
      /** From 0, on the hips, to 1, on the chain. */
      readonly grip: number;
    }[],
    {
      time,
      effort,
      isTeasing,
    }: { time: number; effort: number; isTeasing: boolean },
  ): void {
    this.#cooks.forEach((cook, index) => {
      const { side, x, body, head, arms } = cook;
      const bob = 0.05 * Math.sin(time * 2.4 + index) + 0.06 * effort;
      const lean = side * (0.03 + 0.05 * effort);
      body.position.set(x, 0, -0.1);
      body.rotation.set(0, -side * turn, lean);
      body.scale.set(1, 1 + 0.02 * bob, 1);
      const nod = isTeasing ? 0.16 * Math.sin(time * 26) : 0.04 * effort;
      head.position.set(x - lean * 3.4, 3.45 + bob * 0.6, -0.05);
      head.rotation.set(nod, -side * turn, lean * 1.6);
      arms.forEach((arm, chain) => {
        const { ends, grip } = hands[chain] ?? {};
        const end = ends?.[index];
        if (!end || grip === undefined) return;
        const front = chain === 0 ? 1 : -1;
        const hip = { x: x - side * 0.95, y: 1.95, z: front * 0.85 };
        this.#reach(cook, arm, front, {
          x: hip.x + (end.x - hip.x) * grip,
          y: hip.y + (end.y - hip.y) * grip,
          z: hip.z + (end.z - hip.z) * grip,
        });
      });
    });
  }

  /** From the shoulder to the hand, with an elbow that hangs outwards. */
  #reach(
    { side, x }: Cook,
    { upper, lower, hand }: Arm,
    front: number,
    goal: ChainPoint,
  ): void {
    const from = this.#from.set(
      x - side * (shoulder.x - 0.15),
      shoulder.y,
      front * shoulder.z,
    );
    const to = this.#to.set(goal.x, goal.y, goal.z);
    const way = this.#way.copy(to).sub(from);
    const longest = upperArm + forearm - 0.02;
    const distance = Math.min(longest, way.length());
    way.normalize();
    to.copy(from).addScaledVector(way, distance);
    const along =
      (distance ** 2 + upperArm ** 2 - forearm ** 2) / (2 * distance);
    const aside = Math.sqrt(Math.max(0, upperArm ** 2 - along ** 2));
    // Down and to the outside, but always at a right angle to the way.
    const bend = this.#elbow.set(side * 0.35, -0.75, front * 0.7);
    bend.addScaledVector(way, -bend.dot(way)).normalize();
    const elbow = bend
      .multiplyScalar(aside)
      .addScaledVector(way, along)
      .add(from);
    layBetween(upper, from, elbow);
    layBetween(lower, elbow, to);
    hand.position.copy(to);
    hand.quaternion.copy(lower.quaternion);
  }

  static lay(joint: Bone, way: Vector3): void {
    joint.quaternion.setFromUnitVectors(Cooks.#up, way);
  }
}

const way = new Vector3();

function layBetween(joint: Bone, from: Vector3, to: Vector3): void {
  way.copy(to).sub(from);
  joint.position.copy(from).addScaledVector(way, 0.5);
  Cooks.lay(joint, way.normalize());
}

function buildFist(hand: Object3D, skin: string): void {
  const paint = cel(skin);
  addPart(hand, createBall(0.3, 16, 12), paint).scale.set(1.05, 0.95, 1.05);
  for (let finger = 0; finger < 4; finger++) {
    const shape = createCapsule(0.095, 0.16, 10);
    const at = (finger - 1.5) * 0.15;
    addPart(hand, shape, paint, [at, 0.08, 0.24]);
  }
}

function buildBody(body: Object3D, side: number): void {
  const white = cel(whites);
  for (const foot of [-1, 1]) {
    const shoe = createBox(0.62, 0.36, 0.95, 0.15);
    addPart(body, shoe, cel(palette.rubber), [foot * 0.5, 0.18, 0.12]);
    const leg = createCylinder(0.44, 0.38, 0.95, 20);
    const color = side < 0 ? "#3f6f8a" : "#6a4a7a";
    addPart(body, leg, cel(color), [foot * 0.48, 0.75, 0]);
  }
  const belly = createBall(1.12, 30, 22);
  addPart(body, belly, white, [0, 1.9, 0]).scale.set(1.04, 1.02, 0.98);
  const chest = createCylinder(0.72, 1.02, 0.95, 30);
  addPart(body, chest, white, [0, 2.75, 0]).scale.z = 0.92;
  for (const end of [-1, 1]) {
    const joint = createBall(0.42, 18, 14);
    addPart(body, joint, white, [end * 0.5, 2.98, 0]);
  }
  // An apron that has been white, a very long time ago.
  const apron = createBall(1.15, 30, 22);
  const color = side < 0 ? "#c9402a" : "#2f7f92";
  const cloth = addPart(body, apron, cel(color), [0, 1.62, 0.07]);
  cloth.scale.set(1.0, 0.94, 0.98);
  const belt = createRing(1.1, 0.05, 6, 40);
  addPart(body, belt, cel(whites), [0, 2.05, 0.03]).rotation.x = Math.PI / 2;
  const front = (x: number, y: number): Position => {
    const radius = 1.16;
    const flat = Math.sqrt(Math.max(0, radius ** 2 - x ** 2 - (y - 1.62) ** 2));
    return [x, y, flat * 0.98 + 0.08];
  };
  for (const [x, y, size] of [
    [0.35, 1.35, 0.2],
    [-0.42, 1.6, 0.13],
    [0.1, 1.05, 0.15],
    [-0.15, 1.75, 0.09],
  ] as const) {
    const blob: FlatPoint[] = Array.from({ length: 11 }, (_, corner) => {
      const angle = (corner / 11) * 2 * Math.PI;
      const reach = size * (corner % 2 ? 1 : 0.68);
      return [Math.sin(angle) * reach, Math.cos(angle) * reach];
    });
    const stain = flat("#f0c25a", { isPulledForward: true });
    const part = addDecal(body, createCutout(blob), stain, front(x, y));
    part.rotation.set(-(y - 1.62) * 0.9, x * 0.95, 0);
  }
  for (const x of [-0.22, 0.22]) {
    for (const y of [2.42, 2.68, 2.92]) {
      const button = createBall(0.065, 10, 8);
      const z = y < 2.5 ? 0.98 : y < 2.8 ? 0.86 : 0.74;
      addPart(body, button, cel(palette.acid), [x, y, z]);
    }
  }
  const scarf = createRing(0.5, 0.16, 10, 26);
  const knot = cel(side < 0 ? palette.acid : palette.red);
  addPart(body, scarf, knot, [0, 3.26, 0]).rotation.x = Math.PI / 2;
  addPart(body, createBox(0.24, 0.34, 0.16, 0.05), knot, [0.1, 3.05, 0.62]);
}

/** Thick brows, small eyes and a moustache: somebody has to be the boss. */
function buildFace(head: Object3D, z: number, moustache: string): void {
  const white = flat("#fff8e4");
  const ink = flat(palette.ink);
  for (const side of [-1, 1]) {
    const eye = createBall(0.14, 14, 10);
    addPart(head, eye, white, [side * 0.24, 0.2, z - 0.05]).scale.z = 0.5;
    const pupil = createBall(0.055, 10, 8);
    addPart(head, pupil, ink, [side * 0.2, 0.18, z + 0.03]).scale.z = 0.5;
    const brow = createCapsule(0.075, 0.26, 10);
    const place = [side * 0.27, 0.36, z + 0.02] as const;
    addPart(head, brow, cel(moustache), place).rotation.z =
      side * (Math.PI / 2 + 0.42);
    const curl: FlatPoint[] = [
      [0, 0.05],
      [side * 0.22, 0.12],
      [side * 0.44, 0.02],
      [side * 0.62, 0.2],
      [side * 0.52, -0.08],
      [side * 0.26, -0.17],
      [0, -0.06],
    ];
    const hair = addPart(head, createCutout(curl), cel(moustache), [
      0,
      -0.16,
      z + 0.12,
    ]);
    hair.castShadow = false;
  }
  const nose = createBall(0.14, 14, 10);
  addPart(head, nose, cel("#d9542c"), [0, 0.03, z + 0.1]);
  const grin: FlatPoint[] = [
    [-0.26, -0.28],
    [0.26, -0.28],
    [0.17, -0.45],
    [-0.17, -0.45],
  ];
  addPart(head, createCutout(grin), ink, [0, 0, z + 0.05]).castShadow = false;
  for (const x of [-0.13, 0.01, 0.13]) {
    const tooth = createBox(0.1, 0.09, 0.03, 0.01);
    const gold = x > 0.1 ? palette.acid : "#fff8e4";
    addPart(head, tooth, flat(gold), [x, -0.32, z + 0.07]);
  }
}

function buildHat(head: Object3D, y: number, lean: number): void {
  const white = cel(whites);
  const band = createCylinder(0.5, 0.46, 0.4, 28);
  addPart(head, band, white, [0, y, -0.02]).rotation.z = lean;
  const puffs: readonly Position[] = [
    [-0.3, 0.4, 0.1],
    [0.3, 0.42, 0.08],
    [0, 0.5, -0.12],
    [0.02, 0.36, 0.28],
  ];
  for (const [x, up, z] of puffs) {
    const puff = createBall(0.37, 18, 14);
    addPart(head, puff, white, [x - lean * up, y + up, z]);
  }
}

function buildPumpkin(head: Object3D): void {
  const lobes = 9;
  for (let lobe = 0; lobe < lobes; lobe++) {
    const angle = (lobe / lobes) * 2 * Math.PI;
    const shape = createBall(0.42, 16, 14);
    const color = lobe % 2 ? skins["-1"] : "#e0761c";
    const part = addPart(head, shape, cel(color), [
      Math.sin(angle) * 0.34,
      0.06,
      Math.cos(angle) * 0.3,
    ]);
    part.scale.set(0.9, 1.24, 0.9);
  }
  buildFace(head, 0.66, "#4a2a1c");
  buildHat(head, 0.68, 0.1);
}

function buildCabbage(head: Object3D): void {
  const core = createBall(0.62, 24, 18);
  addPart(head, core, cel(skins["1"]), [0, 0.05, 0]).scale.set(1.04, 1, 0.98);
  for (let leaf = 0; leaf < 7; leaf++) {
    const angle = (leaf / 7) * 2 * Math.PI + 0.45;
    // In front, there is the face.
    if (Math.cos(angle) > 0.75) continue;
    const shape = createBall(0.46, 16, 12);
    const color = leaf % 2 ? "#76a044" : "#a8d070";
    const part: Part = addPart(head, shape, cel(color), [
      Math.sin(angle) * 0.42,
      -0.12,
      Math.cos(angle) * 0.36,
    ]);
    part.scale.set(0.95, 1.2, 0.55);
    part.rotation.y = angle;
  }
  buildFace(head, 0.6, "#2f4a22");
  buildHat(head, 0.66, -0.12);
}
