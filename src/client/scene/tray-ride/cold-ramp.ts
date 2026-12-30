import { Group, type Object3D, Vector3 } from "three";
import {
  type Gap,
  iceRamp,
  type IceRamp,
  type Kicker,
} from "../../../shared/minigames/ice-ramp.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { addHangings } from "../district/stock.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, addThing, layDown } from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";
import { addOnRamp, addStrip, footWay } from "./on-ramp.ts";

const from = -28;
const to = iceRamp.length + 26;
/** From the snow to the wall. */
const aisle = 5.4;
const wallHeight = 9.5;
/** One field of the wall, and everything that stands in front of it. */
const bay = 8;

const ice = "#7cc6de";
const colors = {
  paleIce: "#a9e2ee",
  crack: "#4fa3c4",
  snow: "#e6f5f0",
  shade: "#c3e0e0",
  floor: "#2f5f70",
  wall: "#3a6a80",
  rib: "#2c5468",
  frame: "#27506a",
  night: "#16304c",
} as const;

/** The cold store at night, from the very top to the boxes. Nothing moves. */
export function buildColdRamp(hall: Object3D, ramp: IceRamp): void {
  const random = createRandom(53);
  layIce(hall, ramp, random);
  for (let way = from; way < to; way += bay) buildBay(hall, ramp, way, random);
  pileSnow(hall, ramp, random);
  buildStart(hall, ramp);
  buildLine(hall, ramp);
  buildEnd(hall, ramp);
}

/** Whoever is behind the start or the line needs some floor as well. */
function layIce(hall: Object3D, ramp: IceRamp, random: Random): void {
  const { halfWidth } = ramp;
  const left = (way: number) => ramp.centerAt(way) - halfWidth - 0.2;
  const right = (way: number) => ramp.centerAt(way) + halfWidth + 0.2;
  const gaps = ramp.hazards.filter((hazard) => hazard.kind === "GAP");
  const cuts = [
    from,
    ...gaps.flatMap(({ way }) => [way, way + iceRamp.gap.length]),
    footWay,
    to,
  ];
  cuts.slice(1).forEach((end, index) => {
    const begin = cuts[index] ?? from;
    if (gaps.some(({ way }) => way === begin)) return;
    for (let way = begin; way < end; way += 9) {
      const strip = { from: way, to: Math.min(end, way + 9), left, right };
      addStrip(hall, ramp, strip, cel(ice));
    }
  });
  for (const gap of gaps) digGap(hall, ramp, gap);
  for (const kicker of ramp.kickers) layPlanks(hall, ramp, kicker);
  const { between } = random;
  const isFree = (way: number) =>
    ![...gaps, ...ramp.kickers].some(
      (one) => way > one.way - 4.5 && way < one.way + iceRamp.gap.length + 0.3,
    );
  // Lines along the way and cracks across it, so that everybody sees how fast
  // it goes and how it bends.
  for (let way = from + 2; way < to - 3; way += 1.7) {
    if (!isFree(way) || Math.abs(way - footWay) < 2.4) continue;
    const aside = between(-0.9, 0.9) * halfWidth;
    const long = between(0.9, 2.1);
    const wide = between(0.05, 0.16);
    const strip = {
      from: way,
      to: way + long,
      left: (at: number) => ramp.centerAt(at) + aside,
      right: (at: number) =>
        ramp.centerAt(at) + aside + wide * (at > way ? 1 : 0.2),
      lift: 0.012,
    };
    const color = random.pick([colors.paleIce, colors.crack, colors.snow]);
    addStrip(hall, ramp, strip, flat(color), true);
  }
  for (let way = from + 4; way < to - 3; way += 5.3) {
    if (!isFree(way) || Math.abs(way - footWay) < 2) continue;
    const place = addOnRamp(
      hall,
      ramp,
      way,
      ramp.centerAt(way) + between(-0.8, 0.8) * halfWidth,
    );
    const crack = createCutout([
      [0, 0],
      [between(0.5, 0.8), between(0.1, 0.3)],
      [between(1.1, 1.9), between(-0.3, 0.1)],
      [between(0.5, 0.8), between(0, 0.1)],
    ]);
    layDown(addDecal(place, crack, flat(colors.crack), [0, 0.01, 0]));
  }
  layGlosses(hall, ramp);
}

