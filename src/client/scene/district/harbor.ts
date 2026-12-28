import { type Object3D, Vector3 } from "three";
import { cel, flat, light } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBlock,
  createCylinder,
  createDisc,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { glow } from "./glow.ts";
import { harborLevel } from "./ground.ts";
import { addBeam, addWire } from "./town-houses.ts";

/** Everything that floats east of the port, and the lock to the canal. */
export function buildHarbor(district: Object3D): void {
  buildLock(district);
  addTrawler(district, [35.6, harborLevel, -0.6], 0.05, {
    hull: "#2c5a58",
    house: "#b8ad92",
  });
  addTrawler(district, [44.5, harborLevel, -9.6], 1.35, {
    hull: "#6a3440",
    house: "#8c9a96",
  });
  addTug(district, [38.4, harborLevel, 9.2]);
  paintSunOnWater(district);
}

function buildLock(district: Object3D): void {
  const lock = addThing(district);
  const x = 30.3;
  const gate = createBlock(0.4, 1.5, 2.55);
  for (const [z, turn] of [
    [8.45, 0.16],
    [11.05, -0.16],
  ] as const) {
    const leaf = addPart(lock, gate, cel("#5a4632"), [x, -0.4, z]);
    leaf.rotation.y = turn;
    const rail = createBlock(0.55, 0.14, 2.6);
    const top = addPart(lock, rail, cel("#8a6a42"), [x, 0.38, z]);
    top.rotation.y = turn;
  }
  for (const z of [7.3, 12.4]) {
    addPart(lock, createBlock(0.7, 1.5, 0.5), cel("#73897f"), [x, 0, z]);
  }
}

/** Lies with its bow to the south, so that it looks at whoever plays. */
function addTrawler(
  district: Object3D,
  position: Position,
  turn: number,
  colors: { hull: string; house: string },
): void {
  const ship = addThing(district, position, turn);
  const hull = addGroup(ship);
  hull.rotation.y = -Math.PI / 2;
  const deck: FlatPoint[] = [
    [-6.4, -1.5],
    [4, -1.6],
    [7, 0],
    [4, 1.6],
    [-6.4, 1.5],
  ];
  for (const [bottom, height, swell, color] of [
    [-0.4, 0.5, 0.86, "#7a2f28"],
    [0.1, 1.5, 0.94, colors.hull],
    [1.6, 0.3, 1.02, "#c9bd9c"],
  ] as const) {
    const plan = deck.map(([x, z]): FlatPoint => [x * swell, z * swell]);
    const part = addPart(hull, createSlab(plan, height), cel(color));
    part.position.y = bottom;
    part.rotation.x = -Math.PI / 2;
  }
  const house = cel(colors.house);
  addPart(ship, createBlock(2.3, 1.7, 2.6), house, [0, 2.7, -3.2]);
  addPart(ship, createBlock(2.7, 0.16, 3), cel("#3a2430"), [0, 3.6, -3.2]);
  addPart(ship, createBlock(1.7, 1, 1.7), house, [0, 4.1, -3.5]);
  addPart(ship, createBlock(2, 0.14, 2), cel("#3a2430"), [0, 4.65, -3.5]);
  for (const x of [-0.7, 0, 0.7]) {
    const window = createPanel(0.46, 0.5);
    const place = [x, 2.95, -1.89] as const;
    addDecal(ship, window, flat(palette.windowLight), place);
  }
  addDecal(ship, createPanel(1.3, 0.42), flat("#ffd76a"), [0, 4.2, -2.64]);
  addDecal(
    ship,
    createPanel(4.6, 3.6),
    light("#ff9a3a", 0.32, glow),
    [0, 3.2, -1.7],
  );
  const mast = new Vector3(0, 6.4, 1.2);
  addBeam(ship, new Vector3(0, 1.8, 1.2), mast, 0.12, palette.acid);
  addBeam(
    ship,
    new Vector3(0, 2.4, 1.2),
    new Vector3(0, 5, 4.4),
    0.08,
    palette.acid,
  );
  addWire(ship, [0, 6.3, 1.2], [0, 5, 4.4]);
  addWire(ship, [0, 6.3, 1.2], [0, 4.7, -3.4]);
  addPart(ship, createBlock(1.3, 0.8, 1.2), cel("#7a5a34"), [-0.5, 2.3, 0.2]);
  addPart(ship, createBlock(1, 0.7, 1), cel("#5a3a3c"), [0.6, 2.25, 2.6]);
  for (const side of [-1, 1]) {
    for (const z of [-3.5, -0.6, 2.2]) {
      const tire = createCylinder(0.34, 0.34, 0.16, 12);
      const fender = addPart(ship, tire, cel(palette.rubber), [
        side * 1.56,
        1.05,
        z,
      ]);
      fender.rotation.z = Math.PI / 2;
    }
  }
}

function addTug(district: Object3D, position: Position): void {
  const tug = addThing(district, position, -0.5);
  const plan: FlatPoint[] = [
    [-2.4, -1],
    [1.4, -1.05],
    [2.6, 0],
    [1.4, 1.05],
    [-2.4, 1],
  ];
  const hull = addPart(tug, createSlab(plan, 0.95), cel("#8a3a2c"));
  hull.position.y = -0.2;
  hull.rotation.x = -Math.PI / 2;
  const house = createBlock(1.5, 1.1, 1.3);
  addPart(tug, house, cel("#b8ad92"), [0.1, 1.3, 0]);
  addPart(tug, createBlock(1.8, 0.14, 1.6), cel("#33262e"), [0.1, 1.9, 0]);
  const funnel = createCylinder(0.26, 0.3, 1.1, 12);
  addPart(tug, funnel, cel("#d9641a"), [-1.1, 1.3, 0]);
  addDecal(tug, createPanel(0.9, 0.4), flat("#ffd76a"), [0.1, 1.45, 0.66]);
  addDecal(
    tug,
    createPanel(2.8, 2.4),
    light("#ff9a3a", 0.32, glow),
    [0.1, 1.4, 0.75],
  );
}

/** The evening lies on the water in broad strokes. */
function paintSunOnWater(district: Object3D): void {
  const random = createRandom(97);
  const water = addGroup(district, [0, harborLevel + 0.02, 0]);
  const colors = [palette.sunset, "#d1531f", "#f7b04a"] as const;
  for (let stroke = 0; stroke < 70; stroke++) {
    const share = stroke / 70;
    const width = 1.6 + share * 5;
    const x = 45 + random.between(-width, width) - share * 5;
    const place = [x, 0, -16.6 + share * 27] as const;
    const shape = createPanel(random.between(0.5, 2.2), 0.13);
    layDown(addDecal(water, shape, flat(random.pick(colors)), place));
  }
  for (const [x, z] of [
    [33, 6.4],
    [41, 1.6],
  ] as const) {
    const buoy = createCylinder(0.12, 0.42, 0.9, 10);
    addPart(water, buoy, cel(palette.red), [x, 0.3, z]);
    const ring = createDisc(0.75, 14);
    layDown(addDecal(water, ring, cel("#2d6880"), [x, 0.005, z]));
  }
}
