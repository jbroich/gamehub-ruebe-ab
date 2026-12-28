import type { Bone } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCapsule,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { ringBackZ, yardY } from "./measures.ts";

interface Fan {
  readonly joint: Bone;
  readonly place: readonly [x: number, y: number, z: number];
  /** Nobody cheers in step with the others. */
  readonly rhythm: number;
  readonly size: number;
}

/** For so long after a blow, everybody loses control. */
const excitedSeconds = 1.1;

/**
 * Whoever has nothing better to do at night stands behind the ropes. In muted
 * colors, because the two in the ring are what it is about.
 */
export class Crowd {
  readonly #fans: readonly Fan[];

  constructor(pieces: Pieces) {
    const random = createRandom(21);
    const rows = [
      { z: ringBackZ - 0.75, y: yardY + 0.12, count: 8, width: 7.4 },
      { z: ringBackZ - 1.65, y: yardY + 0.72, count: 9, width: 9 },
      { z: ringBackZ - 2.6, y: yardY + 1.32, count: 8, width: 9.4 },
    ];
    this.#fans = rows.flatMap(({ z, y, count, width }, row) =>
      Array.from({ length: count }, (_, seat) => {
        const build = fans[(seat * 3 + row * 2) % fans.length];
        if (!build) throw new Error("Nobody came");
        const x = ((seat + 0.5) / count - 0.5) * width;
        return {
          joint: pieces.add(build),
          place: [x + random.between(-0.14, 0.14), y, z] as const,
          rhythm: random.between(0, 6.28),
          size: random.between(0.92, 1.18),
        };
      }),
    );
  }

  /** @param excitement See `excitementOf`. */
  show(time: number, excitement: number, isCalm: boolean): void {
    for (const { joint, place, rhythm, size } of this.#fans) {
      const pace = 2.2 + 7 * Math.min(1, excitement * 3);
      const beat = isCalm ? 0 : Math.sin(time * pace + rhythm);
      const jump = isCalm ? 0 : excitement * Math.abs(beat) * 0.42;
      joint.position.set(place[0], place[1] + jump + 0.015 * beat, place[2]);
      joint.rotation.z = beat * (0.04 + 0.1 * excitement);
      joint.scale.setScalar(size);
    }
  }
}

/** From 1, somebody was just hit, to 0, everybody has calmed down. */
export function excitementOf(secondsSinceBlow: number): number {
  if (secondsSinceBlow < 0) return 0;
  return Math.max(0, 1 - secondsSinceBlow / excitedSeconds);
}

const fans: readonly ((fan: Thing) => void)[] = [
  buildPotato,
  buildCarrot,
  buildTomato,
  buildTurnip,
  buildGarlic,
];

function buildPotato(fan: Thing): void {
  const body = addPart(
    fan,
    createBall(0.33, 18, 14),
    cel("#8d6a43"),
    [0, 0.4, 0],
  );
  body.scale.set(1, 1.24, 0.9);
  for (const [x, y] of [
    [-0.17, 0.2],
    [0.2, 0.68],
    [0.05, 0.14],
  ] as const) {
    addDecal(fan, createDisc(0.03, 8), flat("#5f4329"), [x, y, 0.3]);
  }
  addArms(fan, "#8d6a43", 0.42, true);
  addFace(fan, 0.5, 0.31, 1);
}

function buildCarrot(fan: Thing): void {
  const body = addPart(
    fan,
    createCone(0.27, 1.05, 18),
    cel("#b9622a"),
    [0, 0.38, 0],
  );
  body.rotation.x = Math.PI;
  addLeaves(fan, 0.92, "#48702f");
  addArms(fan, "#b9622a", 0.6, false);
  addFace(fan, 0.72, 0.25, 0.85);
}

function buildTomato(fan: Thing): void {
  const body = addPart(
    fan,
    createBall(0.36, 18, 14),
    cel("#a0342a"),
    [0, 0.38, 0],
  );
  body.scale.y = 0.9;
  addLeaves(fan, 0.68, "#3f6428");
  addArms(fan, "#a0342a", 0.4, true);
  addFace(fan, 0.42, 0.37, 1);
}

function buildTurnip(fan: Thing): void {
  addPart(fan, createBall(0.32, 18, 14), cel("#c4b7a6"), [0, 0.36, 0]);
  const cap = addPart(
    fan,
    createBall(0.33, 18, 14),
    cel("#7b466f"),
    [0, 0.47, -0.02],
  );
  cap.scale.y = 0.72;
  addLeaves(fan, 0.7, "#5b7d33");
  addFace(fan, 0.42, 0.34, 0.95);
}

function buildGarlic(fan: Thing): void {
  const body = addPart(
    fan,
    createBall(0.32, 14, 12),
    cel("#b9b29c"),
    [0, 0.34, 0],
  );
  body.scale.y = 0.95;
  addPart(
    fan,
    createCylinder(0.05, 0.14, 0.34, 12),
    cel("#a39c86"),
    [0, 0.74, 0],
  );
  addArms(fan, "#b9b29c", 0.38, false);
  addFace(fan, 0.4, 0.33, 0.95);
}

function addLeaves(fan: Thing, y: number, color: string): void {
  for (const angle of [-0.7, 0, 0.65]) {
    const leaf = createCone(0.07, 0.36, 6);
    const part = addPart(fan, leaf, cel(color), [
      Math.sin(angle) * 0.13,
      y + Math.cos(angle) * 0.13,
      0,
    ]);
    part.rotation.z = -angle;
  }
}

/** Fists in the air, or at least one of them. */
function addArms(
  fan: Thing,
  color: string,
  y: number,
  areBothUp: boolean,
): void {
  for (const side of areBothUp ? [-1, 1] : [1]) {
    const arm = createCapsule(0.045, 0.3, 8);
    const part = addPart(fan, arm, cel(color), [side * 0.42, y + 0.18, 0.02]);
    part.rotation.z = side * -0.5;
    addPart(fan, createBall(0.09, 10, 8), cel(color), [
      side * 0.52,
      y + 0.4,
      0.03,
    ]);
  }
}

/** Small eyes under heavy brows, like everybody around here. */
function addFace(fan: Thing, y: number, z: number, size: number): void {
  for (const side of [-1, 1]) {
    const eye = createDisc(0.062 * size, 12);
    addDecal(fan, eye, flat("#d9cfae"), [side * 0.095 * size, y, z + 0.012]);
    addDecal(fan, createDisc(0.024 * size, 8), flat(palette.ink), [
      side * 0.08 * size,
      y - 0.008,
      z + 0.02,
    ]);
    const brow = createBlock(0.17 * size, 0.045 * size, 0.012);
    const part = addDecal(fan, brow, flat(palette.ink), [
      side * 0.1 * size,
      y + 0.062 * size,
      z + 0.028,
    ]);
    part.rotation.z = side * 0.36;
  }
  const mouth: FlatPoint[] = [
    [-0.12, 0.02],
    [0.12, 0.03],
    [0.07, -0.09],
    [-0.06, -0.08],
  ];
  const shape = createCutout(mouth.map(([x, y]) => [x * size, y * size]));
  addDecal(fan, shape, flat(palette.ink), [0, y - 0.13 * size, z + 0.01]);
  const tooth = createBlock(0.045 * size, 0.04 * size, 0.01);
  addDecal(fan, tooth, flat("#d9cfae"), [
    0.03 * size,
    y - 0.125 * size,
    z + 0.02,
  ]);
}
