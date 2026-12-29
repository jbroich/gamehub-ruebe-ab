import { type Object3D, Vector3 } from "three";
import type { YardPlan } from "../../../shared/minigames/guard-dog.ts";
import type { Spot } from "../../../shared/minigames/leash.ts";
import {
  addCrate,
  addLamp,
  addLightOnGround,
  addNeon,
  addWheel,
} from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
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
import { createRandom } from "../shapes/random.ts";
import { writeStencil } from "../shapes/stencil.ts";
import { crownRadius, crownY, trunkRadius, wallZ } from "./measures.ts";

const shopTone = createTone("surroundings", "#66485a");
const kennelTone = createTone("setting", "#a07a66");
const grassTone = createTone("ground", "#8c9c68");

/** Behind the butcher's shop, where the good things hang. Nothing in here moves. */
export function buildButchersYard(yard: Object3D, plan: YardPlan): void {
  addGround(yard, plan);
  const around = giveTone(addGroup(yard), shopTone);
  addShop(around);
  addFence(around, plan);
  plan.anchors.forEach((anchor, dog) => addKennel(yard, anchor, dog));
  for (const tree of plan.trees) addSausageTree(yard, tree);
  for (const hydrant of plan.hydrants) addHydrant(yard, hydrant);
  for (const barrow of plan.barrows) addBarrow(yard, barrow);
  const side = plan.halfWidth + 0.9;
  addLamp(around, -side - 0.4, -4.6);
  addLamp(around, side + 0.4, -4.6);
  addCrate(around, [-side - 0.5, 0, -2.6], 1, 0.2);
  addCrate(around, [-side - 0.4, 1, -2.7], 0.8, -0.25, palette.palePlank);
  addCrate(around, [side + 0.4, 0, -2.2], 1.1, -0.3);
  addStandingBarrel(around, [side + 0.3, 0, -3.5]);
  addStandingBarrel(around, [-side - 0.3, 0, -0.9]);
}

function addGround(yard: Object3D, plan: YardPlan): void {
  const ground = createPanel(90, 40);
  layDown(addPart(yard, ground, cel("#8c9c68"), [0, 0, 5]));
  const { between, pick } = createRandom(33);
  // As far as the chain reaches, nothing grows any more.
  plan.anchors.forEach((anchor, dog) => {
    const corners = Array.from({ length: 46 }, (_, corner): FlatPoint => {
      const angle = (corner / 46) * 2 * Math.PI;
      const reach = plan.chainLength + 0.55 + between(-0.14, 0.18);
      return [Math.sin(angle) * reach, Math.cos(angle) * reach];
    });
    const earth = cel("#c9ab7c");
    const place = [anchor.x, 0.003 + dog * 0.0004, anchor.z] as const;
    layDown(addDecal(yard, createCutout(corners), earth, place));
  });
  for (let patch = 0; patch < 34; patch++) {
    const { x, z } = pick(plan.anchors);
    const angle = between(0, 2 * Math.PI);
    const distance = plan.chainLength * Math.sqrt(between(0.03, 0.95));
    const spot = createDisc(between(0.1, 0.42), 9, between(0, 3));
    const paint = cel(pick(["#bb9c6c", "#d3b88c", "#bb9c6c"]));
    const place = [
      x + Math.sin(angle) * distance,
      0.005,
      z + Math.cos(angle) * distance,
    ] as const;
    layDown(addDecal(yard, spot, paint, place)).scale.y = 0.5;
  }
  for (let tuft = 0; tuft < 40; tuft++) {
    const x = between(-plan.halfWidth - 3, plan.halfWidth + 3);
    const z = between(-4.4, 5);
    const isWorn = plan.anchors.some(
      (anchor) =>
        Math.hypot(x - anchor.x, z - anchor.z) < plan.chainLength + 0.8,
    );
    if (isWorn) continue;
    const grass = addThing(yard, [x, 0, z], between(0, 3));
    giveTone(grass, grassTone);
    for (const [offset, height, lean] of [
      [-0.07, 0.2, 0.3],
      [0, 0.3, 0],
      [0.08, 0.22, -0.35],
    ] as const) {
      const blade = createCone(0.045, height, 4);
      const color = pick(["#7f9558", "#93a765", "#768c50"]);
      const part = addPart(grass, blade, cel(color), [offset, height / 2, 0]);
      part.rotation.z = lean;
    }
  }
  addBones(yard, plan);
}

