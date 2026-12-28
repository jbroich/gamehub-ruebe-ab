import { type Object3D, Vector3 } from "three";
import {
  barrelHockey,
  type Rink,
} from "../../../shared/minigames/barrel-hockey.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, addThing, layDown } from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { addFishMark, buildFish } from "./fish.ts";
import {
  boardHeight,
  boardWidth,
  floorY,
  goalHeight,
  teamColors,
  wallZ,
} from "./measures.ts";

const { goalDepth } = barrelHockey;

/** Where the fish hang that count the goals, by team. */
export function findHookPlace(team: number, goal: number): Vector3 {
  const side = team === 0 ? -1 : 1;
  return new Vector3(side * (1.35 + goal * 0.62), 2.75, wallZ + 0.42);
}

/** The cold store after closing time. Nothing in here moves. */
export function buildColdStore(
  store: Object3D,
  rink: Rink,
  /** The team of the own player, or nothing for whoever only watches. */
  ownTeam: 0 | 1 | undefined,
): void {
  const { halfWidth } = rink;
  addHall(store);
  addIce(store, rink);
  if (ownTeam !== undefined) addWay(store, rink, ownTeam);
  addBoards(store, rink);
  addGoal(store, rink, 0);
  addGoal(store, rink, 1);
  addHooks(store);
  addShelves(store, -halfWidth - 0.6);
  addShelves(store, halfWidth + 0.6);
  for (const x of [-4, 4]) {
    addHangingLamp(store, [x, 5.4, -3.6], floorY).castShadow = false;
  }
}

function addHall(store: Object3D): void {
  const wall = createPanel(60, 16);
  addPart(store, wall, cel("#2f6a80"), [0, floorY + 8, wallZ]);
  const floor = createPanel(60, 40);
  layDown(addPart(store, floor, cel("#2b5468"), [0, floorY, 6]));
  // Panels of steel, and frost in the corners of all of them.
  for (let panel = 0; panel < 15; panel++) {
    const x = -21 + panel * 3;
    const seam = createBox(0.1, 14, 0.08, 0.01);
    addPart(store, seam, cel("#245468"), [x, floorY + 7, wallZ + 0.04]);
    for (const [corner, turn] of [
      [0.08, 0],
      [2.92, Math.PI / 2],
    ] as const) {
      const frost: FlatPoint[] = [
        [0, 0],
        [0.85, 0],
        [0.42, 0.16],
        [0.3, 0.42],
        [0.12, 0.5],
        [0, 0.95],
      ];
      const part = addDecal(store, createCutout(frost), cel("#a9d3d8"), [
        x + corner,
        floorY + 0.5,
        wallZ + 0.02,
      ]);
      part.rotation.z = turn;
    }
  }
  const skirting = createBox(60, 0.5, 0.2, 0.02);
  addPart(store, skirting, cel("#1d4256"), [0, floorY + 0.25, wallZ + 0.1]);
  addDoor(store, -8.6);
  addDoor(store, 8.6);
  addCooler(store, -4.6);
  addCooler(store, 4.6);
}

/** Thick, with a wheel to open it. Nobody gets out before it is over. */
function addDoor(store: Object3D, x: number): void {
  const door = addThing(store, [x, floorY, wallZ + 0.1]);
  addPart(door, createBox(3, 3.7, 0.24, 0.05), cel("#1d3f50"), [0, 1.85, 0]);
  addPart(door, createBox(2.5, 3.3, 0.2, 0.06), cel("#c3d2cf"), [0, 1.7, 0.14]);
  const ring = createRing(0.34, 0.05, 8, 24);
  addPart(door, ring, cel(palette.red), [0.55, 1.7, 0.36]);
  for (const angle of [0, Math.PI / 2]) {
    const spoke = createBox(0.66, 0.06, 0.05, 0.01);
    const part = addPart(door, spoke, cel(palette.red), [0.55, 1.7, 0.36]);
    part.rotation.z = angle + 0.4;
  }
  for (const y of [0.6, 2.8]) {
    const hinge = createBox(0.3, 0.34, 0.16, 0.03);
    addPart(door, hinge, cel(palette.steel), [-1.2, y, 0.28]);
  }
}

