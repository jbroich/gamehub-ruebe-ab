import { Group, type Object3D } from "three";
import type { Scrapyard } from "../../../shared/minigames/scrap-magnet.ts";
import { containerColors } from "../district/market.ts";
import {
  addContainer,
  addLamp,
  createHazardStripes,
} from "../district/props.ts";
import { addTires, addWreck } from "../district/scrapyard.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import { addSunset } from "../minigame/yard-props.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { buildCube, buildPress, pressHalfDepth, pressSides } from "./press.ts";

const fieldColor = "#d2b98f";
/** Still red, but they never go away, and the magnet does. */
const pressTone = createTone("setting", "#8f4a3c");
/** Of whatever is piled up behind the yard, and of the crane as well */
export const wreckTone = createTone("surroundings", "#6b4a5a");

/** Everything that stands still in the scrapyard behind the market. */
export function buildWreckYard(yard: Object3D, { plan }: Scrapyard): void {
  addSunset(yard, { backZ: -24 });
  addMountains(yard);
  // All of this was built for the smaller yard, and moves back for a larger one.
  const behind = new Group();
  behind.position.z = 3.3 - plan.halfDepth;
  yard.add(behind);
  const ground = createPanel(90, 60);
  layDown(addPart(yard, ground, cel("#a9805a"), [0, 0, 6]));
  // Brighter than whatever lies on it and whoever runs over it
  const field = createPanel(2 * plan.halfWidth + 0.3, 2 * plan.halfDepth + 0.3);
  layDown(addPart(yard, field, cel(fieldColor), [0, 0.002, 0]));
  addDirt(yard);
  addBorder(yard, plan);
  const goals = giveTone(addGroup(yard), pressTone);
  for (const side of pressSides) buildPress(goals, plan, side);
  addHeap(behind);
  addWrecks(behind);
  addLamp(behind, -9.9, -3.2);
  addContainer(behind, [-13.4, 0, -6.5], 4.2, containerColors.teal);
  addContainer(behind, [-12.6, 1.5, -6.6], 3.8, containerColors.orange);
  const left = -plan.halfWidth - 3.1;
  addStandingBarrel(yard, [left, 0, 1.2]);
  addStandingBarrel(yard, [left - 0.6, 0, 2]);
}

/** Seen from far away, scrap is just another kind of mountain. */
function addMountains(yard: Object3D): void {
  for (const [z, color, corners] of [
    [
      -21,
      "#7a2c26",
      [
        [-34, 0],
        [-27, 5.5],
        [-22, 4.2],
        [-17, 7.4],
        [-11, 4.6],
        [-5, 6.2],
        [1, 3.6],
        [8, 7],
        [13, 5],
        [19, 8],
        [27, 4.4],
        [34, 0],
      ],
    ],
    [
      -17,
      "#4a1f2a",
      [
        [-30, 0],
        [-24, 3.4],
        [-19, 2.6],
        [-13, 4.8],
        [-8, 2.4],
        [-2, 3],
        [4, 2],
        [10, 4.2],
        [16, 2.8],
        [22, 5],
        [30, 0],
      ],
    ],
  ] as const) {
    const shape = createCutout(corners as readonly FlatPoint[]);
    addDecal(yard, shape, flat(color), [0, 0, z]);
  }
}

/** Oil, puddles and the tracks of whatever was towed in here. */
function addDirt(yard: Object3D): void {
  const { between } = createRandom(31);
  for (const [x, z, size, color] of [
    [-2.6, -1.9, 0.9, "#bb9f76"],
    [3.6, 1.7, 1.1, "#bb9f76"],
    [0.4, 2.4, 0.55, "#bb9f76"],
    [5.2, -2.2, 0.6, "#bb9f76"],
    [-4.1, 2.5, 0.7, "#bb9f76"],
    [-2.2, 5.5, 1.5, "#7d5a42"],
    [5.4, 5.6, 1.2, "#7d5a42"],
  ] as const) {
    const corners = Array.from({ length: 12 }, (_, corner): FlatPoint => {
      const angle = (corner / 12) * 2 * Math.PI;
      const radius = size * between(0.62, 1.12);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.62];
    });
    const place: Position = [x, 0.004, z];
    layDown(addDecal(yard, createCutout(corners), flat(color), place));
  }
  const track = flat("#bfa47b");
  for (const [z, slope] of [
    [0.9, 0.12],
    [1.9, 0.12],
  ] as const) {
    for (let mark = 0; mark < 30; mark++) {
      const x = (mark / 29 - 0.5) * 12.6;
      const place: Position = [x, 0.003, z - 1.6 + x * slope];
      layDown(addDecal(yard, createPanel(0.2, 0.34), track, place));
    }
  }
}

