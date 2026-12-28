import {
  type Bone,
  type BufferGeometry,
  LatheGeometry,
  type Object3D,
  Vector2,
} from "three";
import {
  crosscut,
  findTop,
  type Saw,
} from "../../../shared/minigames/crosscut.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import { Debris, puff } from "../minigame/debris.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { pumpkinRadius, stationOf } from "./measures.ts";

const height = crosscut.pumpkinHeight;
const ribCount = 10;
const skinColors = ["#ee8230", "#cf5f22"] as const;
const legLength = 1.75;
/** How far both halves lean apart just before they fall. */
const gap = 0.13;
/** How far they fall, and how long that takes. */
const fallen = 1.42;
const fallSeconds = 0.55;

/** From the bottom to the top, with a dent where the stem grows. */
const profile: readonly FlatPoint[] = Array.from({ length: 19 }, (_, index) => {
  const angle = (index / 18) * Math.PI;
  const radius = pumpkinRadius * Math.sin(angle) ** 0.72;
  const dent = 0.09 * Math.max(0, 1 - radius / 0.4);
  const y = (height / 2) * (1 - Math.cos(angle));
  return [radius, y + (index < 9 ? dent : -dent)];
});

function findRib(angle: number): number {
  return 0.9 + 0.1 * Math.abs(Math.cos((ribCount / 2) * angle)) ** 0.55;
}

/** One half with its ribs. The flat side is open and looks away from it. */
function createHalfSkin(): BufferGeometry {
  const points = profile.map(([radius, y]) => new Vector2(radius, y));
  const skin = new LatheGeometry(points, 60, -Math.PI / 2, Math.PI);
  const places = skin.getAttribute("position");
  for (let index = 0; index < places.count; index++) {
    const [x, z] = [places.getX(index), places.getZ(index)];
    const rib = findRib(Math.atan2(x, z));
    places.setX(index, x * rib);
    places.setZ(index, z * rib);
  }
  skin.computeVertexNormals();
  return skin;
}

/** Built with the flat side at z = 0 and everything else in front of it. */
function buildHalf(half: Thing, color: string, hasStem: boolean): void {
  addPart(half, createHalfSkin(), cel(color));
  const rib = findRib(Math.PI / 2);
  const outline = (share: number): FlatPoint[] => {
    const middle = height / 2;
    const shrink = ([radius, y]: FlatPoint, side: number): FlatPoint => [
      side * radius * rib * share,
      middle + (y - middle) * share,
    ];
    return [
      ...profile.map((point) => shrink(point, 1)),
      ...profile.toReversed().map((point) => shrink(point, -1)),
    ];
  };
  const face = addPart(half, createCutout(outline(1)), cel("#f6b04c"));
  face.rotation.y = Math.PI;
  const inside = createCutout(outline(0.66));
  const hollow = addDecal(half, inside, cel("#c65d24"), [0, 0, -0.006]);
  hollow.rotation.y = Math.PI;
  const random = createRandom(31);
  for (let index = 0; index < 26; index++) {
    const angle = random.between(0, Math.PI * 2);
    const reach = Math.sqrt(random.between(0.05, 1)) * 0.5;
    const seed = createBall(0.045, 8, 6);
    const part = addPart(half, seed, cel("#f7e6b8"), [
      Math.cos(angle) * reach,
      height / 2 + Math.sin(angle) * reach * 0.72,
      -0.015,
    ]);
    part.scale.set(0.7, 1.35, 0.4);
    part.rotation.z = angle;
  }
  if (!hasStem) return;
  const stem = createCylinder(0.07, 0.13, 0.34, 10);
  addPart(half, stem, cel("#6c7a35"), [0.03, height, 0.16]).rotation.z = 0.35;
}

/** A small one, for whoever waits for the next shift. */
export function addPumpkin(
  parent: Object3D,
  [x, y, z]: readonly [number, number, number],
  size: number,
  color: string,
): void {
  const pumpkin = addThing(parent, [x, y, z], size * 7);
  for (const side of [0, 1]) {
    const half = addPart(pumpkin, createHalfSkin(), cel(color));
    half.rotation.y = side * Math.PI;
    half.scale.setScalar(size);
  }
  const stem = createCylinder(0.07 * size, 0.13 * size, 0.34 * size, 8);
  const place = [0.03, height * size, 0] as const;
  addPart(pumpkin, stem, cel("#6c7a35"), place).rotation.z = 0.35;
}

/** What stands still below each pumpkin. */
export function buildLiftBase(barn: Object3D, team: number): void {
  const base = addThing(barn, [stationOf(team), 0, 0]);
  const plate = createBox(2.05, 0.08, 1.35, 0.02);
  addPart(base, plate, cel(palette.iron), [0, 0.04, 0]);
}