/** Blows the whole night, and icicles grow on it. */
function addCooler(store: Object3D, x: number): void {
  const cooler = addThing(store, [x, 5.3, wallZ + 0.6]);
  addPart(cooler, createBox(3.2, 1.1, 1, 0.05), cel("#b4c6c4"));
  for (const side of [-0.78, 0.78]) {
    const grille = createCylinder(0.42, 0.42, 0.06, 26);
    const part = addPart(cooler, grille, cel("#16303e"), [side, 0, 0.52]);
    part.rotation.x = Math.PI / 2;
    const hub = createCylinder(0.12, 0.12, 0.1, 14);
    addPart(cooler, hub, cel(palette.steel), [side, 0, 0.55]).rotation.x =
      Math.PI / 2;
    for (let blade = 0; blade < 4; blade++) {
      const shape = createBox(0.3, 0.13, 0.03, 0.01);
      const angle = (blade / 4) * 2 * Math.PI + side;
      const place = [
        side + Math.cos(angle) * 0.22,
        Math.sin(angle) * 0.22,
        0.56,
      ] as const;
      addPart(cooler, shape, cel("#7f9ba3"), place).rotation.z = angle;
    }
  }
  const { between } = createRandom(Math.round(x * 10) + 60);
  for (let icicle = 0; icicle < 9; icicle++) {
    const length = between(0.25, 0.7);
    const cone = createCone(0.07, length, 7);
    const part = addPart(cooler, cone, cel("#d8f0f0"), [
      -1.45 + icicle * 0.36,
      -0.55 - length / 2,
      between(0.1, 0.42),
    ]);
    part.rotation.x = Math.PI;
  }
}

function addIce(
  store: Object3D,
  { halfWidth, halfDepth, goalHalfWidth }: Rink,
): void {
  const length = 2 * (halfWidth + goalDepth);
  const slab = createBox(2 * halfWidth, 0.3, 2 * halfDepth, 0.02);
  const ice = cel("#b9dfe6");
  addPart(store, slab, ice, [0, -0.15, 0]);
  // The ice goes on inside of the goals.
  const tongue = createBox(length, 0.28, 2 * goalHalfWidth, 0.02);
  addPart(store, tongue, ice, [0, -0.142, 0]);
  addHalves(store, halfWidth, halfDepth);
  const { between } = createRandom(71);
  for (let shine = 0; shine < 26; shine++) {
    const size = between(0.4, 1.5);
    const streak: FlatPoint[] = [
      [0, 0],
      [size, 0],
      [size * 0.72, 0.09],
      [-size * 0.28, 0.09],
    ];
    const place = [
      between(-halfWidth + 0.4, halfWidth - 1.6),
      0.004,
      between(-halfDepth + 0.2, halfDepth - 0.3),
    ] as const;
    const paint = cel(shine % 3 ? "#d6f0f2" : "#9cccd8");
    const part = layDown(addDecal(store, createCutout(streak), paint, place));
    part.rotation.z = between(-0.35, 0.35);
  }
  const line = (x: number, width: number, color: string) => {
    const panel = createPanel(width, 2 * halfDepth);
    layDown(addDecal(store, panel, flat(color), [x, 0.007, 0]));
  };
  line(0, 0.12, "#c9402a");
  for (const [team, { stripe }] of teamColors.entries()) {
    const side = team === 0 ? -1 : 1;
    // In front of its goal, everybody sees whose it is.
    const area = Array.from({ length: 25 }, (_, corner): FlatPoint => {
      const angle = (corner / 24 - 0.5) * Math.PI;
      return [
        -side * Math.cos(angle) * 1.15,
        Math.sin(angle) * (goalHalfWidth - 0.1),
      ];
    });
    const paint = flat(stripe, { opacity: 0.42 });
    const place = [side * halfWidth, 0.006, 0] as const;
    layDown(addDecal(store, createCutout(area), paint, place));
    line(side * (halfWidth - 0.05), 0.1, stripe);
  }
  const ring = createRing(1.15, 0.06, 4, 44);
  const chalk = flat("#c9402a");
  layDown(addDecal(store, ring, chalk, [0, 0.008, 0])).scale.z = 0.05;
  layDown(addDecal(store, createDisc(0.13, 18), chalk, [0, 0.009, 0]));
}

/**
 * Every half has the color of whoever has to defend it. The right one is striped
 * as well, like the scarves of its team.
 */
