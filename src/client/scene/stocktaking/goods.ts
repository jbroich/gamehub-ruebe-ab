import { type Object3D, Vector3 } from "three";
import type { Good } from "../../../shared/minigames/stocktaking.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  type Position,
  type Thing,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCapsule,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";

/**
 * Everything that lies in the shelf. All of it stands on its board, about 0.8
 * meters high, and is known by its shape. Nobody has to compare colors.
 */

function lay(part: Object3D): void {
  part.rotation.x = Math.PI / 2;
}

function buildRadio(piece: Thing): void {
  addPart(piece, createBox(0.86, 0.56, 0.3, 0.05), cel("#e07a1f"), [0, 0.3, 0]);
  addDecal(piece, createPanel(0.74, 0.42), cel("#2b2130"), [0, 0.28, 0.156]);
  for (const side of [-1, 1]) {
    const speaker = createCylinder(0.15, 0.15, 0.06, 20);
    lay(addPart(piece, speaker, cel(palette.steel), [side * 0.22, 0.27, 0.16]));
    addDecal(piece, createDisc(0.07, 14), flat(palette.ink), [
      side * 0.22,
      0.27,
      0.196,
    ]);
  }
  addDecal(piece, createPanel(0.5, 0.07), flat(palette.acid), [0, 0.49, 0.158]);
  const handle = createTube(
    [
      new Vector3(-0.3, 0.56, 0),
      new Vector3(-0.24, 0.7, 0),
      new Vector3(0.24, 0.7, 0),
      new Vector3(0.3, 0.56, 0),
    ],
    { radius: 0.03, segments: 18, sides: 8 },
  );
  addPart(piece, handle, cel(palette.iron));
  addRod(
    piece,
    new Vector3(0.36, 0.56, -0.05),
    new Vector3(0.52, 0.92, -0.05),
    0.018,
    cel(palette.steel),
  );
}

/** Bought from an estate. The hat was red once. */
function buildGnome(piece: Thing): void {
  addPart(
    piece,
    createCylinder(0.2, 0.27, 0.36, 18),
    cel("#2f6f9a"),
    [0, 0.22, 0],
  );
  for (const side of [-1, 1]) {
    const shoe = createBall(0.11, 12, 8);
    addPart(piece, shoe, cel("#3a2a22"), [side * 0.13, 0.08, 0.12]);
    const sleeve = createCapsule(0.065, 0.16, 10);
    const arm = addPart(piece, sleeve, cel("#2f6f9a"), [
      side * 0.25,
      0.3,
      0.06,
    ]);
    arm.rotation.z = side * 0.5;
  }
  addPart(piece, createBall(0.17, 18, 12), cel("#e7a878"), [0, 0.49, 0.02]);
  const beard: FlatPoint[] = [
    [-0.17, 0.12],
    [0.17, 0.12],
    [0.12, -0.12],
    [0, -0.24],
    [-0.12, -0.12],
  ];
  addPart(piece, createSlab(beard, 0.07), cel(palette.bone), [0, 0.4, 0.14]);
  addPart(piece, createBall(0.05, 10, 8), cel("#d8764c"), [0, 0.5, 0.2]);
  for (const side of [-1, 1]) {
    addDecal(piece, createDisc(0.022, 8), flat(palette.ink), [
      side * 0.07,
      0.55,
      0.185,
    ]);
  }
  const hat = addPart(
    piece,
    createCone(0.21, 0.4, 18),
    cel(palette.red),
    [0.03, 0.75, 0],
  );
  hat.rotation.z = -0.14;
}

/** On ice, but not anymore for a long time. */
function buildFish(piece: Thing): void {
  addPart(
    piece,
    createBox(0.98, 0.14, 0.4, 0.03),
    cel("#bfeef7"),
    [0, 0.07, 0],
  );
  const body = addPart(
    piece,
    createBall(0.3, 24, 14),
    cel("#3f8fa6"),
    [-0.06, 0.36, 0],
  );
  body.scale.set(1.3, 0.72, 0.5);
  const belly = addPart(
    piece,
    createBall(0.26, 20, 12),
    cel("#d7e4dc"),
    [-0.06, 0.29, 0.02],
  );
  belly.scale.set(1.3, 0.55, 0.52);
  const tail: FlatPoint[] = [
    [0, 0.05],
    [0.28, 0.26],
    [0.2, 0],
    [0.28, -0.24],
    [0, -0.05],
  ];
  addPart(piece, createSlab(tail, 0.05), cel("#2f6f84"), [0.28, 0.36, -0.02]);
  const fin: FlatPoint[] = [
    [-0.16, 0],
    [0.02, 0.2],
    [0.18, 0],
  ];
  addPart(piece, createSlab(fin, 0.04), cel("#2f6f84"), [-0.04, 0.54, -0.02]);
  addDecal(
    piece,
    createDisc(0.062, 14),
    flat(palette.bone),
    [-0.3, 0.41, 0.145],
  );
  const eye: Position = [-0.3, 0.41, 0.15];
  for (const turn of [-1, 1]) {
    const line = createPanel(0.09, 0.022);
    addDecal(piece, line, flat(palette.ink), eye).rotation.z = turn * 0.78;
  }
}

