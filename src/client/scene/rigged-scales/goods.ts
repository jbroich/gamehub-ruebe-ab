import type { Bone } from "three";
import {
  findWeight,
  goodsKinds,
  type GoodsKind,
  isFilling,
  countHeld,
  riggedScales as rules,
  type ScalesRound,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCutout,
  createCylinder,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { plateY, scaleX, scaleZ, spoutY, spoutZ } from "./measures.ts";

const falling = 4;
/** On their way from the spout to the plate, in seconds. */
const fallSeconds = 0.3;
const mostFish = 9;
/** What a fish on the plate weighs, as far as anybody can see. */
const visibleFish = 160;
const surface = plateY + 0.05;

const sand = "#e0b25c";
const screw = "#8d98a0";

/** What runs out of the chutes and piles up on the plates. */
export class Goods {
  readonly #heaps: Readonly<Record<GoodsKind, readonly Bone[]>>;
  readonly #streams: Readonly<Record<GoodsKind, readonly (readonly Bone[])[]>>;
  readonly #fish: readonly (readonly Bone[])[];
  readonly #places: readonly number[];

  constructor(pieces: Pieces, places: readonly number[]) {
    this.#places = places;
    const each = (build: (piece: Thing) => void) =>
      places.map(() => pieces.add(build));
    const many = (count: number, build: (piece: Thing) => void) =>
      places.map(() => Array.from({ length: count }, () => pieces.add(build)));
    this.#heaps = {
      SAND: each(buildSandHeap),
      FISH: [],
      SCREWS: each(buildScrewHeap),
    };
    this.#fish = many(mostFish, buildFish);
    this.#streams = {
      SAND: many(falling, buildSandStream),
      FISH: many(2, buildFish),
      SCREWS: many(falling, buildScrew),
    };
  }

  /** @param tilt How far the plate has tipped over. */
  show(
    position: number,
    pawn: Pawn,
    round: ScalesRound,
    tilt: number,
    time: number,
  ): void {
    const x = (this.#places[position] ?? 0) + scaleX;
    const isBusy = isFilling(pawn);
    const weight =
      countHeld(pawn) === 0
        ? 0
        : (findWeight(pawn, round) ?? round.target * rules.collapse);
    for (const kind of goodsKinds) {
      const isSold = kind === round.goods;
      this.#showHeap(position, x, isSold ? weight : 0, tilt, kind);
      const stream = this.#streams[kind][position] ?? [];
      stream.forEach((piece, index) => {
        if (!isSold || !isBusy) return hidePiece(piece);
        dropPiece(piece, x, index / stream.length, time, kind);
      });
    }
  }

  #showHeap(
    position: number,
    x: number,
    weight: number,
    tilt: number,
    kind: GoodsKind,
  ): void {
    // Whatever tips over ends up on the boots.
    const [aside, drop] = [tilt * 0.42, tilt * tilt * (surface - 0.02)];
    if (kind === "FISH") {
      const count = Math.ceil(weight / visibleFish);
      this.#fish[position]?.forEach((fish, index) => {
        if (index >= count) return hidePiece(fish);
        const { between } = createRandom(index * 7 + 3);
        const layer = Math.floor(index / 3);
        const spread = tilt * (index - 4) * 0.12;
        fish.position.set(
          x + ((index % 3) - 1) * 0.2 * (1 - layer * 0.22) + aside + spread,
          surface + 0.07 + layer * 0.13 - drop + tilt * 0.03,
          scaleZ + between(-0.13, 0.15),
        );
        fish.rotation.set(0.35, between(-0.5, 0.5), between(-0.35, 0.35));
        fish.scale.setScalar(1);
      });
      return;
    }
    const heap = this.#heaps[kind][position];
    if (!heap) return;
    if (weight <= 0) return hidePiece(heap);
    // Twice the weight is far from twice as high.
    const size = Math.cbrt(weight / 1300);
    heap.position.set(x + aside, surface - drop, scaleZ);
    heap.rotation.z = tilt * 0.1;
    const flatness = 1 - tilt * 0.45;
    heap.scale.set(
      size * (1 + tilt * 0.5),
      size * flatness,
      size * (1 + tilt * 0.3),
    );
  }
}

function dropPiece(
  piece: Bone,
  x: number,
  offset: number,
  time: number,
  kind: GoodsKind,
): void {
  const share = (time / fallSeconds + offset) % 1;
  const height = spoutY - 0.05 - (spoutY - surface - 0.2) * share ** 1.6;
  const wobble = kind === "SAND" ? 0 : 0.06 * Math.sin(offset * 19 + time * 3);
  const z = spoutZ + (scaleZ - spoutZ) * share;
  piece.position.set(x + wobble, height, z + 0.04);
  piece.rotation.set(0, 0, kind === "SAND" ? 0 : share * 5 + offset * 6);
  piece.scale.setScalar(kind === "FISH" ? 0.9 : 1);
}

function buildSandHeap(heap: Thing): void {
  addPart(heap, createCone(0.42, 0.44, 22), cel(sand), [0, 0.22, 0]);
}

function buildSandStream(stream: Thing): void {
  addPart(stream, createBlock(0.1, 0.24, 0.08), cel(sand));
}

function buildScrew(piece: Thing): void {
  const steel = cel(screw);
  addPart(piece, createCylinder(0.026, 0.02, 0.17, 8), steel, [0, -0.05, 0]);
  addPart(
    piece,
    createCylinder(0.06, 0.06, 0.04, 6),
    cel("#b7c1c6"),
    [0, 0.05, 0],
  );
}

function buildScrewHeap(heap: Thing): void {
  addPart(heap, createCone(0.42, 0.4, 14), cel("#6d7880"), [0, 0.2, 0]);
  const random = createRandom(5);
  for (let index = 0; index < 16; index++) {
    const angle = index * 2.4;
    const up = random.between(0.06, 0.36);
    const reach = 0.42 * (1 - up / 0.42) + 0.02;
    const paint = cel(index % 3 ? screw : "#c9a23c");
    const bolt = addPart(heap, createCylinder(0.03, 0.03, 0.16, 7), paint, [
      Math.sin(angle) * reach,
      up,
      Math.cos(angle) * reach,
    ]);
    bolt.rotation.set(random.between(0, 3), 0, random.between(0, 3));
  }
}

/** Lies on its side, with an eye that has seen better days. */
function buildFish(fish: Thing): void {
  const skin = cel("#7fa9b8");
  const belly = addPart(fish, createBall(0.15, 14, 9), skin);
  belly.scale.set(1.55, 0.72, 0.5);
  const tail = createCutout([
    [0, 0],
    [0.16, 0.12],
    [0.12, 0],
    [0.16, -0.12],
  ]);
  addPart(fish, tail, cel("#4f7f92"), [0.19, 0, 0]);
  const eye = createBall(0.03, 8, 6);
  addPart(fish, eye, cel(palette.bone), [-0.14, 0.03, 0.06]);
  const pupil = createBall(0.014, 6, 5);
  addDecal(fish, pupil, flat(palette.ink), [-0.145, 0.03, 0.086]);
}