/** Ice like glass, with arrows that say what it is good for. */
function layGlosses(hall: Object3D, ramp: IceRamp): void {
  const { halfWidth, length } = iceRamp.gloss;
  for (const { way, x } of ramp.glosses) {
    const middle = (at: number) => x + ramp.centerAt(at) - ramp.centerAt(way);
    const lay = (reach: number, half: number, lift: number, color: string) => {
      const strip = {
        from: way - half,
        to: way + half,
        left: (at: number) => middle(at) - reach,
        right: (at: number) => middle(at) + reach,
        lift,
      };
      addStrip(hall, ramp, strip, flat(color), true);
    };
    lay(halfWidth + 0.1, length / 2 + 0.1, 0.014, "#2f9fc0");
    lay(halfWidth, length / 2, 0.018, "#c9fbff");
    for (const step of [-2, -0.7, 0.6, 1.9]) {
      const place = addOnRamp(hall, ramp, way + step, middle(way + step));
      const arrow = createCutout([
        [-0.5, -0.3],
        [0, 0.2],
        [0.5, -0.3],
        [0.5, 0.05],
        [0, 0.55],
        [-0.5, 0.05],
      ]);
      layDown(addDecal(place, arrow, flat("#1d86b0"), [0, 0.024, 0]));
    }
  }
}

/** A hole in the ground, and planks over a part of it. */
function digGap(hall: Object3D, ramp: IceRamp, gap: Gap): void {
  const { length } = iceRamp.gap;
  const middle = ramp.centerAt(gap.way);
  const width = 2 * ramp.halfWidth + 1.4;
  const top = ramp.floorAt(gap.way);
  const end = gap.way + length;
  layDown(
    addPart(hall, createPanel(width, length + 0.6), cel("#0f2438"), [
      middle,
      top - 1.7,
      -gap.way - length / 2,
    ]),
  );
  // The far side of it, which is the one that hurts.
  const far = addPart(hall, createBlock(width, 1.7, 0.2), cel("#24506a"), [
    middle,
    ramp.floorAt(end) - 0.87,
    -end - 0.08,
  ]);
  far.castShadow = false;
  const stripes = createHazardStripes(width, 0.34, 18);
  const lip = addOnRamp(hall, ramp, end + 0.24, middle);
  layDown(
    addDecal(
      lip,
      createPanel(2 * ramp.halfWidth, 0.42),
      flat("#ffffff", { drawing: stripes }),
      [0, 0.014, 0],
    ),
  );
  // The near edge is a warning, except for where the planks are.
  const near = addOnRamp(hall, ramp, gap.way - 0.26, middle);
  const tiles = Math.round(ramp.halfWidth * 4);
  for (let tile = 0; tile < tiles; tile++) {
    const x = ((tile + 0.5) / tiles - 0.5) * 2 * ramp.halfWidth;
    if (Math.abs(middle + x - gap.x) < gap.halfWidth) continue;
    const color = flat(tile % 2 ? palette.red : palette.bone);
    layDown(addDecal(near, createPanel(0.5, 0.46), color, [x, 0.014, 0]));
  }
  for (let icicle = 0; icicle < 13; icicle++) {
    const long = 0.3 + ((icicle * 5) % 7) * 0.09;
    const x = middle + (icicle - 6) * (ramp.halfWidth / 6.3);
    addPart(hall, createCone(0.1, long, 6), cel("#d5f4f4"), [
      x,
      ramp.floorAt(end) - long / 2,
      -end + 0.08,
    ]).rotation.x = Math.PI;
  }
  layPlanks(hall, ramp, gap);
}

/** Yellow means: whoever slides over this flies. */
function layPlanks(hall: Object3D, ramp: IceRamp, kicker: Kicker): void {
  const { length, height } = iceRamp.kicker;
  const planks = addThing(hall, [
    kicker.x,
    ramp.floorAt(kicker.way),
    -kicker.way,
  ]);
  const long = Math.hypot(length, height - length * iceRamp.slope);
  const lean = Math.atan2(height - length * iceRamp.slope, length);
  const count = Math.round((2 * kicker.halfWidth) / 0.72);
  const wide = (2 * kicker.halfWidth) / count;
  for (let plank = 0; plank < count; plank++) {
    const board = createBox(wide - 0.03, 0.1, long, 0.02);
    const color = plank % 2 ? palette.acid : "#dfb414";
    const x = (plank - (count - 1) / 2) * wide;
    const part = addPart(planks, board, cel(color), [
      x,
      (height + length * iceRamp.slope) / 2 - 0.05,
      length / 2,
    ]);
    part.rotation.x = lean;
  }
  for (const side of [-1, 1]) {
    const post = createBlock(0.16, height + 0.4, 0.16);
    addPart(planks, post, cel(palette.darkPlank), [
      side * (kicker.halfWidth - 0.14),
      height / 2 - 0.25,
      0.14,
    ]);
  }
  const face = createBlock(2 * kicker.halfWidth, 0.16, 0.1);
  addPart(planks, face, cel(palette.darkPlank), [0, height - 0.12, 0.02]);
}