function addHalves(
  store: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  for (const team of teamColors.keys()) {
    const side = team === 0 ? -1 : 1;
    const half = createPanel(halfWidth, 2 * halfDepth);
    const paint = cel(team === 0 ? "#9ad0e4" : "#e9a39a");
    const place = [(side * halfWidth) / 2, 0.002, 0] as const;
    layDown(addDecal(store, half, paint, place));
    if (team === 0) continue;
    const dark = flat(teamColors[1].main, { opacity: 0.16 });
    for (let x = 0.75; x < halfWidth; x += 1.3) {
      const bar = createPanel(0.5, 2 * halfDepth);
      layDown(addDecal(store, bar, dark, [x, 0.003, 0]));
    }
  }
}

/** Arrows on the ice, so that nobody has to ask which goal is theirs. */
function addWay(store: Object3D, { halfWidth }: Rink, ownTeam: 0 | 1): void {
  const side = ownTeam === 0 ? 1 : -1;
  const arrow: FlatPoint[] = [
    [-0.45, -0.8],
    [0.05, -0.8],
    [0.6, 0],
    [0.05, 0.8],
    [-0.45, 0.8],
    [0.1, 0],
  ];
  // Seen from above, a shape has to run around in the same direction.
  const turned = arrow.map(([x, y]): FlatPoint => [-x, -y]);
  const paint = flat(palette.acid, { opacity: 0.75 });
  for (let step = 0; step < 3; step++) {
    const x = side * (halfWidth * 0.32 + step * 0.95);
    const shape = createCutout(side > 0 ? arrow : turned);
    layDown(addDecal(store, shape, paint, [x, 0.0065, 0]));
  }
}

/** Whoever built this had more tape than wood. */
function addBoards(
  store: Object3D,
  { halfWidth, halfDepth, goalHalfWidth }: Rink,
): void {
  const wood = cel("#8fb3ba");
  const stripes = createHazardStripes(2 * halfWidth, 0.16, 46);
  for (const side of [-1, 1]) {
    const length = 2 * halfWidth + 2 * boardWidth;
    const z = side * (halfDepth + boardWidth / 2);
    const height = boardHeight - floorY;
    const y = (boardHeight + floorY) / 2;
    const board = addThing(store, [0, 0, z]);
    addPart(board, createBox(length, height, boardWidth, 0.04), wood, [
      0,
      y,
      0,
    ]);
    for (const [team, { stripe }] of teamColors.entries()) {
      const half = (length + 0.06) / 2;
      const cap = createBox(half, 0.13, boardWidth + 0.08, 0.03);
      const x = ((team === 0 ? -1 : 1) * half) / 2;
      addPart(board, cap, cel(stripe), [x, boardHeight, 0]);
    }
    const strip = createPanel(length, 0.16);
    const tape = cel("#ffffff", { drawing: stripes, isPulledForward: true });
    addDecal(board, strip, tape, [0, 0.12, boardWidth / 2 + 0.006]);
    // Next to the goals, in the corners
    for (const end of [-1, 1]) {
      const depth = halfDepth - goalHalfWidth;
      const corner = addThing(store, [
        end * (halfWidth + boardWidth / 2),
        0,
        side * (goalHalfWidth + depth / 2),
      ]);
      const block = createBox(boardWidth, height, depth, 0.04);
      addPart(corner, block, wood, [0, y, 0]);
      const top = createBox(boardWidth + 0.08, 0.13, depth, 0.03);
      const { stripe } = teamColors[end < 0 ? 0 : 1];
      addPart(corner, top, cel(stripe), [0, boardHeight, 0]);
    }
  }
}