/** What is left of those who came before. */
function addBones(yard: Object3D, plan: YardPlan): void {
  const spots: readonly (readonly [Spot, number])[] = plan.anchors.flatMap(
    ({ x, z }) =>
      [
        [{ x: x - 1.5, z: z + 0.7 }, 0.5],
        [{ x: x + 1.4, z: z + 1.6 }, -0.9],
        [{ x: x - 1.2, z: z + 3.4 }, 2.1],
      ] as const,
  );
  for (const [{ x, z }, turn] of spots) {
    const bone = addThing(yard, [x, 0.06, z], turn);
    giveTone(bone, kennelTone);
    const paint = cel(palette.bone);
    const shaft = createCylinder(0.035, 0.035, 0.36, 9);
    addPart(bone, shaft, paint).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const knob = createBall(0.06, 9, 7);
        addPart(bone, knob, paint, [side * 0.19, 0, end * 0.045]);
      }
    }
  }
}

const signText = "WURST";

const signDrawing: Drawing = {
  width: 1024,
  height: 256,
  draw(context) {
    const { width, height } = this;
    context.fillStyle = "#1c1420";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "#ffd76a";
    writeStencil(context, signText, { x: width / 2, y: 52, height: 152 });
  },
};

function addShop(yard: Object3D): void {
  const shop = addThing(yard, [0, 0, wallZ]);
  const wall = createBox(70, 6.4, 1, 0.03);
  addPart(shop, wall, cel("#8c4a35"), [0, 3.2, -0.5]);
  const gutter = createBox(70, 0.3, 1.5, 0.03);
  addPart(shop, gutter, cel("#3a2430"), [0, 6.45, -0.5]);
  const { between } = createRandom(18);
  for (let brick = 0; brick < 130; brick++) {
    const shape = createPanel(between(0.3, 0.55), 0.13);
    const row = Math.floor(between(0, 26));
    const place = [between(-14, 14), 0.5 + row * 0.22, 0.006] as const;
    addDecal(shop, shape, cel(brick % 3 ? "#73392a" : "#a35c42"), place);
  }
  const skirting = createBox(70, 0.5, 0.16, 0.02);
  addPart(shop, skirting, cel("#4a3038"), [0, 0.25, 0.06]);
  for (const x of [-6.4, 6.4]) addShopWindow(shop, x);
  addDoor(shop, -10.4);
  addDoor(shop, 10.4);
  addSign(shop);
  const sky = createPanel(80, 16);
  addPart(yard, sky, flat("#4a2038"), [0, 13, wallZ - 3]).castShadow = false;
  const glow = createPanel(80, 2.6);
  const place = [0, 7.2, wallZ - 2.9] as const;
  addPart(yard, glow, flat("#96301f"), place).castShadow = false;
}

function addSign(shop: Object3D): void {
  const [width, height] = [4.4, 1.1];
  const sign = addThing(shop, [0, 3.75, 0.18]);
  addPart(
    sign,
    createBox(width + 0.24, height + 0.24, 0.24, 0.04),
    cel("#2a1c26"),
  );
  const board = createPanel(width, height);
  const paint = flat("#ffffff", { drawing: signDrawing });
  addPart(sign, board, paint, [0, 0, 0.13]).castShadow = false;
  // Bright enough to be seen from the other side of the canal.
  const sausage: readonly FlatPoint[] = [
    [-1.5, 0.42],
    [-1.62, 0.22],
    [-1.45, 0.05],
    [-0.8, -0.12],
    [0, -0.17],
    [0.8, -0.12],
    [1.45, 0.05],
    [1.62, 0.22],
    [1.5, 0.42],
    [0.8, 0.26],
    [0, 0.2],
    [-0.8, 0.26],
  ];
  addNeon(
    shop,
    [
      { points: sausage, color: palette.neonOrange, isClosed: true },
      ...[-0.7, 0, 0.7].map((x) => ({
        points: [
          [x - 0.1, 0.12],
          [x + 0.1, -0.02],
        ] as const,
        color: palette.neonYellow,
      })),
    ],
    [0, 4.75, 0.34],
    { radius: 0.05, segments: 80, sides: 8, tension: 0.4 },
  );
}