/** A field of the wall at both sides, with whatever is kept there. */
function buildBay(
  hall: Object3D,
  ramp: IceRamp,
  way: number,
  random: Random,
): void {
  const { halfWidth } = ramp;
  const middle = way + bay / 2;
  const end = way + bay;
  const number = Math.round((way - from) / bay);
  for (const side of [-1, 1] as const) {
    const inner = (at: number) => ramp.centerAt(at) + side * halfWidth;
    const outer = (at: number) => ramp.centerAt(at) + side * (halfWidth + 30);
    const [left, right] = side < 0 ? [outer, inner] : [inner, outer];
    for (const [begin, stop] of [
      [way, Math.min(end, footWay)],
      [Math.max(way, footWay), end],
    ] as const) {
      if (stop - begin < 0.01) continue;
      const strip = { from: begin, to: stop, left, right, lift: -0.04 };
      addStrip(hall, ramp, strip, cel(colors.floor));
    }
    const x = ramp.centerAt(middle) + side * (halfWidth + aisle);
    const y = ramp.floorAt(middle);
    const wall = addThing(hall, [x, y, -middle]);
    wall.rotation.y = -Math.atan(ramp.leanAt(middle));
    const face = createBlock(0.4, wallHeight + 3, bay + 1.2);
    // Its shadow would lie on half of the ramp, and nobody could see the way.
    addPart(wall, face, cel(colors.wall), [
      side * 0.4,
      wallHeight / 2 - 1.4,
      0,
    ]).castShadow = false;
    const pillar = createBox(0.5, wallHeight + 3, 0.6, 0.04);
    addPart(wall, pillar, cel(colors.frame), [
      side * 0.1,
      wallHeight / 2 - 1.2,
      bay / 2,
    ]).castShadow = false;
    for (const rib of [-2.6, -0.9, 0.9, 2.6]) {
      addPart(wall, createBlock(0.1, wallHeight, 0.16), cel(colors.rib), [
        side * 0.18,
        wallHeight / 2,
        rib,
      ]).castShadow = false;
    }
    fillBay(wall, side, (number * 2 + (side < 0 ? 0 : 3)) % 5, random);
    if (number % 2 === (side < 0 ? 0 : 1))
      addWallLamp(hall, ramp, middle, side);
  }
}

