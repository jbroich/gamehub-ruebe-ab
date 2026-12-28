import { type Object3D, Vector3 } from "three";
import { flat, light } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { glow } from "./glow.ts";
import { addLampPost } from "./props.ts";
import { addBeam, addWire } from "./town-houses.ts";

/** What makes the evening a night: lamps, chains of bulbs and their reflections. */
export function buildNightLights(district: Object3D): void {
  buildPools(district);
  buildChains(district);
  reflectInCanal(district);
}

const warm = "#ffa040";
const cold = "#58c8ff";

/** A street lamp with a glow that all lamps of the district share. */
export function addStreetLamp(district: Object3D, x: number, z: number): void {
  const { lamp, side } = addLampPost(district, x, z);
  const reach = side * 0.95;
  const cone: FlatPoint[] = [
    [-0.22, 0],
    [0.22, 0],
    [1.5, -4.35],
    [-1.5, -4.35],
  ];
  const beam = light(palette.lampLight, 0.13);
  addDecal(lamp, createCutout(cone), beam, [reach, 4.37, 0]);
  const halo = light(palette.lampLight, 0.5, glow);
  addDecal(lamp, createPanel(1.9, 1.5), halo, [reach, 4.35, 0.2]);
  const pool = light("#ffd060", 0.6, glow);
  const place = [x + reach, 0.03, z] as const;
  layDown(addDecal(district, createPanel(5.4, 3.7), pool, place));
}

function buildPools(district: Object3D): void {
  const pools: readonly (readonly [
    x: number,
    z: number,
    width: number,
    depth: number,
    color: string,
    strength: number,
  ])[] = [
    // The gates of the hall shine onto the ramp and the yard.
    [-6.9, -3.2, 5, 3.2, warm, 0.5],
    [-1, -3.2, 5, 3.2, warm, 0.45],
    [1.5, 1.7, 7.4, 5, "#ff7a2a", 0.8],
    // The open door of the cold store
    [-18.7, -2.2, 6, 4.6, cold, 0.4],
    [16.9, 1.4, 6, 3.6, warm, 0.28],
    [28.3, 0.6, 5, 4.4, "#fff0a8", 0.28],
    // The stalls, in the colors of their signs
    [-8.2, 16.2, 5.4, 3.8, "#ffa850", 1],
    [-4.7, 16.1, 5.4, 3.8, "#ffb84a", 1],
    [4.5, 16.1, 5.4, 3.8, "#ffa850", 1],
    [8, 16.2, 5.4, 3.8, "#ffb84a", 1],
    [1.2, 20.6, 6.6, 4.4, warm, 0.28],
    [-18, 14.6, 10, 3.4, "#d8e04a", 0.25],
    [15.8, 15.4, 5, 3.2, "#ffd76a", 0.3],
    [22.4, 14.6, 5.4, 3, warm, 0.35],
  ];
  for (const [x, z, width, depth, color, strength] of pools) {
    // The ramp of the hall is higher than the yard in front of it.
    const y = z < -2.5 && x < 0.4 && x > -9.8 ? 0.93 : 0.03;
    const pool = createPanel(width, depth);
    const paint = light(color, strength, glow);
    layDown(addDecal(district, pool, paint, [x, y, z]));
  }
}

