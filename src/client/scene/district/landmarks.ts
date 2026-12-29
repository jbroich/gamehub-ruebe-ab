import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCapsule,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { rankAs } from "./emphasis.ts";
import { addWallArt } from "./wall-art.ts";

/**
 * One thing in every area that stands out, so that everybody knows where they
 * are, even on the map. South of the canal, nothing may be higher than 3.7
 * meters: whoever looks at the market has it in front of the camera.
 */

/** Market: a turnip as large as a truck, and the cleaver that got it. */
export function addGiantTurnip(district: Object3D, position: Position): void {
  const turnip = rankAs(addThing(district, position), "LANDMARK");
  turnip.scale.setScalar(0.82);
  const iron = cel(palette.iron);
  for (const x of [-1, 0.9]) {
    for (const z of [-0.45, 0.45]) {
      const foot = new Vector3(x * 1.25, -0.4, z);
      addRod(turnip, foot, new Vector3(x * 0.8, 0.7, z * 0.6), 0.06, iron);
    }
  }
  const body = addGroup(turnip, [0, 1.25, 0]);
  body.rotation.z = -0.12;
  const white = cel(palette.bone);
  addPart(body, createBall(1.05, 28, 18), white).scale.set(1.2, 0.95, 0.95);
  const collar = addPart(
    body,
    createBall(1.02, 28, 18),
    cel("#a2508e"),
    [-0.32, 0, 0],
  );
  collar.scale.set(1.03, 0.98, 0.98);
  addPart(body, createCone(0.36, 1.5, 16), white, [1.75, -0.02, 0]).rotation.z =
    -Math.PI / 2;
  const leaf: FlatPoint[] = [
    [0, -0.12],
    [-0.7, -0.4],
    [-1.35, -0.16],
    [-1.7, 0.1],
    [-1.2, 0.3],
    [-0.6, 0.28],
    [0, 0.12],
  ];
  [0.75, 0.1, -0.55].forEach((lean, index) => {
    const color = index === 1 ? palette.leaf : palette.darkLeaf;
    const part = addPart(body, createSlab(leaf, 0.12), cel(color), [
      -1.2,
      -lean * 0.3 + 0.1,
      index * 0.12 - 0.2,
    ]);
    part.rotation.z = -lean;
  });
  const cleaver = addGroup(body, [0.5, 1.1, 0.25]);
  cleaver.rotation.z = 0.5;
  const blade: FlatPoint[] = [
    [-0.75, -0.55],
    [0.62, -0.55],
    [0.62, 0.32],
    [-0.75, 0.32],
  ];
  addPart(cleaver, createSlab(blade, 0.1), cel(palette.steel));
  addDecal(
    cleaver,
    createDisc(0.09, 12),
    flat(palette.ink),
    [-0.55, 0.12, 0.11],
  );
  const handle = createCapsule(0.12, 0.65, 10);
  addPart(cleaver, handle, cel(palette.rust), [1.05, 0.12, 0.05]).rotation.z =
    Math.PI / 2;
}

/** Cold store: it has been stuck at the bottom for years. */
export function addThermometer(district: Object3D, position: Position): void {
  const tower = rankAs(addThing(district, position), "LANDMARK");
  const iron = cel("#3f6474");
  for (const side of [-1, 1]) {
    addPart(tower, createBlock(0.14, 3.4, 0.14), iron, [side * 0.5, 1.7, -0.1]);
  }
  addRod(
    tower,
    new Vector3(-0.5, 0.3, -0.1),
    new Vector3(0.5, 2.4, -0.1),
    0.05,
    iron,
  );
  addRod(
    tower,
    new Vector3(0.5, 0.3, -0.1),
    new Vector3(-0.5, 2.4, -0.1),
    0.05,
    iron,
  );
  const back = createBox(1.5, 4.9, 0.26, 0.1);
  addPart(tower, back, cel("#eef6f4"), [0, 5, 0]);
  const cap = createBox(1.75, 0.28, 0.6, 0.06);
  addPart(tower, cap, cel("#4d7686"), [0, 7.5, 0.05]);
  addPart(
    tower,
    createCapsule(0.2, 3.2, 12),
    cel("#bcd8de"),
    [-0.18, 5.25, 0.16],
  );
  addPart(
    tower,
    createBall(0.42, 20, 14),
    cel(palette.red),
    [-0.18, 3.25, 0.2],
  );
  const mercury = createCylinder(0.12, 0.12, 0.8, 12);
  addPart(tower, mercury, cel(palette.red), [-0.18, 3.85, 0.3]);
  for (let mark = 0; mark < 9; mark++) {
    const isLong = mark % 2 === 0;
    const line = createPanel(isLong ? 0.42 : 0.26, 0.08);
    addDecal(tower, line, flat(palette.ink), [
      isLong ? 0.38 : 0.3,
      4 + mark * 0.36,
      0.135,
    ]);
  }
  for (let icicle = 0; icicle < 6; icicle++) {
    const length = 0.3 + ((icicle * 7) % 5) * 0.09;
    const part = addPart(tower, createCone(0.07, length, 6), cel("#e4fbff"), [
      -0.72 + icicle * 0.29,
      7.36 - length / 2,
      0.28,
    ]);
    part.rotation.x = Math.PI;
  }
  addWallArt(tower, "COLD", 0.95, [0.02, 2.2, 0.02], 0.08);
}