/** `side` points to the wall, so everything stands on the other side of it. */
function fillBay(
  wall: Object3D,
  side: -1 | 1,
  kind: number,
  random: Random,
): void {
  const { between, pick } = random;
  switch (kind) {
    case 0: {
      // Racks with whatever has been frozen here for years.
      const rack = addThing(wall, [-side * 0.75, 0, 0]);
      for (const z of [-2.7, 0, 2.7]) {
        for (const x of [-0.5, 0.5]) {
          const post = createBlock(0.1, 3.5, 0.1);
          addPart(rack, post, cel(palette.darkOrange), [x, 1.55, z]);
        }
      }
      for (const height of [0.45, 1.65, 2.85]) {
        const board = createBlock(1.15, 0.1, 5.7);
        addPart(rack, board, cel(palette.steel), [0, height, 0]);
        for (let place = -2; place <= 2; place++) {
          const size = between(0.55, 0.85);
          const color = pick(["#aee6dd", "#c9dcdc", "#7fb6c9", "#c48a4a"]);
          const parcel = createBox(size, size, size, 0.04);
          const spot = [between(-0.1, 0.1), height + 0.05 + size / 2] as const;
          const part = addPart(rack, parcel, cel(color), [
            ...spot,
            place * 1.08 + between(-0.1, 0.1),
          ]);
          part.rotation.y = between(-0.3, 0.3);
        }
      }
      break;
    }
    case 1: {
      // A rail full of hams, like the ones that hang in the way.
      const bar = addThing(wall, [-side * 0.9, 3.3, 0]);
      const [back, front] = [new Vector3(0, 0, -3.4), new Vector3(0, 0, 3.4)];
      addRod(bar, back, front, 0.07, cel(palette.iron));
      for (const z of [-3, 3]) {
        const arm = createBlock(1.2, 0.12, 0.12);
        addPart(bar, arm, cel(palette.iron), [side * 0.4, 0, z]);
      }
      const goods = new Group();
      goods.rotation.y = Math.PI / 2;
      goods.scale.setScalar(1.9);
      bar.add(goods);
      const list = ["HAM", "FISH", "HAM", "SAUSAGE", "HAM", "FISH"] as const;
      addHangings(goods, [-1.75, 0, 0], 3.5, list);
      break;
    }
    case 2: {
      for (const [z, y, size, turn] of [
        [-1.7, 0, 1.3, 0.2],
        [0, 0, 1.2, -0.15],
        [-0.9, 1.25, 1.1, 0.4],
        [1.6, 0, 1.4, 0.1],
      ] as const) {
        const block = addThing(wall, [-side * 1.1, y - 0.1, z], turn);
        const cube = createBox(size, size, size, 0.07);
        addPart(block, cube, cel("#aee6dd"), [0, size / 2, 0]);
        for (const [shift, long] of [
          [0.1, 0.5],
          [-0.08, 0.32],
        ] as const) {
          layDown(
            addDecal(block, createPanel(long, 0.05), flat("#f2ffff"), [
              0,
              size + 0.004,
              shift,
            ]),
          );
        }
      }
      break;
    }
    case 3: {
      // A door to somewhere even colder.
      const door = addThing(wall, [side * 0.12, 0, 0]);
      const frame = createBox(0.3, 3.9, 3.3, 0.05);
      addPart(door, frame, cel(colors.frame), [0, 1.8, 0]);
      const leaf = createBox(0.2, 3.4, 2.7, 0.04);
      addPart(door, leaf, cel("#c9dcdc"), [-side * 0.12, 1.65, 0]);
      const handle = createBox(0.24, 1, 0.16, 0.03);
      addPart(door, handle, cel(palette.red), [-side * 0.3, 1.6, 0.95]);
      break;
    }
    default:
      addCrate(wall, [-side * 1.2, -0.1, -1.4], 1, between(-0.3, 0.3));
      addCrate(wall, [-side * 1.1, -0.1, 0.1], 0.85, between(-0.3, 0.3));
      addCrate(wall, [-side * 1.15, 1, -1.2], 0.75, between(-0.4, 0.4));
      addNightWindow(wall, side);
  }
}

/** Outside is the same night as everywhere, and a moon. */
function addNightWindow(wall: Object3D, side: -1 | 1): void {
  const pane = addThing(wall, [side * 0.16, 4.1, 1.2]);
  addPart(pane, createBox(0.2, 2.2, 3.2, 0.03), cel("#1d2f42"));
  const turn = (-side * Math.PI) / 2;
  const x = -side * 0.12;
  const sky = addDecal(pane, createPanel(2.8, 1.8), flat(colors.night), [
    x,
    0,
    0,
  ]);
  sky.rotation.y = turn;
  const moon = addDecal(pane, createDisc(0.42, 22), flat("#fff3c4"), [
    x * 1.05,
    0.25,
    0.4,
  ]);
  moon.rotation.y = turn;
  for (const z of [-0.5, 0.5]) {
    addPart(pane, createBlock(0.12, 1.9, 0.09), cel("#1d2f42"), [x, 0, z]);
  }
}

/** On a post at the edge of the ramp, with a pool of light on the ice. */
function addWallLamp(
  hall: Object3D,
  ramp: IceRamp,
  way: number,
  side: -1 | 1,
): void {
  const x = ramp.centerAt(way) + side * (ramp.halfWidth + 1.7);
  const y = ramp.floorAt(way);
  const lamp = addThing(hall, [x, y, -way]);
  const iron = cel("#2a1c26");
  addPart(lamp, createCylinder(0.08, 0.12, 4.4, 10), iron, [0, 2, 0]);
  addPart(lamp, createBlock(1.1, 0.1, 0.1), iron, [-side * 0.5, 4.2, 0]);
  const shade = createCylinder(0.12, 0.42, 0.32, 18);
  addPart(lamp, shade, iron, [-side * 1, 4.05, 0]);
  addDecal(lamp, createBall(0.17, 12, 8), flat(palette.lampCore), [
    -side * 1,
    3.88,
    0,
  ]);
  const pool = addOnRamp(hall, ramp, way, x - side * 2.6);
  const light = flat(palette.lampLight, { opacity: 0.22 });
  layDown(addDecal(pool, createDisc(2.1, 36), light, [0, 0.03, 0])).scale.y =
    1.25;
}