/** Only one. Whoever has the other one is welcome to call. */
function buildBoot(piece: Thing): void {
  const leather = cel("#6b9a35");
  addPart(
    piece,
    createCylinder(0.19, 0.17, 0.52, 18),
    leather,
    [-0.1, 0.46, 0],
  );
  const foot = addPart(
    piece,
    createCapsule(0.16, 0.24, 16),
    leather,
    [0.05, 0.2, 0],
  );
  foot.rotation.z = Math.PI / 2;
  addPart(
    piece,
    createBox(0.66, 0.08, 0.34, 0.02),
    cel("#2a3d18"),
    [0.05, 0.04, 0],
  );
  addPart(
    piece,
    createCylinder(0.215, 0.215, 0.09, 18),
    cel(palette.acid),
    [-0.1, 0.72, 0],
  );
  const shaft = createCylinder(0.17, 0.17, 0.02, 16);
  addPart(piece, shaft, cel(palette.ink), [-0.1, 0.765, 0]);
}

function buildToaster(piece: Thing): void {
  addPart(
    piece,
    createBox(0.78, 0.44, 0.36, 0.09),
    cel("#b9c6cc"),
    [0, 0.27, 0],
  );
  addPart(
    piece,
    createBox(0.82, 0.08, 0.4, 0.02),
    cel(palette.iron),
    [0, 0.05, 0],
  );
  const bread: FlatPoint[] = [
    [-0.13, 0],
    [0.13, 0],
    [0.13, 0.2],
    [0.17, 0.27],
    [0.1, 0.34],
    [-0.1, 0.34],
    [-0.17, 0.27],
    [-0.13, 0.2],
  ];
  for (const [x, z, burn] of [
    [-0.17, 0.02, "#d99a4e"],
    [0.18, -0.06, "#5a3218"],
  ] as const) {
    addPart(piece, createSlab(bread, 0.08), cel(burn), [x, 0.42, z]);
  }
  addPart(
    piece,
    createBox(0.07, 0.07, 0.14, 0.02),
    cel(palette.ink),
    [0.42, 0.36, 0.02],
  );
  const knob = createCylinder(0.06, 0.06, 0.05, 14);
  lay(addPart(piece, knob, cel(palette.red), [0.24, 0.2, 0.19]));
  addDecal(
    piece,
    createPanel(0.36, 0.035),
    cel("#7f8d95"),
    [-0.1, 0.27, 0.183],
  );
}

function buildCactus(piece: Thing): void {
  addPart(
    piece,
    createCylinder(0.24, 0.17, 0.28, 18),
    cel("#b5542c"),
    [0, 0.14, 0],
  );
  addPart(
    piece,
    createCylinder(0.27, 0.27, 0.07, 18),
    cel("#cf6a3a"),
    [0, 0.28, 0],
  );
  const green = cel("#4c8a3a");
  addPart(piece, createCapsule(0.14, 0.34, 16), green, [0, 0.58, 0]);
  for (const [side, height] of [
    [-1, 0.52],
    [1, 0.62],
  ] as const) {
    const elbow = addPart(piece, createCapsule(0.07, 0.12, 12), green, [
      side * 0.19,
      height,
      0,
    ]);
    elbow.rotation.z = Math.PI / 2;
    addPart(piece, createCapsule(0.07, 0.13, 12), green, [
      side * 0.29,
      height + 0.1,
      0,
    ]);
  }
  for (let thorn = 0; thorn < 7; thorn++) {
    const mark = createPanel(0.05, 0.018);
    const across = thorn % 2 ? 0.05 : -0.05;
    addDecal(piece, mark, flat(palette.bone), [
      across,
      0.42 + thorn * 0.055,
      0.145,
    ]);
  }
  addPart(piece, createBall(0.075, 10, 8), cel("#ff6fa0"), [0.03, 0.9, 0]);
}

