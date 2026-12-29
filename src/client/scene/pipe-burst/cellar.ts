import { type Object3D, Vector3 } from "three";
import { pipeBurst } from "../../../shared/minigames/pipe-burst.ts";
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
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";
import { type Measures, pipeY, tankLevels, teamColors } from "./measures.ts";

const copper = "#c8702e";
const oldCopper = "#7f8f6a";

const wallTone = createTone("surroundings", "#3f5f6e");

/** Below the market, where all of its water comes together. */
export function buildCellar(cellar: Object3D, measures: Measures): void {
  const { wallZ, size } = measures;
  const around = giveTone(addGroup(cellar), wallTone);
  addWalls(around, wallZ);
  addFloor(cellar, measures);
  addPump(cellar, measures);
  addTank(cellar, 0, measures);
  addTank(cellar, 1, measures);
  addWallPipes(around, wallZ);
  addSign(around, [0, 3.1, wallZ + 0.12]);
  for (const side of [-1, 1]) {
    addHangingLamp(around, [side * 2.9 * size, 4.9, wallZ + 0.7], 0);
  }
}

function addWalls(cellar: Object3D, wallZ: number): void {
  addPart(cellar, createPanel(80, 24), cel("#4f7f7a"), [0, 8, wallZ]);
  const random = createRandom(21);
  const [columnCount, rowCount] = [36, 9];
  // Only a few tiles have a color of their own. The rest is grout.
  for (let row = 0; row < rowCount; row++) {
    const line = createPanel(34, 0.03);
    addDecal(cellar, line, cel("#3b625f"), [0, row * 0.72, wallZ + 0.01]);
    for (let column = 0; column < columnCount; column++) {
      const x = (column - columnCount / 2 + (row % 2) / 2) * 0.86;
      const joint = createPanel(0.03, 0.72);
      const y = row * 0.72 + 0.36;
      addDecal(cellar, joint, cel("#3b625f"), [x, y, wallZ + 0.01]);
      if (random.between(0, 1) > 0.2) continue;
      const color = random.pick(["#5f928b", "#456f6b", "#6fa096"]);
      const tile = createPanel(0.8, 0.66);
      addDecal(cellar, tile, cel(color), [x + 0.43, y, wallZ + 0.008]);
    }
  }
  addPart(cellar, createBox(80, 0.34, 0.2, 0.04), cel("#2f4a4c"), [
    0,
    0.17,
    wallZ + 0.1,
  ]);
}

const arrow: readonly FlatPoint[] = [
  [1.5, 0],
  [0.45, 0.85],
  [0.45, 0.34],
  [-1.3, 0.34],
  [-1.3, -0.34],
  [0.45, -0.34],
  [0.45, -0.85],
];

/** One half for each team, with an arrow that says where to push. */
function addFloor(cellar: Object3D, { arena, joint, size }: Measures): void {
  const { center, halfWidth, halfDepth } = arena;
  const outside = createPanel(80, 50);
  giveTone(
    layDown(addPart(cellar, outside, cel("#525f5a"), [0, 0, 8])),
    wallTone,
  );
  const [back, front] = [center.z - halfDepth, center.z + halfDepth];
  for (const [team, colors] of [
    [0, ["#c6cdb9", "#cfd5c3"]],
    [1, ["#8b9d9c", "#95a6a4"]],
  ] as const) {
    const side = team === 0 ? -1 : 1;
    const ground = createPanel(halfWidth, front - back);
    layDown(
      addDecal(cellar, ground, cel(colors[0]), [
        (side * halfWidth) / 2,
        0.004,
        center.z,
      ]),
    );
    const slab = halfWidth / 5;
    const rowCount = Math.floor((front - back) / slab);
    for (let row = 0; row < rowCount; row++) {
      for (let column = 0; column < 5; column++) {
        if ((row + column) % 2) continue;
        const tile = createPanel(slab - 0.03, slab - 0.03);
        layDown(
          addDecal(cellar, tile, cel(colors[1]), [
            side * (column + 0.5) * slab,
            0.007,
            back + (row + 0.5) * slab,
          ]),
        );
      }
    }
    const { body, sign } = teamColors[team];
    const place = [side * 3.5 * size, joint.z - 1.75 * size] as const;
    for (const [color, scale, y] of [
      [sign, 1.13, 0.01],
      [body, 1, 0.014],
    ] as const) {
      const paint = layDown(
        addDecal(cellar, createCutout(arrow), cel(color), [
          place[0],
          y,
          place[1],
        ]),
      );
      paint.scale.setScalar(scale);
      if (side > 0) paint.rotation.z = Math.PI;
    }
  }
  for (const side of [-1, 1]) {
    const depth = front - back;
    const curb = createBox(0.22, 0.14, depth, 0.04);
    addPart(cellar, curb, cel(palette.acid), [
      side * (halfWidth + 0.12),
      0.07,
      center.z,
    ]);
  }
  const curb = createBox(2 * halfWidth + 0.46, 0.14, 0.22, 0.04);
  addPart(cellar, curb, cel(palette.acid), [0, 0.07, front + 0.12]);
}