/** Whoever slides into it stays on the ramp. */
function pileSnow(hall: Object3D, ramp: IceRamp, random: Random): void {
  const { between } = random;
  const heap = (way: number, side: number, reach: number, size: number) => {
    const color = between(0, 1) < 0.3 ? colors.shade : colors.snow;
    const lump = addPart(hall, createBall(size, 10, 6), cel(color), [
      ramp.centerAt(way) + side * (ramp.halfWidth + reach),
      ramp.floorAt(way) - 0.06,
      -way,
    ]);
    lump.scale.set(between(0.8, 1.15), between(0.5, 0.95), between(1, 1.7));
    lump.rotation.y = between(-0.5, 0.5);
    lump.strokes = 0.5;
  };
  for (const side of [-1, 1]) {
    for (let way = from; way < to - 4;) {
      const size = between(0.42, 0.8);
      heap(way, side, size * 0.8, size);
      if (between(0, 1) < 0.45) {
        heap(way + 0.4, side, 1.15, between(0.5, 0.85));
      }
      way += size * 1.3;
    }
  }
}

/** Where it begins: a bar across the ramp and a sign that nobody obeys. */
function buildStart(hall: Object3D, ramp: IceRamp): void {
  const { halfWidth } = ramp;
  const line = {
    from: 0.9,
    to: 1.3,
    left: () => -halfWidth,
    right: () => halfWidth,
    lift: 0.014,
  };
  addStrip(hall, ramp, line, flat(palette.bone), true);
  const back = addThing(hall, [0, ramp.floorAt(-24), 24]);
  addPart(
    back,
    createBox(2 * halfWidth + 12, 9, 0.5, 0.05),
    cel(colors.wall),
    [0, 2.2, 0],
  );
}

/** Squares across the ice, two posts, and bulbs in between. */
function buildLine(hall: Object3D, ramp: IceRamp): void {
  const { halfWidth } = ramp;
  const { length } = iceRamp;
  const count = 14;
  const wide = (2 * halfWidth) / count;
  for (const row of [0, 1]) {
    for (let square = 0; square < count; square++) {
      const at = -halfWidth + square * wide;
      const strip = {
        from: length + row * 0.6,
        to: length + (row + 1) * 0.6,
        left: (way: number) => ramp.centerAt(way) + at,
        right: (way: number) => ramp.centerAt(way) + at + wide,
        lift: 0.016,
      };
      const color = (square + row) % 2 ? palette.ink : palette.acid;
      addStrip(hall, ramp, strip, flat(color), true);
    }
  }
  const y = ramp.floorAt(length);
  const middle = ramp.centerAt(length);
  for (const side of [-1, 1]) {
    const post = addThing(hall, [
      middle + side * (halfWidth + 0.9),
      y,
      -length,
    ]);
    for (let ring = 0; ring < 6; ring++) {
      const color = ring % 2 ? palette.bone : palette.red;
      addPart(post, createCylinder(0.17, 0.17, 0.6, 14), cel(color), [
        0,
        0.3 + ring * 0.6,
        0,
      ]);
    }
    const flag: FlatPoint[] = [
      [0, 0],
      [-side * 1.3, -0.32],
      [0, -0.75],
    ];
    addPart(post, createCutout(flag), cel(palette.acid), [0, 3.6, 0.05]);
  }
}

/** The wall behind the boxes, with the big door for the trucks. */
function buildEnd(hall: Object3D, ramp: IceRamp): void {
  const z = -(iceRamp.length + iceRamp.runOut + 8.5);
  const width = 2 * (ramp.halfWidth + aisle) + 1;
  const wall = addThing(hall, [0, 0, z]);
  addPart(wall, createBox(width, 9, 0.5, 0.04), cel(colors.wall), [0, 4.4, 0]);
  const door = addThing(hall, [0, 0, z + 0.3]);
  const half = ramp.halfWidth - 0.4;
  addPart(
    door,
    createBox(2 * half + 0.8, 5.2, 0.3, 0.05),
    cel(colors.frame),
    [0, 2.6, 0],
  );
  for (let slat = 0; slat < 9; slat++) {
    const color = slat % 2 ? "#c9dcdc" : "#b4caca";
    addPart(door, createBlock(2 * half, 0.48, 0.16), cel(color), [
      0,
      0.3 + slat * 0.52,
      0.14,
    ]);
  }
  const stripes = createHazardStripes(2 * half, 0.4, 16);
  addDecal(
    door,
    createPanel(2 * half, 0.4),
    flat("#ffffff", { drawing: stripes }),
    [0, 4.96, 0.17],
  );
}
