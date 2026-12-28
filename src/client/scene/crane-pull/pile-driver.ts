import { type Bone, type Object3D } from "three";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Hammer } from "../../minigames/crane-pull/hammer.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { anvilY, beamY, hammerLift, hammerZ } from "./measures.ts";

const railX = 0.62;
const headHeight = 1.15;
const flashSeconds = 0.26;
const sparkCount = 12;
const signY = 4.5;

/** Stands in the middle, and nothing else in the picture beats so evenly. */
export function buildDriverFrame(quay: Object3D): void {
  const frame = addThing(quay, [0, 0, hammerZ]);
  const iron = cel("#4a4354");
  const dark = cel(palette.iron);
  for (const side of [-1, 1]) {
    const rail = createBox(0.17, beamY - 0.2, 0.24, 0.02);
    addPart(frame, rail, iron, [side * railX, (beamY - 0.2) / 2, 0]);
    const strut = createBox(0.14, 3.4, 0.14, 0.02);
    const part = addPart(frame, strut, dark, [side * 0.7, 1.55, -0.72]);
    part.rotation.x = 0.42;
  }
  for (const height of [1.8, 2.9, 4]) {
    const rung = createBox(2 * railX, 0.12, 0.1, 0.02);
    addPart(frame, rung, dark, [0, height, -0.14]);
  }
  const base = createBox(2, 0.3, 1.7, 0.05);
  addPart(frame, base, cel(palette.rust), [0, 0.15, 0]);
  // What it drives into the ground, and never gets any further with.
  const pile = createCylinder(0.34, 0.34, 0.5, 20);
  addPart(frame, pile, cel("#7d5226"), [0, 0.46, 0]);
  addPart(frame, createCylinder(0.42, 0.42, 0.1, 20), cel(palette.steel), [
    0,
    anvilY - 0.05,
    0,
  ]);
}

/** The hammer, its lamp and everything that flies off when it hits. */
export class PileDriver {
  readonly #head: Bone;
  readonly #go: Bone;
  readonly #stop: Bone;
  readonly #flash: Bone;
  readonly #sparks: readonly Bone[];
  readonly #chain: Bone;

