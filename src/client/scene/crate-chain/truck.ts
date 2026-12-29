import type { Bone } from "three";
import {
  type Chains,
  crateChain as rules,
  type GoodsKind,
} from "../../../shared/minigames/crate-chain.ts";
import { addWheel } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createBall, createBox, createPanel } from "../shapes/geometries.ts";
import { type GoodsStock, goodsReach } from "./goods.ts";

const bed = {
  length: 2.7,
  depth: 1.5,
  height: rules.truckHeight - 0.25,
} as const;
const columns = 4;
const rows = 2;
/** Like the scarves of the teams. */
const colors = [palette.blue, palette.rust] as const;

/** An open truck, so that everybody sees how full it is. */
export class Truck {
  readonly #joint: Bone;
  readonly #team: 0 | 1;
  readonly #chains: Chains;
  /** How much the springs still move after something landed, from 1 to 0. */
  #jolt = 0;
  #count = 0;

  constructor(pieces: Pieces, chains: Chains, team: 0 | 1) {
    this.#team = team;
    this.#chains = chains;
    this.#joint = pieces.add((truck) => buildTruck(truck, colors[team]));
  }

  /**
   * @param load What lies on it.
   * @param options.gone For how many seconds it has been driving off.
   */
  show(
    stock: GoodsStock,
    load: readonly GoodsKind[],
    { gone, seconds }: { gone: number; seconds: number },
  ): void {
    if (load.length > this.#count) this.#jolt = 1;
    this.#count = load.length;
    this.#jolt = Math.max(0, this.#jolt - seconds * 3.2);
    const dip = -0.07 * this.#jolt * Math.sin(this.#jolt * 9) ** 2;
    // Only once somebody has joined, it is clear which one stands in front.
    const end = this.#chains.findEnd(this.#team, this.#chains.length);
    const x = end.x + 1.6 * gone * gone;
    this.#joint.position.set(x, dip, end.z);
    this.#joint.scale.setScalar(1);
    load.forEach((kind, index) => {
      const joint = stock.take(kind);
      if (!joint) return;
      const slot = findSlot(index);
      joint.position.set(
        x + slot.x,
        bed.height + dip + slot.layer * 0.5 + goodsReach[kind],
        end.z + slot.z,
      );
      // Nobody packs them with care, but the same game always looks alike.
      const mess = ((index * 37 + this.#team * 11) % 10) - 5;
      joint.rotation.set(0, mess * (kind === "FISH" ? 0.3 : 0.05), 0);
    });
  }
}

/** From the cab to the back, row by row and layer by layer. */
function findSlot(index: number): { x: number; z: number; layer: number } {
  const perLayer = columns * rows;
  const layer = Math.floor(index / perLayer);
  const inLayer = index % perLayer;
  const column = Math.floor(inLayer / rows);
  return {
    x: (columns / 2 - 0.5 - column) * 0.62 + (layer % 2) * 0.08,
    z: ((inLayer % rows) - 0.5) * 0.62,
    layer,
  };
}

/** Its bed is around the origin, the cab stands to the right of it. */
function buildTruck(truck: Thing, color: string): void {
  const { length, depth, height } = bed;
  const paint = cel(color);
  const iron = cel(palette.iron);
  const chassis = createBox(length + 1.7, 0.2, depth * 0.7, 0.03);
  addPart(truck, chassis, iron, [0.85, height - 0.24, 0]);
  const floor = createBox(length, 0.12, depth, 0.02);
  addPart(truck, floor, cel(palette.oldWood), [0, height - 0.06, 0]);
  // The board towards the camera is lower, or nobody would see the load.
  for (const { side, board, post } of [
    { side: 1, board: 0.24, post: 0.32 },
    { side: -1, board: 0.44, post: 0.52 },
  ]) {
    const z = side * (depth / 2);
    const shape = createBox(length, board, 0.08, 0.02);
    addPart(truck, shape, paint, [0, height + board / 2, z]);
    for (const share of [-1, -0.33, 0.33, 1]) {
      const x = share * (length / 2 - 0.05);
      const iron = createBox(0.1, post, 0.14, 0.02);
      const place = [x, height + board / 2, z] as const;
      addPart(truck, iron, cel(palette.iron), place);
    }
  }
  const front = createBox(0.09, 0.9, depth, 0.02);
  addPart(truck, front, paint, [length / 2, height + 0.4, 0]);
  const cabX = length / 2 + 0.75;
  const cab = createBox(1.15, 1.45, depth * 0.96, 0.16);
  addPart(truck, cab, paint, [cabX, height + 0.42, 0]);
  const stripe = createBox(1.17, 0.14, depth * 0.97, 0.02);
  addPart(truck, stripe, cel(palette.bone), [cabX, height + 0.12, 0]);
  const glass = cel(palette.navy);
  const windowY = height + 0.72;
  const window = createBox(0.66, 0.5, 0.05, 0.05);
  addPart(truck, window, glass, [cabX + 0.05, windowY, depth * 0.48]);
  const windshield = createBox(0.05, 0.55, depth * 0.76, 0.04);
  addPart(truck, windshield, glass, [cabX + 0.57, windowY, 0]);
  const glint = createPanel(0.08, 0.36);
  const glintPlace = [cabX - 0.05, windowY, depth * 0.48 + 0.03] as const;
  addDecal(truck, glint, flat("#6f98a8"), glintPlace).rotation.z = -0.4;
  for (const z of [-0.5, 0.5]) {
    const lamp = createBall(0.1, 12, 8);
    const place = [cabX + 0.58, height - 0.1, z] as const;
    addDecal(truck, lamp, flat(palette.lampLight), place);
  }
  for (const x of [-0.95, -0.2, cabX]) {
    for (const z of [-0.62, 0.62]) {
      addWheel(
        truck,
        [x, 0.36, z],
        { radius: 0.36, width: 0.24, sides: 26 },
        { radius: 0.15, width: 0.26 },
      );
    }
  }
}