/** An open container, painted in the colors of whoever has to defend it. */
function addGoal(
  store: Object3D,
  { halfWidth, goalHalfWidth }: Rink,
  team: 0 | 1,
): void {
  const side = team === 0 ? -1 : 1;
  const { main, stripe } = teamColors[team];
  const goal = addThing(store, [side * halfWidth, 0, 0]);
  const middleX = side * (goalDepth / 2 + 0.1);
  const wall = cel(stripe);
  const frame = cel(main);
  const back = createBox(0.12, goalHeight, 2 * goalHalfWidth + 0.3, 0.03);
  addPart(goal, back, wall, [
    side * (goalDepth + 0.2),
    goalHeight / 2 + floorY / 2,
    0,
  ]);
  for (const end of [-1, 1]) {
    const flankHeight = end > 0 ? 0.75 : goalHeight;
    const z = end * (goalHalfWidth + 0.1);
    const flank = createBox(goalDepth + 0.1, flankHeight, 0.14, 0.03);
    addPart(goal, flank, wall, [middleX, flankHeight / 2 + floorY / 2, z]);
    for (let rib = 0; rib < 5; rib++) {
      const post = createBox(0.1, flankHeight - 0.1, 0.06, 0.01);
      addPart(goal, post, frame, [
        side * (0.3 + rib * 0.36),
        flankHeight / 2 + floorY / 2,
        z + 0.09,
      ]);
    }
    const post = createCylinder(0.15, 0.15, goalHeight + 0.3, 20);
    addPart(goal, post, frame, [0, goalHeight / 2 - 0.05, end * goalHalfWidth]);
    for (const y of [0.35, 0.95, 1.55]) {
      const band = createCylinder(0.165, 0.165, 0.2, 20);
      addPart(goal, band, wall, [0, y, end * goalHalfWidth]);
    }
    const tip = createBall(0.2, 14, 10);
    addPart(goal, tip, wall, [0, goalHeight + 0.18, end * goalHalfWidth]);
  }
  const from = new Vector3(0, goalHeight, -goalHalfWidth);
  const to = new Vector3(0, goalHeight, goalHalfWidth);
  addRod(goal, from, to, 0.16, wall);
  // A net that once held oranges
  for (let string = 1; string < 9; string++) {
    const z = -goalHalfWidth + (string / 9) * 2 * goalHalfWidth;
    addRod(
      goal,
      new Vector3(0, goalHeight - 0.05, z),
      new Vector3(side * (goalDepth + 0.1), goalHeight - 0.35, z),
      0.018,
      cel(palette.orange),
    );
  }
  for (let string = 1; string < 4; string++) {
    const share = string / 4;
    const x = side * goalDepth * share;
    const y = goalHeight - 0.05 - 0.3 * share;
    addRod(
      goal,
      new Vector3(x, y, -goalHalfWidth),
      new Vector3(x, y, goalHalfWidth),
      0.018,
      cel(palette.orange),
    );
  }
}

/** Every goal is worth a herring. Here they hang for everybody to count. */
function addHooks(store: Object3D): void {
  for (const [team, { main, stripe }] of teamColors.entries()) {
    const place = findHookPlace(team, 2);
    const board = addThing(store, [place.x, 0, wallZ + 0.16]);
    const width = 3.5;
    addPart(
      board,
      createBox(width + 0.2, 1.75, 0.12, 0.04),
      cel(main),
      [0, 2.35, 0],
    );
    addPart(
      board,
      createBox(width, 1.55, 0.06, 0.03),
      cel(stripe),
      [0, 2.35, 0.06],
    );
    for (let goal = 0; goal < barrelHockey.goalsToWin; goal++) {
      const { x, y } = findHookPlace(team, goal);
      addFishMark(store, [x, y - 0.42, wallZ + 0.262]);
    }
    const rail = createCylinder(0.035, 0.035, width - 0.1, 8);
    addPart(board, rail, cel(palette.steel), [0, 2.9, 0.26]).rotation.z =
      Math.PI / 2;
  }
}

function addShelves(store: Object3D, x: number): void {
  const side = Math.sign(x);
  const { pick } = createRandom(side > 0 ? 14 : 41);
  const colors = [palette.plank, "#7fb0bd", palette.palePlank, "#5c94a6"];
  addCrate(store, [x + side * 2.9, floorY, -4.6], 1.3, 0.12, pick(colors));
  addCrate(store, [x + side * 2.8, floorY + 1.3, -4.7], 1.05, -0.2);
  addCrate(store, [x + side * 1.5, floorY, -4.9], 1.15, -0.1, pick(colors));
  addCrate(store, [x + side * 2.6, floorY, 3.7], 1.2, 0.3, pick(colors));
  const box = addThing(store, [x + side * 1.45, floorY + 1.15, -4.9], 0.2);
  addPart(box, createBox(1, 0.4, 0.8, 0.02), cel("#d9ecec"), [0, 0.2, 0]);
  for (let fish = 0; fish < 4; fish++) {
    const herring = addThing(box, [-0.3 + fish * 0.2, 0.44, 0.05]);
    herring.rotation.set(Math.PI / 2, 0, 0.2 * (fish - 1.5));
    buildFish(herring);
  }
}