function buildClock(piece: Thing): void {
  const drum = createCylinder(0.3, 0.3, 0.2, 28);
  lay(addPart(piece, drum, cel(palette.acid), [0, 0.38, 0]));
  addPart(piece, createDisc(0.24, 28), cel(palette.bone), [0, 0.38, 0.106]);
  for (const [length, angle, width] of [
    [0.13, 0.9, 0.035],
    [0.19, -0.5, 0.026],
  ] as const) {
    const hand = addDecal(
      piece,
      createPanel(width, length),
      flat(palette.ink),
      [
        (-Math.sin(angle) * length) / 2,
        0.38 + (Math.cos(angle) * length) / 2,
        0.112,
      ],
    );
    hand.rotation.z = angle;
  }
  for (const side of [-1, 1]) {
    const bell = addPart(piece, createBall(0.12, 14, 8), cel(palette.steel), [
      side * 0.19,
      0.7,
      0,
    ]);
    bell.scale.y = 0.75;
    addRod(
      piece,
      new Vector3(side * 0.16, 0.14, 0),
      new Vector3(side * 0.24, 0, 0.02),
      0.032,
      cel(palette.iron),
    );
  }
  addPart(
    piece,
    createBox(0.05, 0.14, 0.05, 0.01),
    cel(palette.iron),
    [0, 0.74, 0],
  );
}

/** Home-made. The labels say vinegar. */
function buildBottles(piece: Thing): void {
  for (const [x, z, color, height] of [
    [-0.27, 0, "#3f7a3a", 0.44],
    [0.02, 0.04, "#8a4a1f", 0.5],
    [0.3, -0.02, "#3f7a3a", 0.42],
  ] as const) {
    const glass = cel(color);
    addPart(piece, createCylinder(0.12, 0.12, height, 16), glass, [
      x,
      height / 2,
      z,
    ]);
    addPart(piece, createCylinder(0.045, 0.115, 0.12, 14), glass, [
      x,
      height + 0.06,
      z,
    ]);
    addPart(piece, createCylinder(0.045, 0.045, 0.14, 12), glass, [
      x,
      height + 0.18,
      z,
    ]);
    addPart(piece, createCylinder(0.05, 0.05, 0.06, 12), cel("#c9a06a"), [
      x,
      height + 0.27,
      z,
    ]);
    addPart(piece, createCylinder(0.125, 0.125, 0.19, 16), cel(palette.bone), [
      x,
      height * 0.45,
      z,
    ]);
  }
}

function buildCans(piece: Thing): void {
  for (const [x, y] of [
    [-0.21, 0],
    [0.21, 0],
    [0, 0.38],
  ] as const) {
    const [body, band] = [cel("#b9c6cc"), cel(palette.red)];
    addPart(piece, createCylinder(0.19, 0.19, 0.37, 20), body, [
      x,
      y + 0.185,
      0,
    ]);
    addPart(piece, createCylinder(0.196, 0.196, 0.24, 20), band, [
      x,
      y + 0.185,
      0,
    ]);
    addDecal(piece, createDisc(0.075, 14), flat(palette.bone), [
      x,
      y + 0.185,
      0.2,
    ]);
  }
}

/** Gherkins. Nobody in the gang talks about it. */
function buildJar(piece: Thing): void {
  addPart(
    piece,
    createCylinder(0.28, 0.28, 0.54, 24),
    cel("#b8d08a"),
    [0, 0.29, 0],
  );
  for (const [x, turn] of [
    [-0.14, 0.12],
    [0.02, -0.08],
    [0.16, 0.1],
  ] as const) {
    const gherkin = createCapsule(0.065, 0.26, 12);
    const part = addPart(piece, gherkin, cel("#557f28"), [x, 0.29, 0.215]);
    part.rotation.z = turn;
  }
  addPart(
    piece,
    createCylinder(0.24, 0.27, 0.07, 24),
    cel("#b8d08a"),
    [0, 0.59, 0],
  );
  addPart(
    piece,
    createCylinder(0.27, 0.27, 0.13, 24),
    cel("#a3271f"),
    [0, 0.68, 0],
  );
}

function buildLamp(piece: Thing): void {
  addPart(
    piece,
    createCylinder(0.2, 0.25, 0.08, 20),
    cel("#8a5aa8"),
    [0, 0.04, 0],
  );
  addPart(piece, createBall(0.13, 16, 10), cel("#8a5aa8"), [0, 0.2, 0]);
  addPart(
    piece,
    createCylinder(0.035, 0.035, 0.24, 10),
    cel(palette.iron),
    [0, 0.4, 0],
  );
  addPart(
    piece,
    createCylinder(0.17, 0.36, 0.36, 22),
    cel("#f2c43a"),
    [0, 0.66, 0],
  );
  addPart(
    piece,
    createCylinder(0.365, 0.365, 0.045, 22),
    cel("#b0402a"),
    [0, 0.49, 0],
  );
}

