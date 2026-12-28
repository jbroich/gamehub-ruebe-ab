import { CatmullRomCurve3, type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRodDecal,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

const fullTurn = Math.PI * 2;

/** Streets on both sides of the canal, and everything painted on them. */
export function buildGround(district: Object3D): void {
  addStreet(district, -12, 7.2);
  addStreet(district, 12.4, 60);
  addAreaColors(district);
  addPuddles(district);
  addLaneMarks(district);
  addCracks(district);
}

function addStreet(district: Object3D, back: number, front: number): void {
  layDown(
    addPart(district, createPanel(130, front - back), cel("#4b7a86"), [
      0,
      0,
      (back + front) / 2,
    ]),
  );
}

/** Every area has a ground of its own color, with an edge like torn off. */
function addAreaColors(district: Object3D): void {
  const areas = [
    { x: -18.8, z: 0.8, width: 14.5, depth: 11, color: "#86adb8", seed: 2 },
    { x: 20, z: 1.2, width: 16.5, depth: 10.5, color: "#5f7480", seed: 4 },
    { x: 19.5, z: 17.3, width: 18, depth: 9, color: "#8d6f55", seed: 6 },
    { x: 0, z: 17.4, width: 20.5, depth: 9, color: "#6d5c80", seed: 8 },
    { x: -18.8, z: 18, width: 16.5, depth: 10.8, color: "#7c7a4c", seed: 9 },
  ];
  const cornerCount = 26;
  for (const { x, z, width, depth, color, seed } of areas) {
    const random = createRandom(seed);
    const corners = Array.from({ length: cornerCount }, (_, corner) => {
      const angle = (corner / cornerCount) * fullTurn;
      const [across, along] = [Math.cos(angle), Math.sin(angle)];
      // Pushes a circle out to a rectangle.
      const reach =
        (1 / Math.max(Math.abs(across), Math.abs(along))) *
        random.between(0.9, 1.02);
      return [
        (across * reach * width) / 2,
        (along * reach * depth) / 2,
      ] as const;
    });
    layDown(
      addDecal(district, createCutout(corners), cel(color), [x, 0.003, z]),
    );
  }
}

function createPuddleOutline(radius: number, seed: number): FlatPoint[] {
  const random = createRandom(seed);
  const points = Array.from({ length: 12 }, (_, point) => {
    const angle = (point / 12) * fullTurn;
    const reach = radius * random.between(0.65, 1.1);
    return new Vector3(
      Math.cos(angle) * reach * 1.7,
      Math.sin(angle) * reach * 0.8,
      0,
    );
  });
  return new CatmullRomCurve3(points, true)
    .getPoints(70)
    .map(({ x, y }) => [x, y] as const);
}

function addPuddles(district: Object3D): void {
  const puddles = [
    { x: -6.6, z: 2.6, radius: 0.75, seed: 3 },
    { x: 2.6, z: 2.65, radius: 0.8, seed: 5 },
    { x: 7.4, z: 6, radius: 0.7, seed: 8 },
    { x: -10.8, z: 5.9, radius: 0.7, seed: 14 },
  ];
  for (const { x, z, radius, seed } of puddles) {
    const outline = createCutout(createPuddleOutline(radius, seed));
    layDown(addDecal(district, outline, flat("#1d3d50"), [x, 0.006, z]));
    const reflections = [
      { x: -0.2, z: -0.12, width: radius * 1.3 },
      { x: 0.25, z: 0.1, width: radius * 0.8 },
      { x: -0.1, z: 0.22, width: radius * 0.5 },
    ];
    for (const reflection of reflections) {
      const position: Position = [x + reflection.x, 0.01, z + reflection.z];
      const streak = createPanel(reflection.width, 0.07);
      layDown(addDecal(district, streak, flat(palette.sunset), position));
    }
  }
}

function addLaneMarks(district: Object3D): void {
  for (let mark = 0; mark < 9; mark++) {
    const position: Position = [-10.6 + mark * 2.65, 0.005, 5.75];
    const stripe = createPanel(1.3, 0.13);
    layDown(addDecal(district, stripe, flat(palette.sand), position));
  }
}

function addCracks(district: Object3D): void {
  const random = createRandom(9);
  for (let crack = 0; crack < 26; crack++) {
    const [x, z] = [random.between(-11, 11), random.between(-0.6, 6.8)];
    const direction = random.between(0, 6.28);
    let from = new Vector3(x, 0.012, z);
    for (let piece = 0; piece < 4; piece++) {
      const to = from
        .clone()
        .add(
          new Vector3(
            Math.cos(direction + random.between(-0.8, 0.8)) * 0.28,
            0,
            Math.sin(direction + random.between(-0.8, 0.8)) * 0.28,
          ),
        );
      addRodDecal(district, from, to, [0.014, 0.01], cel(palette.ink));
      from = to;
    }
  }
}
