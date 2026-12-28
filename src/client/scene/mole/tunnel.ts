import type { Bone, Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  layDown,
  type Position,
  type Thing,
} from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createDisc,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { wallX } from "./measures.ts";

const sectionLength = 3.2;
const sectionCount = 8;
/** The first section is behind the camera, wherever that goes. */
const nearestZ = 9.6;
const earth = "#6b4a34";
const darkEarth = "#4a3226";
const timber = "#a8743c";
/** Higher than the camera, or the beams would sweep across the picture. */
export const frameHeight = 6.6;

/** Behind the last section, there is nothing but night. */
export function buildDarkness(tunnel: Object3D): void {
  const night = createPanel(30, 14);
  addPart(tunnel, night, flat("#1c1420"), [0, 5, -15.5]);
}

/**
 * A tunnel that somebody has dug with a spoon. The gang stays where it is, and
 * the sections go by, one after the other.
 */
export class Tunnel {
  readonly #sections: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#sections = Array.from({ length: sectionCount }, (_, index) =>
      pieces.add((section) => buildSection(section, index)),
    );
  }

  show(distance: number): void {
    const length = sectionCount * sectionLength;
    this.#sections.forEach((joint, index) => {
      const way = (distance + index * sectionLength) % length;
      joint.position.set(0, 0, nearestZ - way);
    });
  }
}

function buildSection(section: Thing, index: number): void {
  const random = createRandom(31 + index);
  const floor = createPanel(2 * wallX + 1, sectionLength + 0.02);
  layDown(addPart(section, floor, cel(earth)));
  for (let stone = 0; stone < 9; stone++) {
    const x = random.between(-wallX, wallX);
    const z = random.between(-1.5, 1.5);
    const shape = createDisc(random.between(0.05, 0.16), 7);
    layDown(addDecal(section, shape, flat(darkEarth), [x, 0.008, z]));
  }
  for (const side of [-1, 1] as const) addWall(section, side, random.between);
  addFrame(section, index);
  // Their shadows would lie on the faces, and nobody could read those anymore.
  section.traverse((part) => {
    part.castShadow = false;
  });
}

function addWall(
  section: Thing,
  side: -1 | 1,
  between: (from: number, to: number) => number,
): void {
  const wall = createBox(1, 7.4, sectionLength + 0.05, 0.05);
  addPart(section, wall, cel(darkEarth), [side * (wallX + 0.5), 3.6, 0]);
  for (let lump = 0; lump < 7; lump++) {
    const ball = createBall(between(0.25, 0.62), 8, 6);
    const z = between(-1.5, 1.5);
    const place = [side * wallX, between(0, 4.4), z] as const;
    const color = lump % 3 === 0 ? "#7f8791" : earth;
    addPart(section, ball, cel(color), place).scale.x = 0.55;
  }
}

/** Three beams, which is all that holds the bank above. */
function addFrame(section: Thing, index: number): void {
  const postX = wallX - 0.5;
  for (const side of [-1, 1] as const) {
    const post = createBlock(0.32, frameHeight, 0.34);
    const place = [side * postX, frameHeight / 2, 0] as const;
    const lean = addPart(section, post, cel(timber), place);
    lean.rotation.z = side * 0.04;
  }
  const lintel = createBlock(2 * wallX, 0.36, 0.4);
  addPart(section, lintel, cel(timber), [0, frameHeight + 0.12, 0]).rotation.z =
    index % 2 ? 0.015 : -0.02;
  const lampX = (index % 2 ? -1 : 1) * (postX - 0.55);
  addLantern(section, [lampX, 3.2, 0.1]);
}

function addLantern(section: Thing, [x, y, z]: Position): void {
  addPart(section, createBlock(0.03, 3.4, 0.03), cel("#241a22"), [
    x,
    y + 1.9,
    z,
  ]);
  addPart(section, createBox(0.3, 0.42, 0.3, 0.04), flat(palette.lampLight), [
    x,
    y,
    z,
  ]);
  for (const height of [-0.24, 0.24]) {
    const lid = createBlock(0.38, 0.09, 0.38);
    addPart(section, lid, cel("#241a22"), [x, y + height, z]);
  }
  const glow = createDisc(1.5, 28);
  const light = flat(palette.lampLight, { opacity: 0.16 });
  layDown(addDecal(section, glow, light, [x, 0.012, z]));
}
