import { type Object3D } from "three";
import {
  blackIce as rules,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRodDecal,
  addThing,
  layDown,
  type Position,
  toVector,
} from "../ink/parts.ts";
import {
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

const firmColor = "#c4eef6";
const thinColor = "#83bccd";
const crackColor = "#4f93a8";

/**
 * The ice, the rings painted into it, and what lies in the middle. It leans over
 * to get rid of the blocks, so everything here turns around the origin.
 */
export function buildPlate(plate: Object3D, rink: IceRink): void {
  const { plateRadius } = rules;
  const { firmRadius } = rink;
  const ice = addThing(plate);
  const thickness = 0.5;
  const side = createCylinder(plateRadius, plateRadius - 0.12, thickness, 44);
  addPart(ice, side, cel(thinColor), [0, -thickness / 2, 0]);
  // Where the ice is thick enough, it is white.
  const firm = createDisc(firmRadius, 56);
  const white = cel(firmColor, { isPulledForward: true });
  layDown(addDecal(plate, firm, white, [0, 0.0015, 0]));
  const paintRing = (radius: number, width: number, color: string) => {
    const ring = createRing(radius, width / 2, 4, 56);
    const paint = flat(color, { isPulledForward: true });
    const part = addDecal(plate, ring, paint, [0, 0.002, 0]);
    layDown(part).scale.z = 0.01;
  };
  paintRing(firmRadius, 0.12, palette.navy);
  paintRing(1.35, 0.17, "#2c93b8");
  paintRing(0.75, 0.2, palette.red);
  addCracks(plate, firmRadius);
  addFish(plate);
}

/** All around, so that nobody wonders why nothing stays there. */
function addCracks(plate: Object3D, firmRadius: number): void {
  const { between } = createRandom(77);
  const crackCount = 26;
  for (let crack = 0; crack < crackCount; crack++) {
    const angle = ((crack + between(-0.3, 0.3)) / crackCount) * 2 * Math.PI;
    let radius = between(firmRadius + 0.12, firmRadius + 0.3);
    let turn = angle;
    while (radius < rules.plateRadius - 0.1) {
      const next = Math.min(
        rules.plateRadius - 0.03,
        radius + between(0.16, 0.38),
      );
      const nextTurn = turn + between(-0.11, 0.11);
      const at = (distance: number, direction: number): Position => [
        Math.cos(direction) * distance,
        0.0025,
        Math.sin(direction) * distance,
      ];
      const from = toVector(at(radius, turn));
      const to = toVector(at(next, nextTurn));
      addRodDecal(plate, from, to, 0.016, flat(crackColor));
      [radius, turn] = [next, nextTurn];
    }
  }
}

/** Frozen in since last winter, and still not amused about it. */
function addFish(plate: Object3D): void {
  const lay = (corners: readonly FlatPoint[], color: string, height: number) =>
    layDown(
      addDecal(
        plate,
        createCutout(corners),
        flat(color, { isPulledForward: true }),
        [0, height, 0],
      ),
    );
  const body: FlatPoint[] = [
    [-0.56, 0.02],
    [-0.39, -0.14],
    [-0.08, -0.2],
    [0.2, -0.11],
    [0.36, -0.03],
    [0.56, -0.2],
    [0.51, 0],
    [0.58, 0.2],
    [0.36, 0.05],
    [0.2, 0.13],
    [0.05, 0.18],
    [0.02, 0.31],
    [-0.17, 0.19],
    [-0.39, 0.15],
  ];
  const grown = body.map(([x, y]): FlatPoint => [x * 1.1, y * 1.18]);
  lay(grown, palette.ink, 0.004);
  lay(body, "#6d8f9c", 0.006);
  lay(
    [
      [-0.51, -0.03],
      [-0.08, -0.17],
      [0.2, -0.09],
      [0.32, -0.02],
      [-0.08, -0.05],
    ],
    "#d5e6e4",
    0.008,
  );
  for (const [radius, color, height] of [
    [0.06, palette.ink, 0.009],
    [0.043, palette.bone, 0.0105],
    [0.019, palette.ink, 0.012],
  ] as const) {
    const paint = flat(color, { isPulledForward: true });
    const place: Position = [-0.36, height, -0.04];
    layDown(addDecal(plate, createDisc(radius, 12), paint, place));
  }
  lay(
    [
      [-0.23, -0.11],
      [-0.2, -0.12],
      [-0.17, 0.02],
      [-0.21, 0.12],
      [-0.25, 0.11],
      [-0.2, 0.01],
    ],
    palette.ink,
    0.009,
  );
}
