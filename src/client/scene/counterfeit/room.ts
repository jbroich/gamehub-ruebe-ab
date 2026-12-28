import { type Object3D, Vector3 } from "three";
import { addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
  createTube,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { writeStencil } from "../shapes/stencil.ts";
import {
  counter,
  goalX,
  goalZ,
  note,
  signY,
  table,
  wallZ,
} from "./measures.ts";
import { realNote } from "./notes.ts";

/** The back room of a bank that nobody has ever licensed. */
export function buildRoom(room: Object3D, tableHalfWidth: number): void {
  addWalls(room);
  addTable(room, tableHalfWidth);
  addCounter(room);
  addPoster(room);
  addPress(room, [-6.7, 0, -1.3]);
  addClothesline(room);
  for (const side of [-1, 1]) {
    addHangingLamp(room, [side * 4.1, 3.75, -1.6], 0);
  }
  addMoneyBags(room);
  addCrate(room, [8.7, 0, -1.7], 1.3, -0.2);
}

function addWalls(room: Object3D): void {
  addPart(room, createPanel(60, 20), cel("#2f5a52"), [0, 6, wallZ]);
  const random = createRandom(8);
  // Wallpaper, and nobody knows what is behind it.
  for (let stripe = 0; stripe < 34; stripe++) {
    const x = -11.5 + stripe * 0.7;
    addDecal(room, createPanel(0.16, 7), cel("#376860"), [
      x,
      4.9,
      wallZ + 0.012,
    ]);
    const y = random.between(1.9, 5);
    if (stripe % 3 !== 0) continue;
    addDecal(room, createPanel(0.09, 0.2), cel("#d9a441"), [
      x + 0.35,
      y,
      wallZ + 0.014,
    ]);
  }
  addPart(room, createBox(60, 1.35, 0.12, 0.03), cel("#5b3340"), [
    0,
    0.68,
    wallZ + 0.05,
  ]);
  for (let panel = 0; panel < 17; panel++) {
    addDecal(room, createPanel(1.05, 0.8), cel("#6d4150"), [
      -11.2 + panel * 1.4,
      0.68,
      wallZ + 0.115,
    ]);
  }
  addPart(room, createBox(60, 0.12, 0.2, 0.03), cel("#3a2430"), [
    0,
    1.38,
    wallZ + 0.08,
  ]);
  layDown(addPart(room, createPanel(60, 40), cel("#4a3a44"), [0, 0, 8]));
  for (let board = 0; board < 14; board++) {
    const line = createPanel(40, 0.035);
    layDown(
      addDecal(room, line, cel("#3a2c36"), [0, 0.006, -2.4 + board * 0.62]),
    );
  }
}

function addTable(room: Object3D, halfWidth: number): void {
  const desk = addThing(room);
  const middleZ = (table.fromZ + table.toZ) / 2;
  const depth = table.toZ - table.fromZ;
  const wood = cel("#7a4a2c");
  addPart(desk, createBox(2 * halfWidth, 0.12, depth, 0.03), wood, [
    0,
    table.y - 0.06,
    middleZ,
  ]);
  const felt = createPanel(2 * halfWidth - 0.2, depth - 0.18);
  layDown(addDecal(desk, felt, cel("#2f7a52"), [0, table.y + 0.004, middleZ]));
  const front = createBox(2 * halfWidth - 0.2, table.y - 0.12, 0.08, 0.02);
  addPart(desk, front, cel("#653a24"), [
    0,
    (table.y - 0.12) / 2,
    table.toZ - 0.1,
  ]);
  const panelCount = Math.round(halfWidth * 1.4);
  for (let panel = 0; panel < panelCount; panel++) {
    const width = (2 * halfWidth - 0.4) / panelCount;
    addDecal(desk, createPanel(width - 0.2, 0.28), cel("#7a4a2c"), [
      -halfWidth + 0.2 + (panel + 0.5) * width,
      0.24,
      table.toZ - 0.055,
    ]);
  }
}

const signOf = (text: string, paper: string, ink: string): Drawing => ({
  width: 512,
  height: 200,
  draw(context) {
    context.fillStyle = paper;
    context.fillRect(0, 0, 512, 200);
    context.strokeStyle = ink;
    context.lineWidth = 14;
    context.strokeRect(12, 12, 488, 176);
    const isLeft = text === "FALSCH";
    writeStencil(context, text, {
      x: isLeft ? 292 : 220,
      y: 68,
      height: 62,
      weight: 0.21,
    });
    // Points to the key as well as to the place.
    const [tip, back] = isLeft ? [32, 82] : [478, 424];
    context.fillStyle = ink;
    context.beginPath();
    for (const [x, y] of [
      [tip, 100],
      [back, 52],
      [back, 148],
    ] as const) {
      context.lineTo(x, y);
    }
    context.fill();
  },
});

/** Where the player sits: a note, a fire for the fakes, a case for the rest. */
function addCounter(room: Object3D): void {
  const desk = addThing(room);
  const middleZ = (counter.fromZ + counter.toZ) / 2;
  const depth = counter.toZ - counter.fromZ;
  addPart(desk, createBox(8.4, 0.14, depth, 0.03), cel("#5b3340"), [
    0,
    counter.y - 0.07,
    middleZ,
  ]);
  layDown(
    addDecal(desk, createPanel(8.1, depth - 0.16), cel("#2f7a52"), [
      0,
      counter.y + 0.004,
      middleZ,
    ]),
  );
  const stand = addThing(room, [0, counter.y, note.z - 0.2]);
  addPart(
    stand,
    createBox(1.7, 0.09, 0.4, 0.02),
    cel(palette.iron),
    [0, 0.05, 0.1],
  );
  for (const side of [-1, 1]) {
    addRod(
      stand,
      new Vector3(side * 0.6, 0.05, -0.1),
      new Vector3(side * 0.6, 1, 0),
      0.035,
      cel(palette.iron),
    );
  }

  const fire = addThing(room, [-goalX, counter.y, goalZ]);
  addPart(
    fire,
    createCylinder(0.52, 0.45, 0.72, 26),
    cel("#5a4a50"),
    [0, 0.38, 0],
  );
  for (const y of [0.12, 0.66]) {
    addPart(fire, createCylinder(0.55, 0.55, 0.09, 26), cel(palette.rust), [
      0,
      y,
      0,
    ]);
  }
  addPart(
    fire,
    createCylinder(0.44, 0.44, 0.02, 24),
    flat("#ff9a1f"),
    [0, 0.735, 0],
  );

  const suitcase = addThing(room, [goalX, counter.y, goalZ]);
  const leather = cel("#8a4a1f");
  addPart(suitcase, createBox(1.25, 0.38, 0.85, 0.04), leather, [0, 0.2, 0]);
  const lid = addPart(
    suitcase,
    createBox(1.25, 0.85, 0.16, 0.04),
    leather,
    [0, 0.78, -0.5],
  );
  lid.rotation.x = -0.22;
  const lining = addDecal(
    suitcase,
    createPanel(1.08, 0.68),
    cel("#c9402a"),
    [0, 0.79, -0.41],
  );
  lining.rotation.x = -0.22;
  for (const [x, z] of [
    [-0.4, -0.18],
    [0, -0.18],
    [0.4, -0.18],
    [-0.4, 0.2],
    [0, 0.2],
    [0.4, 0.2],
  ] as const) {
    addBundle(suitcase, [x, 0.44, z], 0);
  }
  for (const [side, text, paper] of [
    [-1, "FALSCH", palette.orange],
    [1, "ECHT", "#8fb63f"],
  ] as const) {
    const sign = addThing(room, [side * goalX, signY, goalZ + 0.6]);
    const drawing = signOf(text, paper, palette.ink);
    const board = createBox(1.26, 0.5, 0.05, 0.02);
    const plate = addPart(sign, board, cel(paper), [0, 0.27, 0]);
    plate.rotation.x = -0.12;
    const face = createPanel(1.24, 0.48);
    addDecal(
      sign,
      face,
      cel("#ffffff", { drawing }),
      [0, 0.273, 0.028],
    ).rotation.x = -0.12;
  }
}

/** Ten notes and a strip of paper around them. */
export function addBundle(
  parent: Object3D,
  [x, y, z]: Position,
  turn: number,
): void {
  const bundle = addThing(parent, [x, y, z], turn);
  addPart(bundle, createBox(0.36, 0.13, 0.3, 0.01), cel("#b9c795"));
  addPart(bundle, createBox(0.1, 0.136, 0.306, 0.01), cel(palette.bone));
}

/** Nobody can say that nobody told them. */
function addPoster(room: Object3D): void {
  const [y, z] = [2.92, wallZ + 0.1];
  const poster = addThing(room, [0, y, z]);
  poster.scale.setScalar(0.84);
  addPart(poster, createBox(3.2, 1.95, 0.08, 0.02), cel(palette.bone));
  addDecal(
    poster,
    createPanel(2.9, 1.45),
    cel("#ffffff", { drawing: realNote }),
    [0, -0.14, 0.046],
  );
  const title: Drawing = {
    width: 1024,
    height: 112,
    draw(context) {
      context.fillStyle = palette.bone;
      context.fillRect(0, 0, 1024, 112);
      context.strokeStyle = palette.red;
      const text = { x: 512, y: 24, height: 62, weight: 0.21 };
      writeStencil(context, "SO SIEHT ECHT AUS", text);
    },
  };
  addDecal(
    poster,
    createPanel(2.9, 0.32),
    cel("#ffffff", { drawing: title }),
    [0, 0.78, 0.046],
  );
  for (const side of [-1, 1]) {
    const nail = createBall(0.05, 10, 8);
    addPart(poster, nail, cel(palette.red), [side * 1.5, 0.88, 0.05]);
  }
}

/** Prints day and night. What exactly, one may not ask. */
function addPress(room: Object3D, position: Position): void {
  const press = addThing(room, position, 0.25);
  const iron = cel("#3f4a5c");
  addPart(press, createBox(2.3, 0.9, 1.5, 0.05), iron, [0, 0.45, 0]);
  for (const side of [-1, 1]) {
    addPart(press, createBox(0.22, 1.9, 1, 0.04), cel(palette.rust), [
      side * 0.95,
      1.6,
      0,
    ]);
  }
  addPart(
    press,
    createBox(2.2, 0.3, 1.1, 0.05),
    cel(palette.rust),
    [0, 2.6, 0],
  );
  for (const [y, radius] of [
    [1.35, 0.32],
    [1.98, 0.3],
  ] as const) {
    const roller = createCylinder(radius, radius, 1.66, 22);
    addPart(press, roller, cel(palette.steel), [0, y, 0]).rotation.z =
      Math.PI / 2;
  }
  const crank = createCylinder(0.42, 0.42, 0.08, 24);
  addPart(press, crank, cel(palette.acid), [1.14, 1.98, 0]).rotation.z =
    Math.PI / 2;
  addPart(press, createBall(0.09, 12, 8), cel(palette.ink), [1.2, 2.3, 0.1]);
  const sheet = addPart(
    press,
    createBox(1.35, 0.03, 1.3, 0.01),
    flat("#d3dcb0"),
    [0, 1.62, 0.55],
  );
  sheet.rotation.x = 0.3;
  for (let column = 0; column < 3; column++) {
    const print = createPanel(0.36, 0.72);
    const part = layDown(
      addDecal(press, print, cel("#8fa36c"), [
        (column - 1) * 0.43,
        1.645,
        0.55,
      ]),
    );
    part.rotation.x += 0.3;
  }
}

/** Fresh money has to dry first. */
function addClothesline(room: Object3D): void {
  const rope = cel(palette.bone);
  const [y, z] = [3.05, -2.1];
  for (const [from, to] of [
    [-5.4, -1.9],
    [1.9, 7.4],
  ] as const) {
    const middle = (from + to) / 2;
    const line = createTube(
      [
        new Vector3(from, y + 0.12, z),
        new Vector3(middle, y - 0.1, z),
        new Vector3(to, y + 0.12, z),
      ],
      { radius: 0.018, segments: 24, sides: 6 },
    );
    addPart(room, line, rope);
    const count = Math.round((to - from) / 0.78);
    for (let index = 0; index < count; index++) {
      const share = (index + 0.5) / count;
      const x = from + (to - from) * share;
      const sag = y + 0.12 - 0.22 * 4 * share * (1 - share);
      const wet = addThing(room, [x, sag - 0.2, z + 0.02]);
      wet.rotation.z = ((index * 5) % 4) * 0.05 - 0.07;
      addPart(wet, createBox(0.6, 0.32, 0.015, 0.005), cel("#d3dcb0"));
      addDecal(wet, createPanel(0.5, 0.23), cel("#a9ba84"), [0, 0, 0.012]);
      addDecal(wet, createPanel(0.1, 0.17), cel("#4f7f34"), [-0.12, 0, 0.014]);
      addPart(
        wet,
        createBox(0.05, 0.14, 0.05, 0.01),
        cel(palette.red),
        [0, 0.18, 0.01],
      );
    }
  }
}

function addMoneyBags(room: Object3D): void {
  for (const [x, z, size] of [
    [6.5, -1.7, 1],
    [7.3, -1.2, 0.85],
  ] as const) {
    const bag = addThing(room, [x, 0, z]);
    bag.scale.setScalar(size);
    const cloth = cel("#c9a56a");
    const belly = addPart(bag, createBall(0.62, 24, 16), cloth, [0, 0.56, 0]);
    belly.scale.y = 0.95;
    addPart(bag, createCylinder(0.3, 0.2, 0.3, 18), cloth, [0, 1.24, 0]);
    addPart(
      bag,
      createCylinder(0.22, 0.22, 0.09, 18),
      cel(palette.oldWood),
      [0, 1.1, 0],
    );
    const drawing: Drawing = {
      width: 128,
      height: 128,
      draw(context) {
        context.clearRect(0, 0, 128, 128);
        context.strokeStyle = palette.ink;
        const text = { x: 64, y: 26, height: 76, weight: 0.22 };
        writeStencil(context, "K", text);
      },
    };
    const letter = flat("#ffffff", { drawing, isPulledForward: true });
    addDecal(bag, createPanel(0.6, 0.6), letter, [0, 0.62, 0.63]);
  }
}
