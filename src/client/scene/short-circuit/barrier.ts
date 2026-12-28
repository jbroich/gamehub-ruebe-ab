import type { Bone, Object3D } from "three";
import { MathUtils } from "three";
import {
  type CircuitRound,
  findSchedule,
  floorHalfWidth,
  roomHalfDepth,
} from "../../../shared/minigames/short-circuit.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createBall, createBox, createCylinder } from "../shapes/geometries.ts";

const height = 0.95;
const pivotZ = -roomHalfDepth - 0.28;
const length = 2 * roomHalfDepth + 0.3;
const openAngle = 1.32;
/** So long, a boom needs up or down. */
const moveSteps = 6;

/** From 0, closed, to 1. Closes in time for the next flash. */
export function openShareAt(
  round: CircuitRound,
  step: number,
  isOff: boolean,
): number {
  const { opensAt, closesAt } = findSchedule(round);
  const opened = (step - opensAt) / moveSteps;
  const closed = isOff ? 0 : (step - closesAt) / moveSteps;
  return (
    MathUtils.smoothstep(opened, 0, 1) - MathUtils.smoothstep(closed, 0, 1)
  );
}

/** Two booms, one in front of each mat, as at every gate of the market. */
export class Barriers {
  readonly #booms: readonly Bone[];

  constructor(room: Object3D, pieces: Pieces) {
    this.#booms = [-1, 1].map((side) => {
      const x = side * floorHalfWidth;
      addPost(room, x);
      const boom = pieces.add((piece) => {
        const stripeCount = 9;
        const stripe = length / stripeCount;
        for (let index = 0; index < stripeCount; index++) {
          const color = index % 2 ? palette.bone : palette.red;
          addPart(piece, createBox(0.13, 0.17, stripe, 0.02), cel(color), [
            0,
            0,
            (index + 0.5) * stripe,
          ]);
        }
        const weight = createBox(0.34, 0.4, 0.4, 0.04);
        addPart(piece, weight, cel(palette.iron), [0, 0, -0.32]);
      });
      boom.position.set(x, height, pivotZ);
      return boom;
    });
  }

  show(openShare: number): void {
    for (const boom of this.#booms) boom.rotation.x = -openAngle * openShare;
  }
}

function addPost(room: Object3D, x: number): void {
  const post = addThing(room, [x, 0, pivotZ]);
  addPart(post, createBox(0.5, height + 0.25, 0.42, 0.05), cel(palette.acid), [
    0,
    (height + 0.25) / 2,
    -0.05,
  ]);
  const foot = createBox(0.66, 0.16, 0.56, 0.03);
  addPart(post, foot, cel(palette.iron), [0, 0.08, -0.05]);
  const socket = createCylinder(0.11, 0.13, 0.1, 14);
  addPart(post, socket, cel(palette.rubber), [0, height + 0.3, -0.05]);
  const lamp = createBall(0.11, 12, 8);
  addDecal(post, lamp, flat("#ff5a2a"), [0, height + 0.4, -0.05]);
}