/** Low in front, so that nobody disappears behind it. */
function addBorder(
  yard: Object3D,
  { halfWidth, halfDepth }: Scrapyard["plan"],
): void {
  const width = 2 * halfWidth + 0.3;
  const curb = createBox(width, 0.16, 0.24, 0.03);
  const front = halfDepth + 0.14;
  addPart(yard, curb, cel(palette.concrete), [0, 0.08, front]);
  const stripes = flat("#ffffff", {
    drawing: createHazardStripes(width, 0.24, 40),
  });
  const top = createPanel(width, 0.24);
  layDown(addDecal(yard, top, stripes, [0, 0.166, front]));
  const blockCount = Math.round((2 * halfWidth) / 1.9);
  const spacing = (2 * halfWidth + 0.24) / blockCount;
  for (let block = 0; block < blockCount; block++) {
    const x = (block - (blockCount - 1) / 2) * spacing;
    const wall = addThing(yard, [x, 0, -halfDepth - 0.3]);
    const color = cel(block % 2 ? "#9fada6" : palette.concrete);
    const length = spacing - 0.06;
    addPart(wall, createBox(length, 0.24, 0.52, 0.04), color, [0, 0.12, 0]);
    addPart(wall, createBox(length, 0.5, 0.26, 0.05), color, [0, 0.45, 0]);
  }
  // Next to the presses
  const [inner, outer] = [pressHalfDepth + 0.35, halfDepth];
  const length = outer - inner;
  for (const side of pressSides) {
    for (const z of [-(inner + outer) / 2, (inner + outer) / 2]) {
      const wall = addThing(yard, [side * (halfWidth + 0.3), 0, z]);
      const color = cel(z < 0 ? "#9fada6" : palette.concrete);
      addPart(wall, createBox(0.52, 0.24, length, 0.04), color, [0, 0.12, 0]);
      addPart(wall, createBox(0.26, 0.5, length, 0.05), color, [0, 0.45, 0]);
    }
  }
}

/** What nobody wants to press anymore. */
function addHeap(yard: Object3D): void {
  const { between, pick } = createRandom(77);
  const [heapX, heapZ] = [-0.7, -5.7];
  const colors = ["#8fa3a8", "#c97a3c", "#a8442a", "#5f7a80", "#c48a2e"];
  for (let piece = 0; piece < 46; piece++) {
    const share = piece / 46;
    const radius = 1.5 * (1 - share) + 0.1;
    const angle = piece * 2.4;
    const thing = addThing(yard, [
      heapX + Math.cos(angle) * radius,
      0.16 + share * 1.5,
      heapZ + Math.sin(angle) * radius * 1.25,
    ]);
    thing.rotation.set(between(-0.7, 0.7), between(0, 3), between(-0.7, 0.7));
    const paint = cel(pick(colors));
    if (piece % 5 === 0) {
      addPart(thing, createRing(0.28, 0.11, 8, 18), cel(palette.rubber));
    } else if (piece % 5 === 1) {
      addPart(thing, createCylinder(0.1, 0.1, between(0.8, 1.4), 12), paint);
    } else {
      const size = [between(0.4, 0.95), between(0.08, 0.4)] as const;
      const block = createBox(size[0], size[1], between(0.35, 0.7), 0.03);
      addPart(thing, block, paint);
    }
  }
}

function addWrecks(yard: Object3D): void {
  const row = -5.6;
  addWreck(yard, [-6.7, 0, row], 0.1, "#5f7a80");
  addWreck(yard, [-6.6, 0.72, row], -0.12, "#a8442a");
  addWreck(yard, [-3.7, 0, row - 0.1], -0.08, "#c48a2e");
  addWreck(yard, [-3.7, 0.72, row - 0.1], 0.14, "#56708c");
  addWreck(yard, [-3.8, 1.44, row - 0.1], -0.05, "#8c5a34");
  addWreck(yard, [5.2, 0, row], 0.12, "#7a8a3f");
  addWreck(yard, [5.1, 0.72, row], -0.1, "#9a4a30");
  addWreck(yard, [8.3, 0, row - 0.2], 0.06, "#56708c");
  addWreck(yard, [8.4, 0.72, row - 0.2], 0.18, "#c48a2e");
  addWreck(yard, [8.2, 1.44, row - 0.2], -0.08, "#a8442a");
  addTires(yard, -5.1, -4.6, 3);
  addTires(yard, 3.3, -5, 4);
  addTires(yard, 6.8, -4.6, 3);
  addTires(yard, 10.4, 2.4, 4);
  for (const [index, place] of (
    [
      [2.2, 0.35, -5.4],
      [3.9, 0.35, -6.4],
      [10.2, 0.35, 0.4],
    ] as const
  ).entries()) {
    buildCube(addThing(yard, place, index * 0.7), index);
  }
}