/** Heavy, locked and empty. */
function buildSafe(piece: Thing): void {
  addPart(
    piece,
    createBox(0.72, 0.68, 0.44, 0.04),
    cel("#4f6070"),
    [0, 0.38, 0],
  );
  addPart(
    piece,
    createBox(0.54, 0.5, 0.05, 0.02),
    cel("#6d8090"),
    [-0.03, 0.38, 0.23],
  );
  const dial = createCylinder(0.11, 0.11, 0.07, 20);
  lay(addPart(piece, dial, cel(palette.bone), [-0.1, 0.4, 0.28]));
  addDecal(
    piece,
    createPanel(0.025, 0.09),
    flat(palette.red),
    [-0.1, 0.45, 0.32],
  );
  addPart(
    piece,
    createBox(0.05, 0.2, 0.06, 0.01),
    cel(palette.acid),
    [0.13, 0.4, 0.28],
  );
  for (const side of [-1, 1]) {
    const foot = createBox(0.12, 0.05, 0.3, 0.01);
    addPart(piece, foot, cel(palette.ink), [side * 0.26, 0.025, 0]);
  }
}

/** Has seen things. */
function buildTeddy(piece: Thing): void {
  const fur = cel("#a4713a");
  const pale = cel("#dcb47a");
  const belly = addPart(piece, createBall(0.23, 18, 12), fur, [0, 0.25, 0]);
  belly.scale.y = 1.05;
  const patch = addPart(piece, createBall(0.16, 14, 10), pale, [0, 0.25, 0.1]);
  patch.scale.y = 1.1;
  addPart(piece, createBall(0.2, 18, 12), fur, [0, 0.6, 0.02]);
  addPart(piece, createBall(0.09, 12, 8), pale, [0, 0.55, 0.18]);
  addPart(piece, createBall(0.035, 8, 6), cel(palette.ink), [0, 0.58, 0.26]);
  for (const side of [-1, 1]) {
    addPart(piece, createBall(0.085, 12, 8), fur, [side * 0.16, 0.77, 0]);
    const arm = addPart(piece, createCapsule(0.075, 0.14, 12), fur, [
      side * 0.25,
      0.34,
      0.04,
    ]);
    arm.rotation.z = side * 0.75;
    addPart(piece, createBall(0.11, 12, 8), fur, [side * 0.18, 0.1, 0.16]);
  }
  addDecal(
    piece,
    createDisc(0.032, 10),
    flat(palette.ink),
    [-0.08, 0.66, 0.215],
  );
  // The other eye is a cross of thread.
  for (const turn of [-1, 1]) {
    const thread = createPanel(0.09, 0.02);
    addDecal(
      piece,
      thread,
      flat(palette.ink),
      [0.085, 0.66, 0.217],
    ).rotation.z = turn * 0.78;
  }
}

function buildKettle(piece: Thing): void {
  const enamel = cel("#c9402a");
  const body = addPart(piece, createBall(0.3, 24, 14), enamel, [0, 0.29, 0]);
  body.scale.y = 0.9;
  addPart(
    piece,
    createCylinder(0.16, 0.2, 0.06, 20),
    cel(palette.iron),
    [0, 0.55, 0],
  );
  addPart(piece, createBall(0.05, 10, 8), cel(palette.ink), [0, 0.62, 0]);
  addRod(
    piece,
    new Vector3(-0.2, 0.32, 0),
    new Vector3(-0.48, 0.56, 0),
    [0.085, 0.045],
    enamel,
  );
  const handle = createRing(0.27, 0.032, 8, 24);
  addPart(piece, handle, cel(palette.iron), [0, 0.6, -0.02]);
  for (const [x, y] of [
    [-0.1, 0.33],
    [0.09, 0.24],
    [0.14, 0.4],
  ] as const) {
    const dot: FlatPoint[] = [
      [-0.045, 0],
      [0, 0.045],
      [0.045, 0],
      [0, -0.045],
    ];
    addDecal(piece, createCutout(dot), cel(palette.bone), [x, y, 0.3]);
  }
}

export const buildGood: Readonly<Record<Good, (piece: Thing) => void>> = {
  RADIO: buildRadio,
  GNOME: buildGnome,
  FISH: buildFish,
  BOOT: buildBoot,
  TOASTER: buildToaster,
  CACTUS: buildCactus,
  CLOCK: buildClock,
  BOTTLES: buildBottles,
  CANS: buildCans,
  JAR: buildJar,
  LAMP: buildLamp,
  SAFE: buildSafe,
  TEDDY: buildTeddy,
  KETTLE: buildKettle,
};