/** A giant pumpkin on a table that pushes it up into the saw. */
export class Pumpkin {
  readonly #team: number;
  readonly #table: Bone;
  readonly #legs: readonly Bone[];
  /** The one in the front first. */
  readonly #halves: readonly [Bone, Bone];
  readonly #wedge: Bone | undefined;
  readonly #seeds: Debris;
  #secondsApart = 0;

  constructor(pieces: Pieces, team: number, hasWedge: boolean) {
    this.#team = team;
    const x = stationOf(team);
    const color = skinColors[team] ?? skinColors[0];
    this.#table = pieces.add(buildTable);
    this.#legs = [0.56, -0.56].flatMap((z) =>
      [1, -1].map((direction) => {
        const leg = pieces.add((piece) => {
          const bar = createBox(legLength, 0.09, 0.07, 0.015);
          addPart(piece, bar, cel("#e2a81c"));
        });
        leg.position.set(x, 0, z + direction * 0.05);
        leg.userData["direction"] = direction;
        return leg;
      }),
    );
    this.#halves = [
      pieces.add((half) => buildHalf(half, color, false)),
      pieces.add((half) => buildHalf(half, color, !hasWedge)),
    ];
    this.#wedge = hasWedge ? pieces.add(buildWedge) : undefined;
    this.#seeds = new Debris(pieces, {
      shapes: [puff(0.05, "#f7e6b8"), puff(0.08, "#f6b04c")],
      count: 18,
      life: 1.1,
      gravity: 9,
    });
  }

  /** @param pinch Smoothed, or the wedge would jump. */
  show({ depth }: Saw, pinch: number, seconds: number): void {
    const x = stationOf(this.#team);
    const bottom = findTop(depth) - height;
    this.#table.position.set(x, bottom, 0);
    const rise = Math.max(0.02, bottom - 0.1);
    for (const leg of this.#legs) {
      leg.position.y = 0.05 + rise / 2;
      const direction = leg.userData["direction"] as number;
      leg.rotation.z = direction * Math.asin(rise / legLength);
    }
    const isApart = depth >= 1;
    if (isApart && this.#secondsApart === 0) {
      this.#seeds.burst([x, bottom + 0.7, 0.2], 18, [0, 3.4, 1], 2.2);
    }
    this.#secondsApart = isApart ? this.#secondsApart + seconds : 0;
    const fall = Math.min(1, this.#secondsApart / fallSeconds);
    // Closed by the pressure, unless somebody does something about it.
    const lean = gap * depth * (1 - 0.8 * pinch);
    const angle = lean + (fallen - lean) * fall * fall;
    this.#halves.forEach((half, index) => {
      const side = index === 0 ? 1 : -1;
      half.position.set(x, bottom, side * 0.25 * fall);
      half.rotation.set(angle, index * Math.PI, 0, "YXZ");
    });
    this.#wedge?.position.set(x, findTop(depth) - 0.2 + 0.16 * pinch, 0);
    this.#wedge?.scale.setScalar(isApart ? 0 : 1);
    this.#seeds.advance(seconds);
  }
}

function buildTable(table: Thing): void {
  const plate = createBox(1.9, 0.1, 1.4, 0.02);
  addPart(table, plate, cel(palette.steel), [0, -0.05, 0]);
  const drawing = createHazardStripes(1.9, 0.12, 13);
  const edge = createPanel(1.9, 0.12);
  addPart(table, edge, cel("#ffffff", { drawing }), [0, -0.05, 0.706]);
}

function buildWedge(wedge: Thing): void {
  const shape = createSlab(
    [
      [-0.13, 0.34],
      [0.13, 0.34],
      [0, -0.28],
    ],
    0.5,
  );
  // Lies in the cut, so that its edge points along the blade.
  addPart(wedge, shape, cel("#b98a52"), [-0.25, 0, 0]).rotation.y = Math.PI / 2;
  const iron = createBox(0.54, 0.07, 0.3, 0.02);
  addPart(wedge, iron, cel(palette.iron), [0, 0.34, 0]);
}

/** Behind everything: as high as this, both pumpkins have to get. */
export function buildFinishLine(barn: Object3D): void {
  const line = addThing(barn, [0, findTop(1), -1.35]);
  const rope = createCylinder(0.03, 0.03, 10.6, 8);
  addPart(line, rope, cel("#f0e6d2")).rotation.z = Math.PI / 2;
  for (let flag = -10; flag <= 10; flag++) {
    const cloth = createCutout([
      [-0.17, 0],
      [0.17, 0],
      [0, -0.34],
    ]);
    const paint = flat(flag % 2 === 0 ? "#e8321e" : "#f4ead2");
    addPart(line, cloth, paint, [flag * 0.5, -0.01, 0.04]).castShadow = false;
  }
  for (const side of [-1, 1]) {
    const post = createCylinder(0.07, 0.09, findTop(1) + 0.2, 10);
    const y = -(findTop(1) - 0.2) / 2;
    addPart(line, post, cel("#5b3b2c"), [side * 5.25, y, 0]);
  }
}