/** Port: shows ships the way that rather came at night. */
export function addLighthouse(district: Object3D, position: Position): void {
  const tower = rankAs(addThing(district, position), "LANDMARK");
  const base = createCylinder(1.35, 1.5, 0.5, 20);
  addPart(tower, base, cel(palette.concrete), [0, 0.25, 0]);
  const ringCount = 5;
  const radiusAt = (ring: number) => 1.05 - ring * 0.09;
  for (let ring = 0; ring < ringCount; ring++) {
    const shape = createCylinder(radiusAt(ring + 1), radiusAt(ring), 1.05, 24);
    const color = ring % 2 ? palette.bone : palette.red;
    addPart(tower, shape, cel(color), [0, 1 + ring * 1.05, 0]);
  }
  addPart(
    tower,
    createBox(0.6, 0.95, 0.12, 0.03),
    cel(palette.iron),
    [0, 0.95, 1.04],
  );
  const gallery = createCylinder(0.95, 0.8, 0.16, 20);
  addPart(tower, gallery, cel(palette.iron), [0, 5.82, 0]);
  addDecal(
    tower,
    createCylinder(0.46, 0.46, 0.8, 14),
    flat(palette.lampLight),
    [0, 6.3, 0],
  );
  for (let bar = 0; bar < 6; bar++) {
    const angle = (bar / 6) * Math.PI * 2 + 0.3;
    addPart(tower, createBlock(0.06, 0.8, 0.06), cel(palette.iron), [
      Math.cos(angle) * 0.52,
      6.3,
      Math.sin(angle) * 0.52,
    ]);
  }
  const roof = createCone(0.78, 0.7, 20);
  addPart(tower, roof, cel(palette.darkRust), [0, 7.05, 0]);
  addPart(tower, createBall(0.12, 10, 8), cel(palette.acid), [0, 7.45, 0]);
}

/** Greenhouse: the tower of a small wind pump. Its wheel turns, see `life.ts`. */
export function addWindPump(
  district: Object3D,
  position: Position,
  height: number,
): void {
  const tower = rankAs(addThing(district, position), "LANDMARK");
  const wood = cel(palette.darkPlank);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  corners.forEach(([x, z], index) => {
    const foot = new Vector3(x * 0.6, 0, z * 0.6);
    const top = new Vector3(x * 0.14, height, z * 0.14);
    addRod(tower, foot, top, 0.08, wood);
    const next = corners[(index + 1) % corners.length];
    if (!next) return;
    for (const [from, to] of [
      [0.08, 0.4],
      [0.42, 0.7],
    ] as const) {
      const reach = (share: number) => 0.6 - 0.46 * share;
      const start = new Vector3(
        x * reach(from),
        height * from,
        z * reach(from),
      );
      const end = new Vector3(
        next[0] * reach(to),
        height * to,
        next[1] * reach(to),
      );
      addRod(tower, start, end, 0.04, wood);
    }
  });
  const axle = createCylinder(0.13, 0.13, 1.5, 12);
  addPart(tower, axle, cel(palette.iron), [0, height, 0.1]).rotation.x =
    Math.PI / 2;
  const leaf: FlatPoint[] = [
    [0, 0],
    [0.7, 0.34],
    [1.45, 0.1],
    [0.8, -0.2],
  ];
  for (const side of [0, Math.PI]) {
    const vane = createSlab(leaf, 0.06);
    const part = addPart(tower, vane, cel(palette.leaf), [
      0,
      height * 0.72,
      side ? 0.2 : 0.14,
    ]);
    part.rotation.set(0, side, side ? 0.35 : 0);
  }
}

