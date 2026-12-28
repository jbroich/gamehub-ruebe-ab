import type { Bone } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";
import { crateSize, crateZ, hookRestY, stageY } from "./measures.ts";

const half = crateSize / 2;
/** Everything that flies off when a crate is opened. */
const boardCount = 6;
const gravity = 11;

/** How a crate looks at one moment. */
export interface CrateState {
  /** Above the stage, in meters. */
  readonly height: number;
  /** Since the front was torn off. Missing while it is still on. */
  readonly secondsOpen?: number | undefined;
  /** Of the hook above the crate. */
  readonly hookHeight: number;
  readonly sway: number;
  /** How bright it shines out of the crack, from 0 to 1. */
  readonly shine?: number;
}

/** The crate that is for sale, on a hook that knows no brakes. */
export class SaleCrate {
  readonly #body: Bone;
  readonly #boards: readonly Bone[];
  readonly #hook: Bone;
  readonly #crack: Bone;

  constructor(pieces: Pieces) {
    this.#body = pieces.add(buildBody);
    this.#boards = Array.from({ length: boardCount }, (_, index) =>
      pieces.add((board) => buildBoard(board, index)),
    );
    this.#hook = pieces.add(buildHook);
    this.#crack = pieces.add(buildCrack);
  }

  show(state: CrateState | undefined, hookOnly = hookRestY): void {
    this.#hook.position.set(0, state?.hookHeight ?? hookOnly, crateZ);
    this.#hook.scale.setScalar(1);
    if (!state) {
      for (const joint of [this.#body, this.#crack, ...this.#boards]) {
        hidePiece(joint);
      }
      return;
    }
    this.#body.position.set(0, stageY + state.height, crateZ);
    this.#body.rotation.set(0, 0, state.sway);
    this.#body.scale.setScalar(1);
    this.#boards.forEach((board, index) => {
      placeBoard(board, index, state);
    });
    const { shine = 0, secondsOpen } = state;
    if (shine === 0 || secondsOpen !== undefined) return hidePiece(this.#crack);
    const crackY = stageY + state.height + half;
    this.#crack.position.set(0, crackY, crateZ + half + 0.05);
    this.#crack.rotation.set(0, 0, state.sway);
    this.#crack.scale.set(shine, shine, 1);
  }
}

/** Fixed at first, then in every direction, but never into a face. */
function placeBoard(
  board: Bone,
  index: number,
  { height, secondsOpen, sway }: CrateState,
): void {
  const row = index - (boardCount - 1) / 2;
  const boardY = half + row * (crateSize / boardCount);
  const seconds = secondsOpen ?? 0;
  if (seconds > 1) return hidePiece(board);
  const side = index % 2 ? 1 : -1;
  const y =
    stageY +
    height +
    boardY +
    (1.2 + 0.4 * index) * seconds -
    (gravity / 2) * seconds ** 2;
  // Whatever hits the stage is swept away at once, or it would fly into a neck.
  if (y < stageY + 0.04) return hidePiece(board);
  board.scale.setScalar(1);
  board.position.set(
    side * (1.6 + 0.35 * index) * seconds,
    y,
    crateZ + half + (0.5 + 0.12 * index) * seconds,
  );
  board.rotation.set(
    -4 * seconds,
    side * 3 * seconds,
    sway + side * (3 + index) * seconds,
  );
}

/** Without the front, so that everybody sees how empty it is afterwards. */
function buildBody(crate: Thing): void {
  const wood = cel(palette.plank);
  const dark = cel("#3a2416");
  addPart(crate, createBlock(crateSize, 0.08, crateSize), wood, [0, 0.04, 0]);
  const back = createBlock(crateSize * 0.98, crateSize, 0.06);
  addPart(crate, back, dark, [0, half, -half + 0.05]);
  for (const side of [-1, 1]) {
    const inner = createBlock(0.05, crateSize * 0.98, crateSize * 0.94);
    addPart(crate, inner, dark, [side * (half - 0.05), half, 0]);
    for (const row of [-1, 0, 1]) {
      const plank = createBlock(0.06, crateSize * 0.27, crateSize);
      const place = [side * half, half + row * crateSize * 0.34, 0] as const;
      addPart(crate, plank, cel("#a9743c"), place);
    }
    for (const z of [-1, 1]) {
      const post = createBox(0.13, crateSize + 0.05, 0.13, 0.015);
      addPart(crate, post, cel(palette.darkPlank), [
        side * (half - 0.03),
        half,
        z * (half - 0.03),
      ]);
    }
  }
}

function buildBoard(board: Thing, index: number): void {
  const height = (crateSize / boardCount) * 0.88;
  const color = index % 3 === 1 ? palette.palePlank : palette.plank;
  const plank = createBlock(crateSize * 1.02, height, 0.06);
  addPart(board, plank, cel(color));
  for (const side of [-1, 1]) {
    const nail = createBlock(0.045, 0.045, 0.012);
    addDecal(board, nail, flat(palette.iron), [side * half * 0.87, 0, 0.034]);
  }
}

/** Everybody sees something else in there. All that the scene shows is light. */
function buildCrack(crack: Thing): void {
  const shape: [number, number][] = [
    [-0.47, 0.1],
    [-0.27, -0.03],
    [-0.14, 0.05],
    [0.04, -0.13],
    [0.17, -0.02],
    [0.47, -0.12],
    [0.22, 0.09],
    [0.07, -0.01],
    [-0.1, 0.17],
    [-0.24, 0.07],
  ];
  const grown = shape.map(([x, y]) => [x * 1.12, y * 1.45] as const);
  addPart(crack, createCutout(grown), flat(palette.ink));
  addPart(crack, createCutout(shape), flat(palette.acid), [0, 0, 0.012]);
}

/** The chain above it is long enough for every height. */
function buildHook(hook: Thing): void {
  const iron = cel(palette.slate);
  const chain = cel("#8a969a");
  for (let link = 0; link < 34; link++) {
    const ring = createRing(0.062, 0.02, 6, 10);
    const part = addPart(hook, ring, chain, [0, 0.42 + link * 0.13, 0]);
    part.rotation.y = link % 2 ? Math.PI / 2 : 0;
    part.scale.y = 1.35;
  }
  addPart(
    hook,
    createBox(0.34, 0.26, 0.2, 0.04),
    cel(palette.acid),
    [0, 0.26, 0],
  );
  addPart(hook, createCylinder(0.045, 0.045, 0.16, 10), iron, [0, 0.1, 0]);
  const claw = createRing(0.11, 0.035, 8, 18);
  addPart(hook, claw, iron, [0, -0.02, 0]);
}
