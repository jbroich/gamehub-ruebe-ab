import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, type Position } from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { sackcloth } from "./market-goods.ts";
import {
  addHandCart,
  addPalletLoad,
  addTinWall,
  type Putter,
} from "./stock.ts";

/**
 * Whoever grows up here has a hard time later. In front of the barge at the
 * start, nothing is tall enough to hide it.
 */
export function fillGreenhouse(put: Putter): void {
  addShed(put, [-24.1, 0, 13]);
  for (const [index, x] of [-22.4, -21.4].entries()) {
    addSunflower(put, [x, 0, 12.62], 2.6 + (index % 3) * 0.2, index);
  }
  addTunnel(put, [-24.3, 0, 22.1]);
  addTrellis(put, [-28.4, 0, 17], 2, 2.7, 3);
  addTrellis(put, [-28.4, 0, 13.4], 2, 3, 5);
  addTrellis(put, [-28.4, 0, 20], 2, 2.2, 7);
  addTrellis(put, [-11.7, 0, 21.9], 2.2, 1.7, 9);
  addTrellis(put, [-20.3, 0, 22.9], 1.9, 1.8, 11);
  addBed(put, [-16.3, 0, 23.35], 4.6, "#c96a1e");
  addBed(put, [-14.3, 0, 20], 2.4, "#8c3450");
  addBed(put, [-11.3, 0, 23.4], 3, "#8c3450");
  addHandCart(put, [-17.6, 0, 20.1], 0.1, "CABBAGE");
  addPalletLoad(put, [-26.6, 0, 20.1], 0.2, 2, sackcloth, "TOMATO");
}

/** Nobody knows what is in there, only that it needs three locks. */
function addShed(put: Putter, position: Position): void {
  const shed = put(position, 0.05);
  addPart(shed, createBlock(1.7, 2.5, 1.1), cel("#4a4430"), [0, 1.25, 0]);
  addTinWall(shed, [0, 0, 0.56], 1.7, 2.45, ["#5a5236", "#4d462f"]);
  const roof = createBlock(2.05, 0.12, 1.6);
  addPart(shed, roof, cel("#3a3340"), [0, 2.62, 0.05]).rotation.x = 0.16;
  const door = createBlock(0.8, 1.7, 0.08);
  addPart(shed, door, cel("#5a3a22"), [-0.3, 0.85, 0.68]);
  for (const y of [0.6, 0.85, 1.1]) {
    const lock = createBlock(0.12, 0.12, 0.05);
    addDecal(shed, lock, cel(palette.acid), [-0.02, y, 0.74]);
  }
  const window = createPanel(0.4, 0.4);
  addDecal(shed, window, flat(palette.windowLight), [0.45, 1.75, 0.67]);
  const pipe = createCylinder(0.09, 0.09, 0.8, 8);
  addPart(shed, pipe, cel(palette.iron), [0.55, 2.95, -0.2]);
}

/** They look at whoever walks by. */
function addSunflower(
  put: Putter,
  position: Position,
  height: number,
  seed: number,
): void {
  const flower = put(position, (seed % 3) * 0.2 - 0.2);
  const stem = createCylinder(0.05, 0.07, height, 6);
  addPart(flower, stem, cel("#4a6428"), [0, height / 2, 0]);
  for (const [side, share] of [
    [-1, 0.55],
    [1, 0.7],
    [-1, 0.82],
  ] as const) {
    const leaf = addPart(flower, createBall(0.24, 7, 4), cel("#557030"), [
      side * 0.24,
      height * share,
      0,
    ]);
    leaf.scale.set(1.2, 0.25, 0.7);
    leaf.rotation.z = side * -0.4;
  }
  const head = addGroup(flower, [0, height, 0.1]);
  head.rotation.x = 0.35;
  const petals = createCylinder(0.5, 0.42, 0.07, 11);
  addPart(head, petals, cel("#c79a1c")).rotation.x = Math.PI / 2;
  const seeds = createCylinder(0.26, 0.26, 0.12, 10);
  addPart(head, seeds, cel("#4a2c18"), [0, 0, 0.03]).rotation.x = Math.PI / 2;
}