/** Light, and the silhouettes of what is for sale. */
function addShopWindow(shop: Object3D, x: number): void {
  const window = addThing(shop, [x, 0, 0]);
  const [width, height, bottom] = [4, 2.2, 1.1];
  const frame = createBox(width + 0.34, height + 0.34, 0.2, 0.03);
  addPart(window, frame, cel("#2a1c26"), [0, bottom + height / 2, 0.04]);
  const pane = createPanel(width, height);
  const light = flat(palette.windowLight);
  addPart(window, pane, light, [0, bottom + height / 2, 0.15]).castShadow =
    false;
  const rail = createPanel(width, 0.07);
  addDecal(window, rail, flat("#6b3418"), [0, bottom + height - 0.32, 0.16]);
  for (let ham = 0; ham < 6; ham++) {
    const size = ham % 2 ? 0.2 : 0.27;
    const outline: FlatPoint[] = [
      [0, 0],
      [0.05, -0.3],
      [size, -0.62],
      [size * 0.95, -0.95],
      [size * 0.4, -1.15],
      [-size * 0.4, -1.15],
      [-size * 0.95, -0.95],
      [-size, -0.62],
      [-0.05, -0.3],
    ];
    const place = [
      -width / 2 + 0.45 + ham * 0.62,
      bottom + height - 0.32,
      0.165,
    ] as const;
    addDecal(window, createCutout(outline), flat("#9a3a1c"), place);
  }
  const cross = createBox(0.1, height, 0.06, 0.01);
  addPart(window, cross, cel("#2a1c26"), [0, bottom + height / 2, 0.17]);
  addLightOnGround(shop, [0, 0.012, 1.7], 2.2, 0.45, palette.windowLight, 0.24);
}

function addDoor(shop: Object3D, x: number): void {
  const door = addThing(shop, [x, 0, 0]);
  addPart(door, createBox(1.9, 3.1, 0.2, 0.03), cel("#2a1c26"), [0, 1.5, 0.04]);
  addPart(door, createBox(1.5, 2.8, 0.1, 0.02), cel("#3f6f62"), [0, 1.4, 0.14]);
  const knob = createBall(0.08, 10, 8);
  addPart(door, knob, cel(palette.acid), [0.55, 1.35, 0.24]);
}

/** Left and right, planks that everybody has already climbed over. */
function addFence(yard: Object3D, plan: YardPlan): void {
  const { between } = createRandom(9);
  for (const side of [-1, 1]) {
    const x = side * (plan.halfWidth + 2.1);
    const fence = addThing(yard, [x, 0, -1.2]);
    for (let board = 0; board < 13; board++) {
      const height = 1.7 + between(-0.16, 0.2);
      const z = -5 + board * 0.42;
      const shape = createBox(0.09, height, 0.36, 0.01);
      const color = board % 4 ? "#7d5a3a" : "#94704a";
      const part = addPart(fence, shape, cel(color), [0, height / 2, z]);
      part.rotation.x = between(-0.05, 0.05);
    }
    for (const y of [0.5, 1.3]) {
      const rail = createBox(0.08, 0.14, 5.3, 0.01);
      addPart(fence, rail, cel("#5b4028"), [-side * 0.08, y, -2.5]);
    }
  }
}

