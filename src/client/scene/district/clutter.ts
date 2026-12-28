import { type Group, type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  layDown,
  type Position,
  toVector,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/**
 * Small things that lie around. They belong to whatever thing they are built
 * into: things have numbers, and there are not enough for every bottle.
 */

function addTurned(parent: Object3D, position: Position, turn: number): Group {
  const group = addGroup(parent, position);
  group.rotation.y = turn;
  return group;
}

export function addTrashBags(
  parent: Object3D,
  position: Position,
  turn = 0,
): void {
  const bags = addTurned(parent, position, turn);
  for (const [x, z, size, color] of [
    [0, 0, 0.34, "#2b2834"],
    [0.52, 0.1, 0.27, "#3a4a52"],
    [0.2, 0.42, 0.25, "#2b2834"],
  ] as const) {
    const bag = addPart(bags, createBall(size, 12, 8), cel(color), [
      x,
      size * 0.75,
      z,
    ]);
    bag.scale.set(1.1, 0.9, 1);
    const knot = createCone(size * 0.3, size * 0.55, 6);
    addPart(bags, knot, cel(color), [x, size * 1.75, z]).rotation.x = Math.PI;
  }
}

export function addBin(parent: Object3D, position: Position, turn = 0): void {
  const bin = addTurned(parent, position, turn);
  const tin = cel(palette.steel);
  addPart(bin, createCylinder(0.34, 0.28, 0.8, 18), tin, [0, 0.4, 0]);
  for (const y of [0.2, 0.62]) {
    const hoop = createCylinder(0.35, 0.34, 0.05, 18);
    addPart(bin, hoop, cel(palette.slate), [0, y, 0]);
  }
  const lid = createCylinder(0.38, 0.38, 0.07, 18);
  addPart(bin, lid, tin, [0.1, 0.9, 0]).rotation.z = -0.35;
  addPart(
    bin,
    createCone(0.12, 0.34, 8),
    cel(palette.leaf),
    [-0.16, 0.92, 0.1],
  ).rotation.z = 0.7;
}

/** Sacks of potatoes, and one of them has a hole. */
export function addSacks(parent: Object3D, position: Position, turn = 0): void {
  const sacks = addTurned(parent, position, turn);
  for (const [x, y, z, color] of [
    [-0.32, 0.2, 0, "#b99a62"],
    [0.34, 0.2, 0.05, "#a88850"],
    [0, 0.56, 0, "#c4a670"],
  ] as const) {
    const sack = createBox(0.66, 0.38, 0.46, 0.15);
    addPart(sacks, sack, cel(color), [x, y, z]);
  }
  for (const [x, z] of [
    [0.62, 0.36],
    [0.42, 0.5],
    [0.82, 0.5],
  ] as const) {
    const potato = addPart(
      sacks,
      createBall(0.1, 8, 6),
      cel(palette.palePlank),
      [x, 0.08, z],
    );
    potato.scale.set(1.3, 0.85, 0.9);
  }
}

export function addPallets(
  parent: Object3D,
  position: Position,
  count: number,
  turn = 0,
): void {
  const pile = addTurned(parent, position, turn);
  for (let pallet = 0; pallet < count; pallet++) {
    const layer = addTurned(
      pile,
      [0, pallet * 0.2, 0],
      ((pallet % 3) - 1) / 14,
    );
    for (const z of [-0.42, 0, 0.42]) {
      const beam = createBlock(1.15, 0.1, 0.12);
      addPart(layer, beam, cel(palette.oldWood), [0, 0.05, z]);
    }
    for (let board = 0; board < 4; board++) {
      const color = (board + pallet) % 3 ? palette.plank : palette.palePlank;
      addPart(layer, createBlock(0.24, 0.06, 1), cel(color), [
        -0.45 + board * 0.3,
        0.13,
        0,
      ]);
    }
  }
}

type Goods = "CARROTS" | "CABBAGES" | "TOMATOES" | "FISH";

/** An open crate, so that everybody sees what fell off a truck. */
export function addGoods(
  parent: Object3D,
  position: Position,
  goods: Goods,
  turn = 0,
): void {
  const crate = addTurned(parent, position, turn);
  const wood = cel(palette.palePlank);
  addPart(
    crate,
    createBlock(0.9, 0.3, 0.6),
    cel(palette.oldWood),
    [0, 0.17, 0],
  );
  for (const y of [0.1, 0.32]) {
    for (const z of [-0.32, 0.32]) {
      addPart(crate, createBlock(0.98, 0.15, 0.05), wood, [0, y, z]);
    }
    for (const x of [-0.47, 0.47]) {
      addPart(crate, createBlock(0.05, 0.15, 0.64), wood, [x, y, 0]);
    }
  }
  for (let item = 0; item < 6; item++) {
    const [x, z] = [
      ((item % 3) - 1) * 0.28,
      (Math.trunc(item / 3) - 0.5) * 0.26,
    ];
    const lift = 0.36 + (item % 2) * 0.05;
    if (goods === "CARROTS") {
      const carrot = createCone(0.09, 0.5, 8);
      addPart(crate, carrot, cel(palette.orange), [
        x,
        lift + 0.06,
        z,
      ]).rotation.set(Math.PI / 2, 0, item * 0.4 - 1);
    } else if (goods === "FISH") {
      const fish = addPart(crate, createBall(0.16, 10, 6), cel("#8fb3bd"), [
        x,
        lift,
        z,
      ]);
      fish.scale.set(1.7, 0.5, 0.7);
      fish.rotation.y = item * 0.5;
    } else {
      const color = goods === "TOMATOES" ? palette.red : "#86b04a";
      addPart(crate, createBall(0.17, 10, 8), cel(color), [x, lift, z]);
    }
  }
}

export function addBarrel(
  parent: Object3D,
  position: Position,
  color: string,
  isLying = false,
): void {
  const barrel = addGroup(parent, position);
  if (isLying) {
    barrel.rotation.set(0, 0.5, Math.PI / 2);
    barrel.position.y += 0.34;
  }
  const middle = isLying ? 0 : 0.45;
  addPart(barrel, createCylinder(0.33, 0.33, 0.9, 18), cel(color), [
    0,
    middle,
    0,
  ]);
  for (const y of [-0.4, -0.13, 0.13, 0.4]) {
    const hoop = createCylinder(0.355, 0.355, 0.05, 18);
    addPart(barrel, hoop, cel(palette.iron), [0, middle + y, 0]);
  }
}

/** A cable that somebody will trip over, given by its bends. */
export function addCable(
  parent: Object3D,
  bends: readonly (readonly [x: number, y: number, z: number])[],
  color: string = palette.ink,
  radius = 0.035,
): void {
  const tube = createTube(bends.map(toVector), {
    radius,
    segments: bends.length * 7,
    sides: 5,
  });
  addDecal(parent, tube, cel(color));
}

/** A drum for cables, as high as a table. */
export function addCableDrum(
  parent: Object3D,
  position: Position,
  color: string,
): void {
  const drum = addTurned(parent, position, 0.35);
  for (const z of [-0.3, 0.3]) {
    const side = createCylinder(0.62, 0.62, 0.08, 22);
    addPart(drum, side, cel(palette.plank), [0, 0.62, z]).rotation.x =
      Math.PI / 2;
  }
  const windings = createCylinder(0.44, 0.44, 0.52, 18);
  addPart(drum, windings, cel(color), [0, 0.62, 0]).rotation.x = Math.PI / 2;
  const hole = createDisc(0.12, 14);
  addDecal(drum, hole, flat(palette.ink), [0, 0.62, 0.345]);
}

/** Rope or cable in rings on the ground. */
export function addCoil(
  parent: Object3D,
  position: Position,
  color: string,
): void {
  const coil = addGroup(parent, position);
  for (let ring = 0; ring < 3; ring++) {
    const part = addPart(
      coil,
      createRing(0.3 - ring * 0.03, 0.055, 6, 18),
      cel(color),
      [ring * 0.03, 0.05 + ring * 0.09, 0],
    );
    part.rotation.x = Math.PI / 2;
  }
}

export function addManhole(parent: Object3D, x: number, z: number): void {
  const edge = createDisc(0.46, 20);
  layDown(addDecal(parent, edge, cel(palette.slate), [x, 0.008, z]));
  for (const offset of [-0.2, 0, 0.2]) {
    const slot = createPanel(0.56 - Math.abs(offset), 0.07);
    const place: Position = [x, 0.012, z + offset];
    layDown(addDecal(parent, slot, flat(palette.ink), place));
  }
}

export function addBollard(parent: Object3D, x: number, z: number): void {
  const iron = cel(palette.iron);
  addPart(parent, createCylinder(0.13, 0.17, 0.42, 14), iron, [x, 0.3, z]);
  addPart(parent, createCylinder(0.22, 0.2, 0.12, 14), iron, [x, 0.54, z]);
}

export function addBottles(parent: Object3D, position: Position): void {
  const bottles = addGroup(parent, position);
  for (const [x, z, color] of [
    [0, 0, "#3f7a4a"],
    [0.22, 0.1, "#7a4a26"],
    [-0.18, 0.14, "#3f7a4a"],
  ] as const) {
    const glass = cel(color);
    addPart(bottles, createCylinder(0.07, 0.07, 0.26, 10), glass, [x, 0.13, z]);
    addPart(bottles, createCylinder(0.025, 0.05, 0.16, 8), glass, [x, 0.33, z]);
  }
}

/** All that is left of a dinner. */
export function addFishBone(
  parent: Object3D,
  x: number,
  z: number,
  turn: number,
): void {
  const bone = addTurned(parent, [x, 0.016, z], turn);
  const paint = flat(palette.bone);
  layDown(addDecal(bone, createPanel(0.6, 0.05), paint));
  for (let rib = 0; rib < 4; rib++) {
    const length = 0.3 - rib * 0.05;
    layDown(
      addDecal(bone, createPanel(0.04, length), paint, [
        rib * 0.11 - 0.1,
        0,
        0,
      ]),
    );
  }
  layDown(addDecal(bone, createDisc(0.13, 3, Math.PI), paint, [-0.32, 0, 0]));
  layDown(addDecal(bone, createDisc(0.13, 3, Math.PI), paint, [0.36, 0, 0]));
}

/** @param pose Whether it sits there or sleeps. */
export function addCat(
  parent: Object3D,
  position: Position,
  turn: number,
  color: string,
  pose: "SITS" | "SLEEPS",
): void {
  const cat = addTurned(parent, position, turn);
  const fur = cel(color);
  const isSitting = pose === "SITS";
  if (isSitting) {
    addPart(cat, createCone(0.21, 0.52, 12), fur, [-0.04, 0.26, 0]);
  } else {
    addPart(cat, createBall(0.24, 14, 8), fur, [-0.08, 0.14, 0]).scale.set(
      1.6,
      0.65,
      0.95,
    );
  }
  const head = addGroup(cat, isSitting ? [0.03, 0.55, 0.06] : [0.3, 0.24, 0.1]);
  addPart(head, createBall(0.16, 14, 10), fur);
  for (const side of [-1, 1]) {
    addPart(head, createCone(0.06, 0.14, 4), fur, [side * 0.09, 0.16, 0]);
    const eye = isSitting ? createDisc(0.035, 8) : createPanel(0.07, 0.02);
    const paint = flat(isSitting ? palette.acid : palette.bone);
    addDecal(head, eye, paint, [side * 0.065, 0.02, 0.158]);
  }
  if (!isSitting) return;
  const [start, end] = [
    new Vector3(-0.16, 0.05, 0),
    new Vector3(-0.5, 0.13, 0.12),
  ];
  addRod(cat, start, end, [0.05, 0.03], fur);
}

/** Clothes on a line, for somebody with very long legs among others */
export function addLaundry(
  parent: Object3D,
  from: Position,
  to: Position,
  colors: readonly string[],
): void {
  const [start, end] = [toVector(from), toVector(to)];
  const middle = start.clone().lerp(end, 0.5);
  middle.y -= 0.16;
  addCable(
    parent,
    [from, [middle.x, middle.y, middle.z], to],
    palette.bone,
    0.02,
  );
  const shirt: FlatPoint[] = [
    [-0.42, 0],
    [0.42, 0],
    [0.42, -0.26],
    [0.25, -0.26],
    [0.25, -0.72],
    [-0.25, -0.72],
    [-0.25, -0.26],
    [-0.42, -0.26],
  ];
  const trousers: FlatPoint[] = [
    [-0.24, 0],
    [0.24, 0],
    [0.26, -0.95],
    [0.05, -0.95],
    [0, -0.35],
    [-0.05, -0.95],
    [-0.26, -0.95],
  ];
  const sock: FlatPoint[] = [
    [-0.09, 0],
    [0.09, 0],
    [0.09, -0.36],
    [0.26, -0.42],
    [0.24, -0.54],
    [-0.09, -0.5],
  ];
  const cuts = [shirt, trousers, sock];
  colors.forEach((color, index) => {
    const share = (index + 0.5) / colors.length;
    const place = start.clone().lerp(end, share);
    place.y -= 0.16 * (1 - Math.abs(share * 2 - 1)) + 0.02;
    const cloth = createSlab(cuts[index % cuts.length] ?? shirt, 0.03);
    addPart(parent, cloth, cel(color), place.toArray()).rotation.y = Math.atan2(
      start.z - end.z,
      end.x - start.x,
    );
  });
}

/** Whatever fell down between the paving stones. */
export function addScraps(
  parent: Object3D,
  {
    x,
    z,
    width,
    depth,
    count,
    seed,
  }: {
    x: number;
    z: number;
    width: number;
    depth: number;
    count: number;
    seed: number;
  },
): void {
  const random = createRandom(seed);
  const colors = [
    palette.bone,
    palette.sand,
    "#8fae5d",
    palette.steel,
    "#d9641a",
  ];
  for (let scrap = 0; scrap < count; scrap++) {
    const piece = createPanel(
      random.between(0.1, 0.26),
      random.between(0.08, 0.2),
    );
    const part = layDown(
      addDecal(parent, piece, flat(random.pick(colors)), [
        x + random.between(-0.5, 0.5) * width,
        0.011,
        z + random.between(-0.5, 0.5) * depth,
      ]),
    );
    part.rotation.z = random.between(0, 3);
  }
}

/** A flat patch such as oil, snow or mud, with an edge like spilled. */
export function addPatch(
  parent: Object3D,
  position: Position,
  radius: number,
  color: string,
  flatness = 0.55,
): void {
  const patch = layDown(
    addDecal(parent, createDisc(radius, 9, 0.3), cel(color), position),
  );
  patch.scale.y = flatness;
  const side = layDown(
    addDecal(parent, createDisc(radius * 0.45, 8), cel(color), [
      position[0] + radius * 0.95,
      position[1],
      position[2] + radius * 0.25,
    ]),
  );
  side.scale.y = flatness;
}