/** The second greenhouse, for everything that shuns the light. */
function addTunnel(put: Putter, position: Position): void {
  const tunnel = put(position, 0.03);
  const length = 4.8;
  const radius = 1.15;
  const height = 1.25;
  const film = createCylinder(radius, radius, length, 14);
  const cover = addPart(tunnel, film, cel("#8fa58c"));
  cover.rotation.z = Math.PI / 2;
  cover.scale.x = height / radius;
  for (let hoop = 0; hoop < 6; hoop++) {
    const ring = createCylinder(radius + 0.035, radius + 0.035, 0.07, 14);
    const x = (hoop / 5 - 0.5) * length;
    const part = addPart(tunnel, ring, cel("#5f7358"), [x, 0, 0]);
    part.rotation.z = Math.PI / 2;
    part.scale.x = height / radius;
  }
  // The light of the lamps inside, between two hoops each
  for (const gap of [-1, 0, 1]) {
    const glow = createPanel(0.6, 0.4);
    const place: Position = [gap * 1.92, 0.62, 1.03];
    addDecal(tunnel, glow, flat("#c4c884"), place).rotation.x = -0.55;
  }
}

/** Beans, taller than anybody who picks them. */
function addTrellis(
  put: Putter,
  position: Position,
  width: number,
  height: number,
  seed: number,
): void {
  const trellis = put(position, 0.1);
  const random = createRandom(seed);
  const wood = cel(palette.oldWood);
  const poles = Math.round(width / 0.62) + 1;
  for (let pole = 0; pole < poles; pole++) {
    const x = (pole / (poles - 1) - 0.5) * width;
    const lean = pole % 2 ? 0.1 : -0.1;
    const stick = createBlock(0.06, height + 0.25, 0.06);
    addPart(trellis, stick, wood, [x, height / 2, 0]).rotation.z = lean;
    for (let bunch = 0; bunch < Math.round(height / 0.42); bunch++) {
      const y = 0.3 + bunch * 0.42;
      const color = random.pick(["#4f6a2c", "#5f7d34", "#42592a"]);
      const leaves = createBall(random.between(0.24, 0.34), 7, 5);
      const part = addPart(trellis, leaves, cel(color), [
        x + (y - height / 2) * -lean + random.between(-0.12, 0.12),
        y,
        random.between(-0.1, 0.14),
      ]);
      part.scale.set(1.15, 0.8, 0.7);
      if ((bunch + pole) % 3) continue;
      const bean = createBall(0.1, 6, 5);
      const place: Position = [x + 0.1, y - 0.08, 0.28];
      addPart(trellis, bean, cel("#a5382a"), place).castShadow = false;
    }
  }
  const beam = createBlock(width + 0.4, 0.07, 0.07);
  addPart(trellis, beam, wood, [0, height * 0.9, 0.04]);
}

/** A raised bed. Only the roots of its inhabitants are sold. */
function addBed(
  put: Putter,
  position: Position,
  width: number,
  root: string,
): void {
  const bed = put(position);
  addPart(bed, createBlock(width, 0.3, 0.9), cel("#6b4a2c"), [0, 0.15, 0]);
  const soil = createBlock(width - 0.14, 0.06, 0.76);
  addPart(bed, soil, cel("#3f2e20"), [0, 0.3, 0]);
  const count = Math.round(width / 0.36);
  for (let plant = 0; plant < count; plant++) {
    const x = ((plant + 0.5) / count - 0.5) * (width - 0.2);
    addSprout(bed, [x, 0.32, (plant % 2) * 0.4 - 0.2], root);
  }
}

function addSprout(bed: Object3D, [x, y, z]: Position, root: string): void {
  const top = createCone(0.11, 0.12, 7);
  addPart(bed, top, cel(root), [x, y + 0.04, z]).castShadow = false;
  for (const lean of [-0.45, 0.45]) {
    const leaf = createCone(0.05, 0.36, 4);
    const place: Position = [x - lean * 0.16, y + 0.22, z];
    addPart(bed, leaf, cel("#5f7d34"), place).rotation.z = lean;
  }
}
