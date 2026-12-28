import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, addThing } from "../ink/parts.ts";
import {
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { horizon } from "./ground.ts";
import {
  addFactoryChimney,
  addHouse,
  addVan,
  addWarehouse,
  addWaterTank,
  addWire,
  addWirePole,
} from "./town-houses.ts";

/**
 * The town around the district, so that no view of the board ends in nothing.
 * Its walls are darker than everything the players have to see. The camera
 * stands south of the map, so there are only low things in front of it, and
 * nothing is high where it looks past the sides.
 */
export function buildTown(district: Object3D): void {
  // Neighbors belong to different rows, so that each gets a line of its own.
  const rows = [
    addThing(district),
    addThing(district),
    addThing(district),
  ] as const;
  buildBackRow(rows);
  buildWestSide(rows);
  buildEastSide(rows);
  buildFrontStreet(rows);
  buildWires(rows[0]);
  buildSkylines(district);
}

type Rows = readonly [Object3D, Object3D, Object3D];

const walls = [
  "#5a3d4a",
  "#3f5560",
  "#6a4338",
  "#4d4a62",
  "#5f5340",
  "#3c4f4e",
] as const;
const roofs = ["#3a2430", "#472a30", "#2c2f3e", "#3d3230"] as const;

/** Faces the district from the north, behind the big halls. */
function buildBackRow(rows: Rows): void {
  const random = createRandom(71);
  const z = horizon + 2.9;
  const houses = [
    [-60, 4.4, 4.2],
    [-54.8, 5, 3.2],
    [-49.6, 4.2, 4.4],
    [-45.2, 3.9, 3.4],
    [-36.2, 3.8, 3.9],
    [-31.9, 4.2, 3],
    [-26.6, 3.6, 3.9],
    [-14.9, 3.2, 3.9],
    [-7.9, 3.6, 3.5],
    [4.6, 3.6, 3.2],
    [8.4, 3.4, 3.8],
  ] as const;
  for (const [index, [x, width, height]] of houses.entries()) {
    addHouse(rows[index % 2 ? 1 : 0], [x, 0, z + random.between(-0.5, 0.5)], {
      width,
      height,
      depth: 2.6,
      gable: random.between(0.6, 1.4),
      lean: random.between(-0.35, 0.35),
      wall: walls[index % walls.length] ?? walls[0],
      roof: roofs[index % roofs.length] ?? roofs[0],
      seed: 100 + index,
    });
  }
  const hall = { depth: 2.6, wall: "#4c3a44", roof: "#33222e" };
  const wide = { ...hall, width: 6.6, height: 2.9, teeth: 3, seed: 7 };
  addWarehouse(rows[2], [-20.6, 0, z], wide);
  addFactoryChimney(rows[2], [-23.9, 0, z - 1.4], 7.4);
  addWaterTank(rows[2], [-40.9, 0, z - 1], 3.6, "#6a4a3a");
  addWaterTank(rows[2], [-11.2, 0, z], 3.9, "#5a5148");
  addFactoryChimney(rows[2], [0.2, 0, z - 1.4], 6.2);
}

/** On both sides of the canal. South of it, everything has to stay low. */
function buildWestSide(rows: Rows): void {
  const quarter = Math.PI / 2;
  const north = [
    [-8.6, 4.4, 4.2],
    [-4, 4.2, 3.4],
    [0.4, 4, 4.4],
    [4.6, 3.8, 3.2],
  ] as const;
  for (const [index, [z, width, height]] of north.entries()) {
    const design = {
      width,
      height,
      depth: 4,
      gable: 0.9 + (index % 3) * 0.35,
      lean: index % 2 ? 0.25 : -0.2,
      wall: walls[(index + 2) % walls.length] ?? walls[0],
      roof: roofs[(index + 1) % roofs.length] ?? roofs[0],
      seed: 200 + index,
    };
    addHouse(rows[index % 2 ? 1 : 0], [-31.4, 0, z], design, quarter);
  }
  const low = { depth: 5, wall: "#4a3b40", roof: "#33262e", teeth: 3 };
  const shed = { ...low, width: 5.2, height: 2.1, seed: 17 };
  addWarehouse(rows[2], [-32.4, 0, 16], shed, quarter);
  const other = { ...low, width: 4.6, height: 1.9, seed: 18, wall: "#3d4c50" };
  addWarehouse(rows[0], [-32.4, 0, 21.4], other, quarter);
  addWarehouse(
    rows[1],
    [-41, 0, 17.5],
    { ...low, width: 11, height: 3.4, seed: 19, teeth: 5 },
    quarter,
  );
  addVan(rows[1], [-29.5, 0, -1.6], quarter + 0.06, "#7a6a3a");
  addVan(rows[2], [-29.4, 0, 3.6], -quarter, "#4d6a70");
  addVan(rows[1], [-30.4, 0, 19], quarter, "#6a4a3c");
}

function buildEastSide(rows: Rows): void {
  const quarter = -Math.PI / 2;
  const low = { depth: 6, roof: "#33262e", teeth: 3 };
  addWarehouse(
    rows[0],
    [32.8, 0, 15.6],
    { ...low, width: 5, height: 2, wall: "#5a3f38", seed: 27 },
    quarter,
  );
  addWarehouse(
    rows[1],
    [32.8, 0, 20.8],
    { ...low, width: 4.8, height: 2.2, wall: "#3f4f56", seed: 28 },
    quarter,
  );
  addWarehouse(
    rows[2],
    [42, 0, 17.6],
    { ...low, width: 10, height: 3.6, wall: "#4c3a44", seed: 29, teeth: 5 },
    quarter,
  );
  addVan(rows[2], [30.6, 0, 18.4], quarter + 0.05, "#7a4636");
}

/** Beyond the railway. Close to the camera, so it is only as high as a van. */
function buildFrontStreet(rows: Rows): void {
  const vans = [
    [-25.5, 0, "#4d6a70"],
    [-18.6, 1, "#7a4636"],
    [-6.4, 0, "#6a6040"],
    [2.2, 1, "#50486a"],
    [19.4, 0, "#5a6a48"],
    [26.4, 1, "#7a5a34"],
  ] as const;
  const random = createRandom(83);
  for (const [x, row, color] of vans) {
    const turn = (row ? Math.PI : 0) + random.between(-0.06, 0.06);
    addVan(rows[row], [x, 0, 28.7], turn, color);
  }
  for (let mark = 0; mark < 34; mark++) {
    const stripe = createPanel(1.6, 0.16);
    const paint = cel("#8f8c78");
    const place = [-54 + mark * 3.2, 0.006, 31.4] as const;
    addDecal(rows[2], stripe, paint, place).rotation.x = -Math.PI / 2;
  }
}

function buildWires(row: Object3D): void {
  const poles = [
    [-58, -10.6],
    [-46.5, -10.4],
    [-37.5, -10.6],
    [-28.9, -10.5],
  ] as const;
  for (const [index, [x, z]] of poles.entries()) {
    addWirePole(row, [x, 0, z]);
    const [nextX, nextZ] = poles[index + 1] ?? [-24.6, -7.2];
    for (const side of [-0.55, 0.55]) {
      addWire(row, [x + side, 5, z], [nextX + side, 5, nextZ]);
    }
  }
  // Across the street in the west, and over the roofs behind the hall
  addWire(row, [-31.3, 4.4, -6.4], [-25, 4.2, -4]);
  addWire(row, [-31.3, 4, 2.4], [-25.6, 4.5, 1.2]);
  addWire(row, [-31.3, 3.6, 4], [-25.6, 4.5, 1.2]);
  addWire(row, [-23.9, 6.6, -12.2], [-11.2, 6.2, -11.6]);
  addWire(row, [-11.2, 6.2, -11.6], [0.2, 5.6, -12.2]);
  addWire(row, [0.2, 5.6, -12.2], [8.4, 4.8, -11.6]);
}

/**
 * Roofs that are too far away to see more than their shape. They stand lower
 * than the district, or they would hide the evening from everybody.
 */
function buildSkylines(district: Object3D): void {
  const near = { color: "#4a2030", lights: 26, top: -3.1 };
  const far = { color: "#752a22", lights: 10, top: -5.6 };
  addSkyline(district, [-76, -23], 0, 150, { ...near, seed: 41 });
  addSkyline(district, [-90, -33], 0, 190, { ...far, seed: 43 });
  addSkyline(district, [-54, 40], Math.PI / 2, 66, {
    ...near,
    top: 3,
    seed: 47,
  });
  addSkyline(district, [62, -24], -Math.PI / 2, 66, {
    ...near,
    top: 1.5,
    seed: 53,
  });
}

interface SkylineDesign {
  readonly color: string;
  /** How many windows are lit */
  readonly lights: number;
  /** The usual height of a roof */
  readonly top: number;
  readonly seed: number;
}

function addSkyline(
  district: Object3D,
  [x, z]: FlatPoint,
  turn: number,
  length: number,
  { color, lights, top, seed }: SkylineDesign,
): void {
  const random = createRandom(seed);
  const skyline = addThing(district, [x, 0, z], turn);
  const roofline: FlatPoint[] = [[0, -14]];
  const lit = addGroup(skyline, [0, 0, 0.05]);
  let at = 0;
  let litCount = 0;
  while (at < length) {
    const width = random.between(2.6, 6.5);
    const height = top + random.between(-1.5, 0.9);
    const end = at + width;
    const kind = random.pick(["GABLE", "FLAT", "SAW", "GABLE", "STACK"]);
    if (kind === "GABLE") {
      roofline.push([at, height], [at + width / 2, height + 1.3]);
      roofline.push([end, height]);
    } else if (kind === "SAW") {
      const teeth = 3;
      for (let tooth = 0; tooth < teeth; tooth++) {
        const from = at + (tooth / teeth) * width;
        roofline.push([from, height - 0.5]);
        roofline.push([from + width / teeth - 0.1, height + 0.4]);
      }
      roofline.push([end, height - 0.5]);
    } else {
      roofline.push([at, height]);
      const stack = kind === "STACK" ? random.between(2.2, 3.6) : 0.8;
      const middle = at + width * random.between(0.3, 0.6);
      const half = kind === "STACK" ? 0.38 : 0.6;
      roofline.push([middle - half, height]);
      roofline.push([middle - half * 0.8, height + stack]);
      roofline.push([middle + half * 0.8, height + stack]);
      roofline.push([middle + half, height], [end, height]);
    }
    if (litCount < lights && random.between(0, 1) < 0.8) {
      litCount++;
      for (let window = 0; window < 3; window++) {
        const place = [
          at + width * (0.22 + window * 0.25),
          height - random.pick([0.7, 1.5]),
          0,
        ] as const;
        const paint = flat(random.pick([palette.sunset, "#ffb03a"]));
        addDecal(lit, createPanel(0.34, 0.46), paint, place);
      }
    }
    at = end + random.pick([0, 0, 0.4]);
  }
  roofline.push([at, -14]);
  addPart(skyline, createCutout(roofline), flat(color)).castShadow = false;
}