function buildChains(district: Object3D): void {
  const poles = addThing(district);
  const iron = "#2f2a38";
  const pole = ([x, y, z]: Position) => {
    addBeam(poles, new Vector3(x, 0, z), new Vector3(x, y, z), 0.06, iron);
  };
  // Along the edge of the roof of the hall, and once across the yard
  const hall = [-10.6, -5.4, 0, 5.4, 10.6];
  hall.forEach((x, index) => {
    const next = hall[index + 1];
    if (next === undefined) return;
    addChain(poles, [x, 4.15, -5.05], [next, 4.15, -5.05], 9);
  });
  const yard: Position[] = [
    [-10.95, 5.5, -1.3],
    [11.25, 5.5, -1.3],
  ];
  const [west, east] = yard;
  if (west && east) {
    yard.forEach(pole);
    addChain(poles, west, [0, 5, -5], 15);
    addChain(poles, [0, 5, -5], east, 15);
  }
  // From the canal to the stalls and back, above their roofs
  const zigzag = (points: readonly Position[]) => {
    points.forEach((point, index) => {
      if (point[2] < 14) pole(point);
      const next = points[index + 1];
      if (next) addChain(poles, point, next, 9);
    });
  };
  zigzag([
    [-10.2, 3, 15.5],
    [-9.9, 3.1, 12.85],
    [-6.4, 3.05, 14.2],
    [-6, 3.1, 12.85],
    [-3.1, 3.05, 14.2],
    [-0.35, 3.1, 12.85],
  ]);
  zigzag([
    [2.35, 3.1, 12.85],
    [3, 3, 15.5],
    [6.2, 3.1, 12.85],
    [6.3, 3.05, 14.2],
    [9.7, 3.1, 12.85],
    [10.2, 3, 15.5],
  ]);
  // As low as a knee where the street ends
  const posts = [-10.2, -6.8, -3.4, 0, 3.4, 6.8, 10.3];
  posts.forEach((x, index) => {
    pole([x, 0.62, 22.75]);
    const next = posts[index + 1];
    if (next === undefined) return;
    addChain(poles, [x, 0.6, 22.75], [next, 0.6, 22.75], 6);
  });
}

function addChain(
  parent: Object3D,
  from: Position,
  to: Position,
  bulbCount: number,
): void {
  addWire(parent, from, to);
  const [start, end] = [new Vector3(...from), new Vector3(...to)];
  const sag = start.distanceTo(end) * 0.36;
  const colors = [palette.lampLight, palette.fire, "#ff6a3a"] as const;
  for (let bulb = 1; bulb < bulbCount; bulb++) {
    const share = bulb / bulbCount;
    const { x, y, z } = start.clone().lerp(end, share);
    const height = y - sag * share * (1 - share) - 0.09;
    const color = colors[bulb % colors.length] ?? palette.lampLight;
    addDecal(parent, createBall(0.085, 6, 5), flat(color), [x, height, z]);
    const shine = createPanel(0.8, 0.8);
    const paint = light(color, 0.32, glow);
    addDecal(parent, shine, paint, [x, height, z + 0.09]);
  }
}

/** Neon and lamps of both banks, broken into strokes by the water */
function reflectInCanal(district: Object3D): void {
  const random = createRandom(67);
  const water = addGroup(district, [0, -0.935, 0]);
  const lights: readonly FlatPoint[] = [
    [-20.4, 0],
    [-16.8, 1],
    [-7, 2],
    [-4, 3],
    [3.2, 4],
    [5.4, 0],
    [8.4, 5],
    [10.6, 2],
    [16.8, 3],
    [20.6, 2],
    [28.2, 4],
    [-28.4, 2],
  ];
  const colors = [
    palette.neonBlue,
    "#d8f4fb",
    palette.windowLight,
    palette.neonOrange,
    palette.lampLight,
    palette.neonGreen,
  ] as const;
  for (const [x, tone] of lights) {
    const color = colors[tone] ?? palette.lampLight;
    const strokes = 9;
    for (let stroke = 0; stroke < strokes; stroke++) {
      const share = stroke / strokes;
      const width = random.between(0.5, 1.5) * (1 - share * 0.55);
      const place = [
        x + random.between(-0.22, 0.22),
        0,
        7.75 + share * 4.4,
      ] as const;
      const shape = createPanel(width, 0.1);
      layDown(addDecal(water, shape, flat(color), place));
    }
    const shine = createPanel(3, 4.6);
    layDown(addDecal(water, shine, light(color, 0.3, glow), [x, 0.01, 9.4]));
  }
}
