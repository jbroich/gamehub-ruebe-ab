import type { Bone } from "three";
import { type Seat } from "../../../shared/minigames/balance.ts";
import {
  crateSizes,
  type CrateKind,
} from "../../../shared/minigames/crate-tower.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createDisc,
} from "../shapes/geometries.ts";
import { crateDepth } from "./measures.ts";

const kinds = ["FLAT", "USUAL", "TALL"] as const;

/** Crates of all kinds that can be put anywhere, exactly as large as the rules say. */
export class Crates {
  readonly #pools: Readonly<Record<CrateKind, readonly Bone[]>>;
  readonly #used: Record<CrateKind, number> = { FLAT: 0, USUAL: 0, TALL: 0 };

  /** @param count How many there are of each kind. */
  constructor(pieces: Pieces, count: number) {
    const createPool = (kind: CrateKind) =>
      Array.from({ length: count }, () => pieces.add(builders[kind]));
    this.#pools = {
      FLAT: createPool("FLAT"),
      USUAL: createPool("USUAL"),
      TALL: createPool("TALL"),
    };
  }

  /** Everything has to be shown again for every frame. */
  begin(): void {
    for (const kind of kinds) this.#used[kind] = 0;
  }

  /** @param z Where the middle of the crate is. */
  show(kind: CrateKind, { x, y, angle }: Seat, z: number): Bone | undefined {
    const joint = this.#pools[kind][this.#used[kind]++];
    if (!joint) return undefined;
    joint.position.set(x, y, z);
    joint.rotation.set(0, 0, -angle);
    joint.scale.setScalar(1);
    return joint;
  }

  finish(): void {
    for (const kind of kinds) {
      for (const joint of this.#pools[kind].slice(this.#used[kind])) {
        hidePiece(joint);
      }
    }
  }
}

interface CrateLook {
  /** On top of each other, on every side. */
  readonly boards: number;
  readonly front: string;
  readonly flank: string;
  readonly post: string;
  /** What shows between the boards. */
  readonly goods: string;
}

/** The origin is in the middle of the bottom. */
function buildCrate(
  crate: Thing,
  kind: CrateKind,
  { boards, front, flank, post, goods }: CrateLook,
): void {
  const { halfWidth, height } = crateSizes[kind];
  const width = 2 * halfWidth;
  const thickness = 0.05;
  const filling = createBlock(width * 0.92, height * 0.86, crateDepth * 0.92);
  addPart(crate, filling, cel(goods), [0, height * 0.45, 0]);
  const pitch = height / boards;
  const boardHeight = pitch * 0.76;
  for (let board = 0; board < boards; board++) {
    const y = (board + 0.5) * pitch;
    for (const side of [-1, 1]) {
      const long = createBlock(width, boardHeight, thickness);
      const z = side * (crateDepth / 2 - thickness / 2);
      addPart(crate, long, cel(front), [0, y, z]);
      const short = createBlock(thickness, boardHeight, crateDepth);
      const x = side * (halfWidth - thickness / 2);
      addPart(crate, short, cel(flank), [x, y, 0]);
    }
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const corner = createBlock(0.12, height, 0.12);
      addPart(crate, corner, cel(post), [
        x * (halfWidth - 0.05),
        height / 2,
        z * (crateDepth / 2 - 0.05),
      ]);
    }
  }
}

function addLid(crate: Thing, kind: CrateKind, color: string): void {
  const { halfWidth, height } = crateSizes[kind];
  for (let board = 0; board < 4; board++) {
    const lid = createBlock(2 * halfWidth, 0.05, crateDepth * 0.225);
    addPart(crate, lid, cel(color), [
      0,
      height - 0.025,
      (board - 1.5) * crateDepth * 0.255,
    ]);
  }
}

/** In front of the boards and the posts. */
const labelZ = crateDepth / 2 + 0.014;

/** Heads of lettuce below the rim, so that the next crate still fits on top. */
function buildFlat(crate: Thing): void {
  buildCrate(crate, "FLAT", {
    boards: 2,
    front: palette.palePlank,
    flank: "#b37c40",
    post: palette.darkPlank,
    goods: palette.darkLeaf,
  });
  const { halfWidth, height } = crateSizes.FLAT;
  const lettuce = createBall(0.24, 7, 4);
  for (let head = 0; head < 6; head++) {
    const color = head % 2 ? palette.leaf : "#86b545";
    const x = ((head % 3) - 1) * halfWidth * 0.6;
    const place = [x, height - 0.13, head < 3 ? 0.22 : -0.22] as const;
    addPart(crate, lettuce, cel(color), place).scale.y = 0.5;
  }
}

/** With a label, so that nobody has to look into it. */
function buildUsual(crate: Thing): void {
  buildCrate(crate, "USUAL", {
    boards: 3,
    front: palette.plank,
    flank: palette.darkPlank,
    post: "#8f5c2c",
    goods: palette.oldWood,
  });
  addLid(crate, "USUAL", palette.palePlank);
  const paper = createBlock(0.4, 0.3, 0.02);
  addPart(crate, paper, cel(palette.bone), [0, 0.25, labelZ]);
  const tomato = createDisc(0.095, 14);
  const front = labelZ + 0.012;
  addDecal(crate, tomato, flat(palette.red), [0, 0.235, front]);
  const stalk = createCutout([
    [-0.08, 0.05],
    [0, 0.02],
    [0.08, 0.05],
    [0.02, 0.07],
    [0, 0.12],
    [-0.02, 0.07],
  ]);
  addDecal(crate, stalk, flat(palette.darkLeaf), [0, 0.27, front + 0.004]);
}

/** Red, because it wants to be treated with care, and says so. */
function buildTall(crate: Thing): void {
  buildCrate(crate, "TALL", {
    boards: 4,
    front: palette.rust,
    flank: palette.darkRust,
    post: "#7d2016",
    goods: "#4a1512",
  });
  addLid(crate, "TALL", "#d9563c");
  const arrow = createCutout([
    [-0.045, -0.17],
    [0.045, -0.17],
    [0.045, 0.03],
    [0.12, 0.03],
    [0, 0.19],
    [-0.12, 0.03],
    [-0.045, 0.03],
  ]);
  for (const side of [-1, 1]) {
    const place = [side * 0.15, 0.4, labelZ - 0.01] as const;
    addDecal(crate, arrow, flat(palette.bone), place);
  }
}

const builders: Readonly<Record<CrateKind, (crate: Thing) => void>> = {
  FLAT: buildFlat,
  USUAL: buildUsual,
  TALL: buildTall,
};