/** Every dog has a home, and a stake that keeps it there. */
function addKennel(yard: Object3D, { x, z }: Spot, dog: number): void {
  const kennel = addThing(yard, [x, 0, z - 1.55], dog ? 0.08 : -0.05);
  giveTone(kennel, kennelTone);
  const [width, depth, height] = [2, 1.7, 1.15];
  const wood = cel(dog ? "#3f7f8c" : "#c9402a");
  const dark = cel(dog ? "#2f606b" : "#9a2f1e");
  const gable: FlatPoint[] = [
    [-width / 2, 0],
    [width / 2, 0],
    [width / 2, height],
    [0, height + 0.8],
    [-width / 2, height],
  ];
  addPart(kennel, createSlab(gable, depth), wood, [0, 0, -depth / 2]);
  for (let row = 1; row < 5; row++) {
    const line = createPanel(width, 0.035);
    addDecal(kennel, line, dark, [0, row * 0.27, depth / 2 + 0.006]);
  }
  const door: FlatPoint[] = [
    [-0.46, 0],
    [0.46, 0],
    [0.46, 0.72],
    [0.3, 0.98],
    [0, 1.1],
    [-0.3, 0.98],
    [-0.46, 0.72],
  ];
  const opening = flat("#160f1c");
  addPart(kennel, createSlab(door, 0.03), opening, [0, 0, depth / 2]);
  for (const side of [-1, 1]) {
    const length = Math.hypot(width / 2, 0.8) + 0.34;
    const roof = createBox(length, 0.12, depth + 0.4, 0.02);
    const part = addPart(kennel, roof, cel("#3a2b3c"), [
      side * (width / 4 + 0.07),
      height + 0.42,
      0,
    ]);
    part.rotation.z = -side * Math.atan2(0.8, width / 2);
  }
  // Above the door, in case somebody doubts who lives here.
  const bone = addThing(kennel, [0, height + 0.24, depth / 2 + 0.1]);
  const paint = cel(palette.bone);
  const shaft = createCylinder(0.06, 0.06, 0.5, 10);
  addPart(bone, shaft, paint).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const knob = createBall(0.095, 10, 8);
      addPart(bone, knob, paint, [side * 0.27, end * 0.075, 0]);
    }
  }
  const stake = addThing(yard, [x, 0, z]);
  const iron = cel(palette.iron);
  addPart(stake, createCylinder(0.07, 0.09, 0.55, 12), iron, [0, 0.27, 0]);
  addPart(
    stake,
    createRing(0.11, 0.035, 6, 14),
    cel(palette.steel),
    [0, 0.42, 0.08],
  );
  addPart(stake, createBall(0.12, 12, 9), cel(palette.red), [0, 0.58, 0]);
  addBowl(yard, [x + 1.55, 0, z - 0.5]);
}

function addBowl(yard: Object3D, place: Position): void {
  const bowl = addThing(yard, place);
  const steel = cel(palette.steel);
  addPart(bowl, createCylinder(0.27, 0.36, 0.2, 22), steel, [0, 0.1, 0]);
  const inside = createDisc(0.22, 20);
  layDown(addDecal(bowl, inside, cel("#4a3226"), [0, 0.203, 0]));
}

/** Grows wherever nobody asks too many questions. */
function addSausageTree(yard: Object3D, { x, z }: Spot): void {
  const tree = addThing(yard, [x, 0, z]);
  const height = crownY + 0.55;
  const stripes = 7;
  for (let stripe = 0; stripe < stripes; stripe++) {
    const color = stripe % 2 ? palette.bone : palette.red;
    const part = createCylinder(trunkRadius, trunkRadius, height / stripes, 18);
    const y = ((stripe + 0.5) * height) / stripes;
    addPart(tree, part, cel(color), [0, y, 0]);
  }
  const foot = createCylinder(0.34, 0.42, 0.14, 20);
  addPart(tree, foot, cel(palette.iron), [0, 0.07, 0]);
  const iron = cel(palette.iron);
  const ring = createRing(crownRadius * 0.94, 0.045, 8, 36);
  addPart(tree, ring, iron, [0, crownY, 0]).rotation.x = Math.PI / 2;
  for (let spoke = 0; spoke < 4; spoke++) {
    const angle = (spoke / 4) * 2 * Math.PI + 0.4;
    const rim = new Vector3(
      Math.sin(angle) * crownRadius * 0.94,
      crownY,
      Math.cos(angle) * crownRadius * 0.94,
    );
    addRod(tree, new Vector3(0, height - 0.08, 0), rim, 0.028, iron);
  }
  // On top sits what it is all about.
  const crown = [-0.42, -0.2, 0, 0.2, 0.42].map(
    (at) => new Vector3(at, height + 0.2 + at * at * 1.1, 0),
  );
  const shape = { radius: 0.13, segments: 14, sides: 10 };
  addPart(tree, createTube(crown, shape), cel("#dd5a34"));
  for (const end of [0, 4]) {
    const tip = createBall(0.13, 10, 8);
    addPart(tree, tip, cel("#dd5a34"), (crown[end] as Vector3).toArray());
  }
}

