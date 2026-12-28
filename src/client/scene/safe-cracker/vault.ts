import { type Bone, type Object3D, Vector3 } from "three";
import { addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
  createTube,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { writeStencil } from "../shapes/stencil.ts";
import { safe, wallZ } from "./measures.ts";

const boxWidth = 0.92;
const boxHeight = 0.58;

/** Below the market hall, where it is colder than it has to be. */
export function buildVault(room: Object3D): void {
  addPart(room, createPanel(50, 20), cel("#26304a"), [0, 6, wallZ - 0.2]);
  addBoxes(room);
  layDown(addPart(room, createPanel(50, 40), cel("#3c4258"), [0, 0, 8]));
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 12; column++) {
      if ((row + column) % 2) continue;
      const tile = createPanel(1.18, 1.18);
      const place = [-6.6 + column * 1.2, 0.006, -2.4 + row * 1.2] as const;
      layDown(addDecal(room, tile, cel("#4a5270"), place));
    }
  }
  addHangingLamp(room, [0, 4.55, -0.6], 0);
  for (const side of [-1, 1]) {
    addHangingLamp(room, [side * 6.6, 4.2, -1.8], 0);
  }
  addTools(room);
  addCrate(room, [-6.3, 0, -1.9], 1.15, 0.25);
  addCrate(room, [6.4, 0, -2], 1.25, -0.2);
}

/** Many small doors with small secrets. */
function addBoxes(room: Object3D): void {
  const random = createRandom(77);
  const columnCount = 15;
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < columnCount; column++) {
      const x = (column - (columnCount - 1) / 2) * boxWidth;
      const y = 0.35 + row * boxHeight;
      const isEmpty = random.between(0, 1) < 0.07;
      const color = random.pick(["#52658a", "#5b7096", "#495b7e"]);
      const front = createBox(boxWidth - 0.06, boxHeight - 0.06, 0.1, 0.02);
      const paint = cel(isEmpty ? "#151a2a" : color);
      addPart(room, front, paint, [x, y, wallZ + (isEmpty ? -0.1 : 0)]);
      if (isEmpty) continue;
      const plate = createPanel(0.24, 0.12);
      addDecal(room, plate, cel(palette.bone), [
        x - 0.16,
        y + 0.1,
        wallZ + 0.054,
      ]);
      const lock = createCylinder(0.045, 0.045, 0.04, 10);
      addPart(room, lock, cel(palette.acid), [
        x + 0.24,
        y - 0.02,
        wallZ + 0.06,
      ]).rotation.x = Math.PI / 2;
    }
  }
}

/** Whoever works with their ears still brings a few arguments. */
function addTools(room: Object3D): void {
  const bag = addThing(room, [5.1, 0, 1.5], -0.4);
  addPart(bag, createBox(0.9, 0.42, 0.42, 0.08), cel("#6b3a2a"), [0, 0.23, 0]);
  const handle = createTube(
    [
      new Vector3(-0.22, 0.42, 0),
      new Vector3(-0.15, 0.62, 0),
      new Vector3(0.15, 0.62, 0),
      new Vector3(0.22, 0.42, 0),
    ],
    { radius: 0.03, segments: 16, sides: 8 },
  );
  addPart(bag, handle, cel(palette.ink));
  const bar = createCylinder(0.035, 0.035, 1.3, 10);
  const crowbar = addPart(bag, bar, cel(palette.red), [0.1, 0.5, 0.1]);
  crowbar.rotation.z = 1.15;
  const lantern = addThing(room, [-5.05, 0, 1.4]);
  addPart(
    lantern,
    createCylinder(0.2, 0.24, 0.12, 18),
    cel(palette.iron),
    [0, 0.06, 0],
  );
  addDecal(
    lantern,
    createCylinder(0.15, 0.15, 0.3, 16),
    flat("#ffe96a"),
    [0, 0.27, 0],
  );
  addPart(
    lantern,
    createCylinder(0.1, 0.2, 0.14, 18),
    cel(palette.iron),
    [0, 0.49, 0],
  );
  const paper = addThing(room, [0, 0.02, 1.9], 0.15);
  const drawing: Drawing = {
    width: 512,
    height: 340,
    draw(context) {
      context.fillStyle = palette.bone;
      context.fillRect(0, 0, 512, 340);
      context.strokeStyle = "#2f5a8a";
      context.lineWidth = 6;
      context.strokeRect(20, 20, 472, 300);
      context.strokeRect(60, 110, 150, 170);
      context.strokeRect(300, 110, 150, 170);
      context.strokeStyle = palette.red;
      writeStencil(context, "PLAN B", {
        x: 256,
        y: 40,
        height: 46,
        weight: 0.2,
      });
    },
  };
  const sheet = createPanel(1.2, 0.8);
  layDown(addDecal(paper, sheet, cel("#ffffff", { drawing })));
}

/** On top of every safe. Wakes up for whoever was too slow. */
export class Alarms {
  readonly #lights: readonly Bone[];

  constructor(room: Object3D, pieces: Pieces) {
    this.#lights = [-1, 1].map((side) => {
      const x = side * safe.x;
      const y = safe.height + 0.1;
      const z = safe.frontZ - 0.4;
      const socket = addThing(room, [x, y, z]);
      addPart(
        socket,
        createCylinder(0.24, 0.28, 0.12, 20),
        cel(palette.ink),
        [0, 0.06, 0],
      );
      const light = pieces.add((piece) => {
        const glass = createBall(0.2, 18, 12);
        addPart(piece, glass, flat(palette.red));
      });
      light.position.set(x, y + 0.17, z);
      return light;
    });
  }

  show(ringing: number | undefined, step: number, isCalm: boolean): void {
    this.#lights.forEach((light, position) => {
      const isBright = isCalm || Math.floor(step / 5) % 2 === 0;
      light.scale.setScalar(position === ringing && isBright ? 1.45 : 1);
    });
  }
}
