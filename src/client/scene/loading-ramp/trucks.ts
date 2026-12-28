import { type Bone } from "three";
import {
  type Haul,
  loadingRamp,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { addWheel } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { cloud, Debris } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { cabZ, deckThickness, roadY } from "./measures.ts";

const paints = [
  { body: "#c9402a", dark: "#8f2a1c" },
  { body: "#2f7f92", dark: "#1f5a6c" },
  { body: "#d9a21c", dark: "#a87410" },
] as const;
/** So long before it leaves, a truck is already below its platform. */
const waitingSteps = 26;
/** So long after it has brought one, it still stands there. */
const unloadingSteps = 16;
/** With the truck so far away, somebody still lands on its roof. */
const largestRoofOffset = 1;
/** Further away than this, nobody sees it. */
const outOfSight = 13;

interface Truck {
  readonly body: Bone;
  readonly beacon: Bone;
}

/** Where a truck is during a step, in front of the place of its platform. */
export function findTruckOffset(haul: Haul, step: number): number {
  const isComing = step < haul.step;
  const early = haul.kind === "LEAVE" ? waitingSteps : 0;
  const late = haul.kind === "ARRIVE" ? unloadingSteps : 0;
  const steps = isComing ? haul.step - early - step : step - haul.step - late;
  const seconds = Math.max(0, steps) / stepsPerSecond;
  return (loadingRamp.truckAcceleration * seconds ** 2) / 2;
}

/** The truck whose roof is below somebody who falls off the front edge. */
export function findRoof(
  ramp: Ramp,
  x: number,
  step: number,
): Haul | undefined {
  return ramp.details.hauls.findLast(
    (haul) =>
      Math.abs(ramp.findBayX(haul.bay) - x) < loadingRamp.bayWidth / 2 &&
      findTruckOffset(haul, step) < largestRoofOffset,
  );
}

/** They come backwards, and nobody has ever seen a driver get out. */
export class Trucks {
  readonly #trucks: readonly Truck[];
  readonly #fumes: Debris;
  #sinceFumes = 0;

  constructor(pieces: Pieces) {
    // One after the other, and no more than three are ever on their way.
    this.#trucks = paints.map((paint) => ({
      body: pieces.add((piece) => buildTruck(piece, paint)),
      beacon: pieces.add((piece) => {
        const light = flat("#ffb14a");
        addDecal(piece, createBall(0.17, 12, 8), light);
        const burst = createCutout(
          Array.from({ length: 16 }, (_, corner) => {
            const angle = (corner / 16) * 2 * Math.PI;
            const reach = corner % 2 ? 0.24 : 0.46;
            return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
          }),
        );
        addDecal(piece, burst, flat("#ff7a3a"), [0, 0, 0.02]);
      }),
    }));
    this.#fumes = new Debris(pieces, {
      shapes: [cloud(0.22, "#cfc6b4"), cloud(0.17, "#a59d94")],
      count: 16,
      life: 1,
      gravity: -0.8,
      size: [0.5, 1.5],
      lowest: roadY,
    });
  }

  show(ramp: Ramp, step: number, seconds: number, isCalm: boolean): void {
    const { hauls } = ramp.details;
    this.#sinceFumes += seconds;
    const isPuffing = this.#sinceFumes > 0.11 && !isCalm;
    if (isPuffing) this.#sinceFumes = 0;
    this.#trucks.forEach(({ body, beacon }, index) => {
      const latest = hauls.findLastIndex(
        (_, number) => number % this.#trucks.length === index,
      );
      const haul = hauls[latest];
      const offset = haul ? findTruckOffset(haul, step) : Infinity;
      if (!haul || offset > outOfSight) {
        hidePiece(body);
        hidePiece(beacon);
        return;
      }
      const x = ramp.findBayX(haul.bay);
      const isMoving = offset > 0;
      const shake = isCalm ? 0 : 0.014 * Math.sin(step * 2.9);
      body.position.set(x, shake, offset);
      // It rears up a bit, like everything with too much power.
      const isLeaving = isMoving && step > haul.step;
      body.rotation.x = isLeaving ? -0.05 * Math.min(1, offset) : 0;
      body.scale.setScalar(1);
      const isLit = isCalm || Math.floor(step / 4) % 2 === 0;
      beacon.position.set(x, 0.62 + shake, offset + 3.2);
      beacon.scale.setScalar(isLit ? 1 : 0);
      if (!isPuffing || !isMoving) return;
      const place = [x + 0.7, roadY + 0.3, offset + 2.4] as const;
      this.#fumes.burst(place, 1, [0.3, 0.7, isLeaving ? 1.5 : 0], 0.5);
    });
    this.#fumes.advance(seconds);
  }

  /** Where somebody hits the ground. */
  puff(x: number, z: number): void {
    this.#fumes.burst([x, roadY + 0.2, z], 5, [0, 0.8, 0.3], 1.3);
  }
}

