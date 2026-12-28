import { type Bone, MathUtils } from "three";
import {
  type Ballast,
  getaway,
  type Roadblock,
} from "../../../shared/minigames/getaway.ts";
import { goods } from "../../../shared/minigames/track.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { buildBarrel, buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";

/** So long something flies that a van has driven through. */
const flightSeconds = 1.1;
/** So long ballast is in the air, in steps, and how high it begins. */
const airSteps = 11;
const throwHeight = 1.5;
const visibleWay = 105;

/** Everything on the road, exactly where the rules say it is. */
export class Obstacles {
  readonly #blocks: readonly { plan: Roadblock; joint: Bone; age: number }[];
  readonly #ballast: Record<Ballast["kind"], readonly Bone[]>;

  constructor(pieces: Pieces, blocks: readonly Roadblock[]) {
    this.#blocks = blocks.map((plan) => ({
      plan,
      joint: pieces.add((piece) =>
        plan.kind === "BARRIER"
          ? buildBarrier(piece)
          : buildCar(piece, plan.id),
      ),
      age: 0,
    }));
    const createPool = (build: (piece: Thing) => void) =>
      Array.from({ length: getaway.ballast.stock }, () => pieces.add(build));
    this.#ballast = {
      CRATE: createPool(buildCrate),
      BARREL: createPool(buildBarrel),
    };
  }

  /**
   * @param standing What nobody has driven through yet.
   * @param cameraZ Whatever is too far away or behind is not drawn.
   * @returns whatever was hit just now.
   */
  showBlocks(
    standing: readonly Roadblock[],
    cameraZ: number,
    seconds: number,
  ): Roadblock[] {
    const ids = new Set(standing.map(({ id }) => id));
    const hit: Roadblock[] = [];
    for (const block of this.#blocks) {
      const { plan, joint } = block;
      const { id, x, z } = plan;
      if (ids.has(id)) block.age = 0;
      else {
        // Whoever opens the page later has not seen it fly.
        const isClose = Math.abs(z - cameraZ) < 40;
        if (block.age === 0 && seconds > 0 && isClose) hit.push(plan);
        block.age += Math.max(seconds, isClose ? 0 : flightSeconds);
      }
      const { age } = block;
      const isVisible = cameraZ - z < visibleWay && z < cameraZ;
      if (!isVisible || age > flightSeconds) {
        hidePiece(joint);
        continue;
      }
      const side = x < 0 ? -1 : 1;
      const share = age / flightSeconds;
      joint.scale.setScalar(Math.min(1, (1 - share) * 5));
      joint.position.set(
        x + side * age * 7,
        Math.max(0, 7.5 * age - 9 * age * age),
        z - age * 9,
      );
      joint.rotation.set(age * 5, age * side * 7, age * side * 6);
    }
    return hit;
  }

  showBallast(items: readonly Ballast[]): void {
    const used = { CRATE: 0, BARREL: 0 };
    const { half } = getaway.ballast;
    for (const { kind, x, z, age } of items) {
      const joint = this.#ballast[kind][used[kind]++];
      if (!joint) continue;
      const share = MathUtils.clamp(age / airSteps, 0, 1);
      const falling = throwHeight * (1 - share * share);
      const isBarrel = kind === "BARREL";
      const middle = isBarrel ? goods.barrel.halfDepth : half * 0.72;
      joint.position.set(x, middle + falling, z);
      const size = (half / goods.crate.halfWidth) * 1.1;
      joint.scale.setScalar(size);
      const spin = share < 1 ? age * 0.32 : 0;
      joint.rotation.set(spin, isBarrel ? Math.PI / 2 : age * 0.02, 0);
      if (isBarrel) joint.rotation.x = -age * 0.2;
    }
    for (const kind of ["CRATE", "BARREL"] as const) {
      this.#ballast[kind].forEach((joint, index) => {
        if (index >= used[kind]) hidePiece(joint);
      });
    }
  }
}

const barrierStripes = createHazardStripes(2.5, 0.34, 9);

/** Somebody has been repairing this road for eleven years. */
function buildBarrier(barrier: Thing): void {
  for (const y of [0.42, 0.88]) {
    addPart(barrier, createBox(2.6, 0.38, 0.1, 0.02), cel(palette.bone), [
      0,
      y,
      0,
    ]);
    for (const side of [-1, 1]) {
      const board = createPanel(2.5, 0.34);
      const paint = cel("#ffffff", { drawing: barrierStripes });
      const face = addDecal(barrier, board, paint, [0, y, side * 0.056]);
      if (side < 0) face.rotation.y = Math.PI;
    }
  }
  for (const side of [-1, 1]) {
    const leg = createBox(0.12, 1.1, 0.12, 0.02);
    addPart(barrier, leg, cel(palette.iron), [side * 1.05, 0.55, 0]);
    addPart(barrier, createBox(0.3, 0.12, 0.6, 0.03), cel(palette.rubber), [
      side * 1.05,
      0.06,
      0,
    ]);
    addPart(barrier, createBall(0.12, 12, 8), flat(palette.fire), [
      side * 1.05,
      1.2,
      0,
    ]);
  }
}

const carColors = ["#c9402a", "#2f7f92", "#8a9a3c", "#8a5aa8"] as const;

/** Parked where nobody should ever park. */
function buildCar(car: Thing, id: number): void {
  const paint = cel(carColors[id % carColors.length] ?? carColors[0]);
  const { rubber } = palette;
  addPart(car, createBox(1.8, 0.55, 3.8, 0.14), paint, [0, 0.55, 0]);
  addPart(car, createBox(1.5, 0.55, 1.9, 0.16), paint, [0, 1.05, 0.1]);
  const glass = cel(palette.navy);
  for (const z of [-0.87, 1.07]) {
    addPart(car, createBox(1.32, 0.38, 0.05, 0.02), glass, [0, 1.08, z]);
  }
  for (const side of [-1, 1]) {
    addPart(car, createBox(0.05, 0.36, 1.5, 0.02), glass, [
      side * 0.75,
      1.08,
      0.1,
    ]);
    for (const z of [-1.2, 1.2]) {
      const tire = createCylinder(0.32, 0.32, 0.22, 18);
      addPart(car, tire, cel(rubber), [side * 0.82, 0.32, z]).rotation.z =
        Math.PI / 2;
    }
    const light = createBox(0.34, 0.16, 0.06, 0.02);
    addPart(car, light, flat("#ff4a2a"), [side * 0.62, 0.66, 1.9]);
  }
  addPart(
    car,
    createBox(1.84, 0.16, 0.12, 0.03),
    cel(palette.steel),
    [0, 0.36, 1.9],
  );
  // The ticket has been there for a while.
  const ticket = addDecal(
    car,
    createPanel(0.24, 0.3),
    flat(palette.acid),
    [0.3, 1.1, 1.1],
  );
  ticket.rotation.z = 0.2;
}