/** Around it, the pipe swings. Its water comes from the front. */
function addPump(cellar: Object3D, { joint }: Measures): void {
  const pump = addThing(cellar, [joint.x, 0, joint.z]);
  const iron = cel(palette.iron);
  addPart(pump, createCylinder(0.98, 1.08, 0.22, 36), iron, [0, 0.11, 0]);
  const supply = createCylinder(
    pipeBurst.pipeRadius,
    pipeBurst.pipeRadius,
    6,
    30,
  );
  addPart(pump, supply, cel(copper), [0, pipeY, 3]).rotation.x = Math.PI / 2;
  for (const z of [0.9, 2.1]) {
    const flange = createCylinder(0.7, 0.7, 0.16, 30);
    addPart(pump, flange, iron, [0, pipeY, z]).rotation.x = Math.PI / 2;
  }
}

/** Made of glass, so that everybody sees how much is still missing. */
function addTank(cellar: Object3D, team: 0 | 1, { tank }: Measures): void {
  const side = team === 0 ? 1 : -1;
  const { body } = teamColors[team];
  const { fromY, toY } = tankLevels;
  const thing = addThing(cellar, [side * tank.x, 0, tank.z]);
  const paint = cel(body);
  const [height, middleY] = [toY - fromY, (toY + fromY) / 2];
  const inner = tank.radius - 0.14;
  const glass = createCylinder(inner, inner, height, 40);
  addPart(thing, glass, cel("#5f8f96"), [0, middleY, 0]);
  const foot = createCylinder(tank.radius, tank.radius + 0.08, fromY, 40);
  addPart(thing, foot, paint, [0, fromY / 2, 0]);
  // Water comes from above, so it needs a funnel.
  const funnel = createCylinder(tank.radius + 0.4, inner, 0.5, 40);
  addPart(thing, funnel, paint, [0, toY + 0.25, 0]);
  const rim = createRing(tank.radius + 0.38, 0.09, 8, 40);
  layDown(addPart(thing, rim, paint, [0, toY + 0.5, 0]));
  const hole = createDisc(tank.radius + 0.3, 40);
  layDown(addDecal(thing, hole, cel("#1c2b33"), [0, toY + 0.51, 0]));
  for (let post = 0; post < 5; post++) {
    const angle = ((post + 0.5) / 5) * 2 * Math.PI;
    const place = tank.radius - 0.06;
    addPart(thing, createCylinder(0.09, 0.09, height, 12), paint, [
      Math.sin(angle) * place,
      middleY,
      Math.cos(angle) * place,
    ]);
  }
  // One hoop for every load that fits in.
  const { fullTank } = pipeBurst;
  for (let mark = 1; mark < fullTank; mark++) {
    const y = fromY + (height * mark) / fullTank;
    const hoop = createRing(tank.radius - 0.08, 0.045, 6, 40);
    layDown(addPart(thing, hoop, paint, [0, y, 0]));
  }
}

/** Nobody knows anymore what they are for, so nobody dares to touch them. */
function addWallPipes(cellar: Object3D, wallZ: number): void {
  const z = wallZ + 0.24;
  const run = (points: readonly Position[], radius: number, color: string) => {
    const line = addThing(cellar);
    points.forEach((to, index) => {
      const from = points[index - 1];
      if (!from) return;
      addPart(line, createBall(radius * 1.2, 14, 10), cel(color), to);
      addRod(
        line,
        new Vector3(...from),
        new Vector3(...to),
        radius,
        cel(color),
      );
    });
  };
  run(
    [
      [-14, 1.7, z],
      [-3.4, 1.7, z],
      [-3.4, 8, z],
    ],
    0.13,
    oldCopper,
  );
  run(
    [
      [14, 1.2, z],
      [3.9, 1.2, z],
      [3.9, 2.2, z],
      [2.9, 2.2, z],
      [2.9, 8, z],
    ],
    0.13,
    copper,
  );
  const wheel = addThing(cellar, [-3.4, 2.4, z + 0.24]);
  addPart(wheel, createRing(0.27, 0.05, 8), cel(palette.red));
  for (const turn of [0, Math.PI / 2]) {
    const spoke = createBox(0.5, 0.06, 0.05, 0.02);
    addPart(wheel, spoke, cel(palette.red)).rotation.z = turn;
  }
  const gauge = addThing(cellar, [2.9, 2.85, z + 0.05]);
  const barrel = createCylinder(0.27, 0.27, 0.14, 26);
  addPart(gauge, barrel, cel(palette.ink)).rotation.x = Math.PI / 2;
  addDecal(gauge, createDisc(0.21, 26), cel(palette.bone), [0, 0, 0.076]);
  const needle = createCutout([
    [-0.03, -0.05],
    [0.03, -0.05],
    [0, 0.19],
  ]);
  addDecal(gauge, needle, flat(palette.red), [0, 0, 0.08]).rotation.z = -2.2;
}

function addSign(cellar: Object3D, position: Position): void {
  const [text, height] = ["WASSER MARSCH!", 62];
  const width = Math.round(measureStencil(text, height)) + 90;
  const drawing: Drawing = {
    width,
    height: 120,
    draw(context) {
      context.fillStyle = palette.navy;
      context.fillRect(0, 0, width, 120);
      context.strokeStyle = palette.bone;
      context.lineWidth = 6;
      context.strokeRect(9, 9, width - 18, 102);
      const place = { x: width / 2, y: 29, height, weight: 0.21 };
      writeStencil(context, text, place);
    },
  };
  const size = [(width / 120) * 0.62, 0.62] as const;
  const sign = addThing(cellar, position);
  addPart(
    sign,
    createBox(size[0] + 0.08, size[1] + 0.08, 0.08, 0.02),
    cel(palette.ink),
  );
  addDecal(
    sign,
    createPanel(...size),
    cel("#ffffff", { drawing }),
    [0, 0, 0.046],
  );
}