/** Food alley: in this city, everybody knows who that was. */
export function addGiantFries(district: Object3D, position: Position): void {
  const sign = rankAs(addThing(district, position), "LANDMARK");
  const iron = cel("#2f2a38");
  for (const x of [-0.5, 0.5]) {
    const post = createCylinder(0.12, 0.14, 1, 12);
    addPart(sign, post, iron, [x, 0.5, 0]);
  }
  const yellow = [palette.acid, "#e8b62c", palette.lampLight];
  for (let fry = 0; fry < 11; fry++) {
    const height = 1.25 + ((fry * 5) % 4) * 0.2;
    const part = addPart(
      sign,
      createBox(0.26, height, 0.26, 0.03),
      cel(yellow[fry % 3] ?? palette.acid),
      [-0.85 + fry * 0.17, 1.75 + height / 2, (fry % 2) * 0.24 - 0.12],
    );
    part.rotation.z = (5 - fry) * 0.05;
  }
  const bag: FlatPoint[] = [
    [-0.78, 0],
    [0.78, 0],
    [1.1, 1.95],
    [0.55, 1.72],
    [0, 1.66],
    [-0.55, 1.72],
    [-1.1, 1.95],
  ];
  addPart(sign, createSlab(bag, 0.8), cel(palette.rust), [0, 0.45, -0.4]);
  addWallArt(sign, "FRIES", 1.55, [0, 1.25, 0.412]);
}

/** Scrapyard: whoever does not pay ends up as one of its arms. */
export function addScrapGiant(
  district: Object3D,
  position: Position,
): { eyes: Position[]; eyeRadius: number } {
  const size = 0.76;
  const giant = rankAs(addThing(district, position), "LANDMARK");
  giant.scale.setScalar(size);
  const rust = cel("#a8442a");
  const steel = cel(palette.steel);
  const iron = cel(palette.iron);
  for (const side of [-1, 1]) {
    addPart(giant, createBox(0.6, 1.5, 0.6, 0.06), iron, [side * 0.6, 0.75, 0]);
    addPart(giant, createBox(0.8, 0.25, 0.95, 0.06), steel, [
      side * 0.62,
      0.13,
      0.12,
    ]);
  }
  addPart(giant, createBox(2.2, 1.6, 1, 0.14), rust, [0, 2.3, 0]);
  // The front of a van is a good chest.
  for (let bar = 0; bar < 4; bar++) {
    addPart(giant, createBlock(1.1, 0.09, 0.08), steel, [
      0,
      2 + bar * 0.17,
      0.53,
    ]);
  }
  for (const side of [-1, 1]) {
    addPart(giant, createCylinder(0.2, 0.2, 0.08, 16), cel(palette.bone), [
      side * 0.8,
      2.3,
      0.52,
    ]).rotation.x = Math.PI / 2;
  }
  const head = createCylinder(0.55, 0.55, 1, 20);
  addPart(giant, head, cel("#5f7a80"), [0, 3.75, 0]);
  for (const y of [3.35, 4.15]) {
    addPart(giant, createCylinder(0.59, 0.59, 0.08, 20), iron, [0, y, 0]);
  }
  addPart(giant, createCone(0.5, 0.55, 14), steel, [0.05, 4.5, 0]).rotation.z =
    -0.12;
  addPart(giant, createBlock(0.6, 0.16, 0.08), iron, [0, 3.5, 0.55]);
  // One arm waves with a wheel, the other one hangs down with a hook.
  const pipe = cel(palette.slate);
  const shoulder = new Vector3(1.05, 2.8, 0);
  const elbow = new Vector3(1.8, 2.7, 0.1);
  const hand = new Vector3(1.75, 3.9, 0.15);
  addRod(giant, shoulder, elbow, 0.19, pipe);
  addRod(giant, elbow, hand, 0.16, pipe);
  addPart(
    giant,
    createRing(0.36, 0.16, 8, 18),
    cel(palette.rubber),
    [1.72, 4.25, 0.15],
  );
  const other = new Vector3(-1.75, 2.1, 0.1);
  addRod(giant, new Vector3(-1.05, 2.8, 0), other, 0.19, pipe);
  addRod(giant, other, new Vector3(-1.6, 1.2, 0.3), 0.15, pipe);
  addPart(giant, createRing(0.2, 0.06, 6, 14), steel, [-1.58, 0.98, 0.3]);
  const [x, y, z] = position;
  const eyes: Position[] = [-1, 1].map((side) => [
    x + side * 0.23 * size,
    y + 3.86 * size,
    z + 0.56 * size,
  ]);
  return { eyes, eyeRadius: 0.15 * size };
}
