import type { Bone, Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import {
  beamY,
  crateSize,
  crateX,
  crateZ,
  findCrateY,
  highestCrate,
} from "./measures.ts";

const sides = [-1, 1] as const;
/** As a rate. The crate jumps with every pull instead of gliding. */
const jumpPace = 13;
const markCount = 5;

/** What shows how far there is still to go: a scale and a line to reach. */
export function buildScales(quay: Object3D): void {
  for (const side of sides) {
    const scale = addThing(quay, [side * crateX, 0, crateZ - 0.75]);
    const wood = cel(side < 0 ? "#5d6d72" : "#3f4a56");
    const height = beamY - 0.1;
    const board = createBox(1.5, height, 0.12, 0.02);
    addPart(scale, board, wood, [0, height / 2, 0]);
    for (let mark = 0; mark <= markCount; mark++) {
      const y = 0.06 + (mark / markCount) * (highestCrate - 0.06);
      const isGoal = mark === markCount;
      const line = createPanel(isGoal ? 1.5 : 1.1, isGoal ? 0.17 : 0.07);
      const color = isGoal ? palette.red : palette.bone;
      addDecal(scale, line, flat(color), [0, y, 0.066]);
    }
    const pulley = addThing(quay, [side * crateX, beamY - 0.02, crateZ + 0.1]);
    const wheel = createCylinder(0.27, 0.27, 0.16, 24);
    addPart(pulley, wheel, cel(palette.iron)).rotation.x = Math.PI / 2;
    const hub = createCylinder(0.09, 0.09, 0.2, 12);
    addPart(pulley, hub, cel(palette.bone)).rotation.x = Math.PI / 2;
  }
}

/** The crates of both teams, one light and one dark, like their signs. */
export class Loads {
  readonly #crates: readonly Bone[];
  readonly #ropes: readonly Bone[];
  readonly #shown: [number, number] = [0, 0];
  readonly #swing: [number, number] = [0, 0];
  #isPlaced = false;

  constructor(pieces: Pieces) {
    this.#crates = sides.map((side) =>
      pieces.add((crate) => buildLoad(crate, side < 0)),
    );
    this.#ropes = sides.map(() =>
      pieces.add((rope) => {
        const hemp = cel("#d9b36c");
        const line = createCylinder(0.045, 0.045, 1, 8);
        addPart(rope, line, hemp, [0, 0.5, 0]);
      }),
    );
  }

  /** How far the rope of a team has moved so far, in meters. */
  travelOf(team: number): number {
    return this.#shown[team === 0 ? 0 : 1];
  }

  show(heights: readonly [number, number], seconds: number): void {
    for (const team of [0, 1] as const) {
      const goal = findCrateY(heights[team]);
      const missing = goal - this.#shown[team];
      if (!this.#isPlaced) this.#shown[team] = goal;
      else this.#shown[team] += missing * (1 - Math.exp(-jumpPace * seconds));
      // It swings a bit, and most of all when it slips.
      const push = missing < -0.02 ? 0.16 : missing > 0.02 ? 0.05 : 0;
      const swing = Math.max(push, this.#swing[team] - seconds * 0.22);
      this.#swing[team] = this.#isPlaced ? swing : 0;
      const y = this.#shown[team];
      const x = sides[team] * crateX;
      const tilt = this.#swing[team] * Math.sin(y * 9 + team);
      const crate = this.#crates[team];
      const rope = this.#ropes[team];
      crate?.position.set(x, y, crateZ);
      if (crate) crate.rotation.z = tilt;
      rope?.position.set(x, y + crateSize + 0.42, crateZ);
      const length = beamY - y - crateSize - 0.42;
      rope?.scale.set(1, Math.max(0.01, length), 1);
    }
    this.#isPlaced = true;
  }
}

function buildLoad(crate: Thing, isLight: boolean): void {
  const size = crateSize;
  const [board, frame, inside] = isLight
    ? [palette.palePlank, "#efe4c8", palette.oldWood]
    : ["#7a4c26", "#2b2230", "#3f2614"];
  const middle = size / 2;
  const core = createBlock(size * 0.92, size * 0.92, size * 0.92);
  addPart(crate, core, cel(inside), [0, middle, 0]);
  for (let row = 0; row < 4; row++) {
    const y = size * (0.14 + row * 0.24);
    for (const side of [-1, 1]) {
      const front = createBlock(size, size * 0.19, size * 0.06);
      addPart(crate, front, cel(board), [0, y, side * size * 0.47]);
      const flank = createBlock(size * 0.06, size * 0.19, size);
      addPart(crate, flank, cel(board), [side * size * 0.47, y, 0]);
    }
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const post = createBlock(size * 0.15, size * 1.03, size * 0.15);
      addPart(crate, post, cel(frame), [
        x * size * 0.46,
        middle,
        z * size * 0.46,
      ]);
    }
  }
  const brace = createBlock(size * 1.12, size * 0.13, size * 0.05);
  const diagonal = addPart(crate, brace, cel(frame), [0, middle, size * 0.51]);
  diagonal.rotation.z = isLight ? 0.72 : -0.72;
  // Full to the top. Nobody asked with what.
  const color = isLight ? "#e8622a" : "#8a5aa8";
  for (let fruit = 0; fruit < 9; fruit++) {
    const ball = createBall(size * 0.17, 12, 8);
    addPart(crate, ball, cel(color), [
      ((fruit % 3) - 1) * size * 0.29,
      size * (0.98 + (fruit === 4 ? 0.12 : 0)),
      (Math.floor(fruit / 3) - 1) * size * 0.29,
    ]);
  }
  const hemp = cel("#d9b36c");
  for (const x of [-1, 1]) {
    const line = createCylinder(0.03, 0.03, 0.68, 6);
    const part = addPart(crate, line, hemp, [
      x * size * 0.23,
      size + 0.2,
      size * 0.05,
    ]);
    part.rotation.z = x * 0.86;
  }
  const hook = createCylinder(0.08, 0.08, 0.16, 10);
  addPart(crate, hook, cel(palette.iron), [0, size + 0.42, 0.04]);
}