  constructor(pieces: Pieces) {
    this.#head = pieces.add(buildHead);
    this.#go = pieces.add(buildGoSign);
    this.#stop = pieces.add(buildStopSign);
    this.#flash = pieces.add(buildFlash);
    this.#sparks = Array.from({ length: sparkCount }, () =>
      pieces.add((spark) => {
        const color = flat(palette.acid);
        addPart(spark, createBlock(0.3, 0.07, 0.05), color);
      }),
    );
    this.#chain = pieces.add((chain) => {
      const steel = cel(palette.steel);
      addPart(chain, createBlock(0.09, 1, 0.09), steel, [0, 0.5, 0]);
    });
    for (const sign of [this.#go, this.#stop]) {
      sign.position.set(0, signY, hammerZ + 0.45);
    }
    this.#flash.position.set(0, anvilY + 0.05, hammerZ + 0.5);
  }

  show(
    { height, isStuck, sinceBlow }: Hammer,
    time: number,
    isCalm: boolean,
  ): void {
    const tremble = isStuck && !isCalm ? 0.03 * Math.sin(time * 70) : 0;
    const y = anvilY + height * hammerLift;
    this.#head.position.set(tremble, y, hammerZ + 0.02);
    this.#head.rotation.z = tremble * 0.8;
    this.#chain.position.set(0, y + headHeight, hammerZ);
    this.#chain.scale.set(1, Math.max(0.01, beamY - y - headHeight), 1);

    hidePiece(isStuck ? this.#go : this.#stop);
    const pulse = isCalm ? 0 : 0.07 * Math.sin(time * (isStuck ? 22 : 0));
    (isStuck ? this.#stop : this.#go).scale.setScalar(1 + pulse);

    const seconds = sinceBlow / stepsPerSecond;
    const share = seconds / flashSeconds;
    if (share >= 1) {
      hidePiece(this.#flash);
      for (const spark of this.#sparks) hidePiece(spark);
      return;
    }
    this.#flash.scale.setScalar(0.75 + 0.55 * Math.sqrt(share));
    this.#sparks.forEach((spark, index) => {
      const angle = (index / (sparkCount - 1)) * Math.PI;
      const reach = 0.55 + 1.5 * Math.sqrt(share) * (index % 2 ? 1 : 0.75);
      spark.position.set(
        Math.cos(angle) * reach,
        anvilY + 0.1 + Math.sin(angle) * reach * 0.7 - share * share * 0.4,
        hammerZ + 0.75,
      );
      spark.rotation.z = angle;
      spark.scale.setScalar(1 - share);
    });
  }
}

function buildHead(head: Thing): void {
  const iron = cel("#6b7780");
  const block = createBox(1.02, 0.86, 0.72, 0.05);
  addPart(head, block, iron, [0, 0.62, 0]);
  addPart(
    head,
    createCylinder(0.3, 0.36, 0.22, 20),
    cel(palette.iron),
    [0, 0.11, 0],
  );
  const drawing = createHazardStripes(0.98, 0.26, 7);
  const band = createBlock(1.04, 0.26, 0.02);
  const paint = cel("#ffffff", { drawing });
  addPart(head, band, paint, [0, 0.36, 0.37]);
  for (const x of [-0.36, 0.36]) {
    for (const y of [0.6, 0.94]) {
      addPart(head, createBall(0.055, 10, 8), cel(palette.bone), [x, y, 0.37]);
    }
  }
  const eye = createBox(0.34, 0.16, 0.3, 0.04);
  addPart(head, eye, cel(palette.iron), [0, 1.08, 0]);
}

function discOf(radius: number, corners: number): FlatPoint[] {
  return Array.from({ length: corners }, (_, corner) => {
    const angle = ((corner + 0.5) / corners) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
  });
}

/** An arrow down: the next blow comes. */
function buildGoSign(sign: Thing): void {
  addPart(sign, createCutout(discOf(0.56, 20)), flat(palette.ink));
  const face = createCutout(discOf(0.46, 20));
  addDecal(sign, face, flat(palette.acid), [0, 0, 0.012]);
  const arrow = createCutout([
    [0, -0.32],
    [0.3, 0],
    [0.12, 0],
    [0.12, 0.3],
    [-0.12, 0.3],
    [-0.12, 0],
    [-0.3, 0],
  ]);
  addDecal(sign, arrow, flat(palette.ink), [0, 0, 0.024]);
}

/** Another shape, not only another color: it is stuck. */
function buildStopSign(sign: Thing): void {
  addPart(sign, createCutout(discOf(0.74, 8)), flat(palette.bone));
  const face = createCutout(discOf(0.63, 8));
  addDecal(sign, face, flat(palette.red), [0, 0, 0.012]);
  const bar = [
    [-0.42, -0.1],
    [0.42, -0.1],
    [0.42, 0.1],
    [-0.42, 0.1],
  ] as const;
  for (const turn of [-1, 1]) {
    const part = addDecal(
      sign,
      createCutout(bar),
      flat(palette.bone),
      [0, 0, 0.024],
    );
    part.rotation.z = (turn * Math.PI) / 4;
  }
}

function buildFlash(flash: Thing): void {
  const star = (outer: number, inner: number): FlatPoint[] =>
    Array.from({ length: 22 }, (_, corner) => {
      const angle = (corner / 22) * Math.PI * 2;
      const tip = corner % 4 === 0 ? outer : outer * 0.72;
      const reach = corner % 2 ? inner : tip;
      return [Math.cos(angle) * reach, Math.sin(angle) * reach * 0.75] as const;
    });
  addPart(flash, createCutout(star(1.25, 0.62)), flat(palette.acid));
  const core = createCutout(star(0.8, 0.42));
  addDecal(flash, core, flat(palette.lampCore), [0, 0, 0.012]);
}