function buildTruck(
  truck: Thing,
  { body, dark }: (typeof paints)[number],
): void {
  const chassis = createBlock(1.25, 0.24, 5.4);
  const bedY = -deckThickness - 0.14;
  addPart(truck, chassis, cel(palette.rubber), [0, bedY, 0.2]);
  const depth = cabZ.to - cabZ.from;
  const middle = (cabZ.from + cabZ.to) / 2;
  const cab = addGroup(truck, [0, 0, middle]);
  const lower = createBox(1.92, 0.95, depth, 0.09);
  addPart(cab, lower, cel(body), [0, -0.78, 0]);
  const upper = createBox(1.8, 0.78, depth * 0.8, 0.1);
  addPart(cab, upper, cel(body), [0, 0.02, -0.1]);
  const roof = createBox(1.86, 0.12, depth * 0.86, 0.05);
  addPart(cab, roof, cel(dark), [0, 0.43, -0.1]);
  // Whoever drives looks as if this was their third shift.
  const glass = createPanel(1.52, 0.5);
  const front = depth * 0.4 - 0.1 + 0.012;
  addDecal(cab, glass, flat("#ffd98a"), [0, 0.06, front]);
  const head = createCylinder(0.24, 0.28, 0.42, 14);
  const driver = addPart(cab, head, cel("#a9793f"), [
    -0.36,
    -0.02,
    front - 0.02,
  ]);
  driver.scale.z = 0.12;
  const cap = createBlock(0.6, 0.14, 0.05);
  addPart(cab, cap, cel(palette.navy), [-0.36, 0.2, front + 0.03]);
  for (const eye of [-0.09, 0.09]) {
    const patch = createPanel(0.07, 0.05);
    addDecal(cab, patch, flat(palette.ink), [-0.36 + eye, 0.05, front + 0.045]);
  }
  const wiper = createPanel(0.04, 0.42);
  addDecal(cab, wiper, flat(palette.ink), [
    0.3,
    0.02,
    front + 0.01,
  ]).rotation.z = 0.5;
  buildGrille(cab, depth / 2, dark);
  for (const side of [-1, 1]) {
    const mirror = createBox(0.1, 0.36, 0.2, 0.03);
    const mirrorPlace = [side * 1.06, 0.06, depth * 0.24] as const;
    addPart(cab, mirror, cel(palette.rubber), mirrorPlace);
    const stack = createCylinder(0.09, 0.09, 1.5, 12);
    addPart(cab, stack, cel(palette.steel), [
      side * 0.8,
      -0.05,
      -depth / 2 - 0.1,
    ]);
    for (const [z, radius] of [
      [middle + 0.15, 0.42],
      [-1.3, 0.4],
      [-2.2, 0.4],
    ] as const) {
      const wheel = addGroup(truck, [side * 0.78, roadY + radius, z]);
      wheel.rotation.y = Math.PI / 2;
      const shape = { radius, width: 0.3, sides: 20 };
      addWheel(wheel, [0, 0, 0], shape, { radius: 0.17, width: 0.33 });
    }
  }
}

function buildGrille(
  cab: ReturnType<typeof addGroup>,
  front: number,
  dark: string,
): void {
  const grille = createBox(1.1, 0.5, 0.06, 0.02);
  addPart(cab, grille, cel(dark), [0, -0.66, front + 0.01]);
  for (let bar = 0; bar < 4; bar++) {
    const strip = createPanel(0.98, 0.05);
    addDecal(cab, strip, flat(palette.bone), [
      0,
      -0.48 - bar * 0.12,
      front + 0.045,
    ]);
  }
  const bumper = createBox(1.98, 0.26, 0.2, 0.04);
  addPart(cab, bumper, cel(palette.bone), [0, -1.12, front + 0.06]);
  for (const side of [-1, 1]) {
    const lamp = createCylinder(0.15, 0.15, 0.08, 16);
    const light = flat(palette.lampCore);
    const part = addPart(cab, lamp, light, [side * 0.74, -0.66, front + 0.03]);
    part.rotation.x = Math.PI / 2;
    const beam = flat(palette.lampLight, { isPulledForward: true });
    const pool = createCutout([
      [side * 0.6, 0],
      [side * 0.95, 0],
      [side * 1.15, -1.5],
      [side * 0.4, -1.5],
    ]);
    layDown(addDecal(cab, pool, beam, [0, roadY + 0.03, front + 0.35]));
  }
}