/** Dogs love it. Their chains do, too. */
function addHydrant(yard: Object3D, { x, z }: Spot): void {
  const hydrant = addThing(yard, [x, 0, z], 0.35);
  const red = cel("#2f7f92");
  const cap = cel(palette.acid);
  addPart(hydrant, createCylinder(0.34, 0.36, 0.12, 20), red, [0, 0.06, 0]);
  addPart(hydrant, createCylinder(0.22, 0.25, 0.82, 20), red, [0, 0.5, 0]);
  addPart(hydrant, createCylinder(0.29, 0.29, 0.1, 20), cap, [0, 0.92, 0]);
  const dome = addPart(hydrant, createBall(0.22, 16, 10), red, [0, 0.96, 0]);
  dome.scale.y = 0.85;
  addPart(hydrant, createCylinder(0.06, 0.08, 0.12, 8), cap, [0, 1.18, 0]);
  for (const [side, size] of [
    [-1, 0.1],
    [1, 0.1],
  ] as const) {
    const nozzle = createCylinder(size, size, 0.16, 12);
    addPart(hydrant, nozzle, cap, [side * 0.28, 0.62, 0]).rotation.z =
      Math.PI / 2;
  }
  const front = createCylinder(0.13, 0.13, 0.14, 14);
  addPart(hydrant, front, cap, [0, 0.55, 0.27]).rotation.x = Math.PI / 2;
  const puddle = createDisc(0.62, 18);
  const water = cel("#5f7f6a");
  layDown(addDecal(yard, puddle, water, [x + 0.35, 0.007, z + 0.3])).scale.y =
    0.45;
}

/** For the way home. The pile in it grows, so it is built elsewhere. */
function addBarrow(yard: Object3D, { x, z }: Spot): void {
  const barrow = addThing(yard, [x, 0, z], x > 0 ? 0.35 : -0.35);
  // Neither grass nor earth look like that, so everybody finds the way home.
  const metal = cel(palette.blue);
  const iron = cel(palette.iron);
  const wood = cel(palette.plank);
  const tray: FlatPoint[] = [
    [-0.62, 0],
    [0.62, 0],
    [0.8, 0.42],
    [-0.8, 0.42],
  ];
  addPart(barrow, createSlab(tray, 0.08), metal, [0, 0.4, 0.4]);
  addPart(barrow, createSlab(tray, 0.08), metal, [0, 0.4, -0.48]);
  addPart(barrow, createBox(1.24, 0.08, 0.92, 0.02), metal, [0, 0.42, 0]);
  for (const side of [-1, 1]) {
    const flank = createBox(0.07, 0.46, 0.92, 0.02);
    const part = addPart(barrow, flank, metal, [side * 0.71, 0.61, 0]);
    part.rotation.z = -side * 0.4;
    const from = new Vector3(side * 0.3, 0.4, -0.3);
    const to = new Vector3(side * 0.42, 0.62, -1.25);
    addRod(barrow, from, to, 0.045, wood);
    const leg = createBox(0.07, 0.4, 0.07, 0.01);
    addPart(barrow, leg, iron, [side * 0.42, 0.2, -0.34]);
  }
  const wheel = addThing(barrow, [0, 0.27, 0.72], Math.PI / 2);
  const tire = { radius: 0.27, width: 0.13, sides: 22 };
  addWheel(wheel, [0, 0, 0], tire, { radius: 0.1, width: 0.17 });
  // Whoever gets inside of it is safe, and so is what they carry.
  const ring = createRing(1.12, 0.05, 4, 40);
  const chalk = flat("#e8efdc");
  layDown(addDecal(yard, ring, chalk, [x, 0.01, z])).scale.z = 0.05;
}
