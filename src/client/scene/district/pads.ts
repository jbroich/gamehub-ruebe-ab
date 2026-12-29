import { type Group, type Object3D, Vector3 } from "three";
import {
  district as pads,
  type Pad,
  type PadKind,
} from "../../../shared/map.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { rankAs } from "./emphasis.ts";
import { padColors, padSymbols } from "./pad-symbols.ts";
import { buildStartStage } from "./start-stage.ts";

const cornerCount = 8;
/** From the middle to a corner. All pads are of the same size. */
export const padRadius = 0.82;
/** Of the strip of the way, more or less */
export const groundHeight = 0.035;
/** How far a figure stands above the ground on a pad. */
export const padHeight = 0.14;
/**
 * There are only so many numbers for things, see `Baker`. Pads that share one
 * lie so far apart that they never touch in the picture.
 */
const sheetCount = 12;

/**
 * The pads of the board, with an arrow wherever a way leads. Something stands on
 * the special ones that nobody mixes up.
 */
export function buildPads(district: Object3D): void {
  const sheets = Array.from({ length: sheetCount }, () =>
    rankAs(addThing(district), "PAD"),
  );
  const arrows = rankAs(addGroup(district), "PAD");
  for (const [number, pad] of pads.entries()) {
    if (pad.kind === "START") {
      buildStartStage(district, pad);
      continue;
    }
    const sheet = sheets[number % sheetCount];
    if (sheet) addPad(sheet, pad);
    for (const { to } of pad.next) {
      const next = pads[to];
      if (next) addArrow(arrows, pad, next, pad.next.length > 1);
    }
  }
}

/** Where the way leads straight away from the camera, as on every bridge */
export const crampedSize = 0.62;

/** Whether a tall sign would stand in front of the pad behind this one. */
export function hidesAnother({ x, z }: Pick<Pad, "x" | "z">): boolean {
  return pads.some(
    (other) => Math.abs(other.x - x) < 1.2 && z > other.z && z - other.z < 2.7,
  );
}

function addPad(sheet: Object3D, { x, y, z, kind, area }: Pad): void {
  const pad = addGroup(sheet, [x, y, z]);
  const plate = createCylinder(
    padRadius - 0.03,
    padRadius,
    padHeight,
    cornerCount,
  );
  const paint = cel(palette.iron);
  const side = addPart(pad, plate, paint, [0, padHeight / 2, 0]);
  side.rotation.y = Math.PI / cornerCount;
  if (area === "CANAL" && y > 0) {
    // Bridges are bent and pads are not, so girders fill the gap.
    const width = padRadius * 1.65;
    const girder = createBox(width, 0.3, width, 0.02);
    addPart(pad, girder, cel(palette.iron), [0, -0.15, 0]);
  }
  const top = createDisc(padRadius - 0.07, cornerCount, Math.PI / cornerCount);
  // Shines a bit by itself: in a blue shadow, no color is what it seems to be.
  const symbol = flat("#ffffff", { drawing: padSymbols[kind] });
  layDown(addDecal(pad, top, symbol, [0, padHeight + 0.006, 0]));
  if (kind === "TRAP") return addTeeth(addGroup(pad, [0, padHeight, 0]));
  const isCramped = hidesAnother({ x, z });
  const place = isCramped ? cramped : { x: 0, z: behind };
  const sign = addGroup(pad, [place.x, padHeight, place.z]);
  if (isCramped) sign.scale.setScalar(crampedSize);
  signs[kind]?.(sign);
}

/** From the middle of a pad to its edge, which is closest at the flat sides */
function edgeTowards(angle: number): number {
  const side = (Math.PI * 2) / cornerCount;
  const aside = angle - Math.round(angle / side) * side;
  return (padRadius * Math.cos(side / 2)) / Math.cos(aside);
}

/** Between the edges of the pads and the arrow */
const arrowGap = 0.035;
/** An arrow does not get any longer than this, from its middle to its tip. */
const longestArrow = 0.26;

/**
 * One bold arrow from pad to pad, which fits between them as a whole. At a fork
 * it is yellow: it is a choice.
 */
function addArrow(
  arrows: Object3D,
  from: Pad,
  to: Pad,
  isChoice: boolean,
): void {
  const isLevel = Math.abs(from.y - to.y) < 0.05;
  // Ramps and bridges show the way themselves.
  if (!isLevel && from.y > 0.05) return;
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const angle = Math.atan2(from.z - to.z, to.x - from.x);
  const edge = edgeTowards(angle);
  const start = edge + arrowGap;
  const end = isLevel ? distance - edge - arrowGap : start + 0.5;
  const reach = Math.min(longestArrow, (end - start) / 2);
  const breadth = reach * 1.35;
  const arrow = addGroup(arrows, [from.x, from.y + 0.034, from.z]);
  arrow.rotation.y = angle;
  const middle = (start + end) / 2;
  for (const [size, color, lift] of isChoice
    ? ([
        [1, palette.ink, 0],
        [0.68, palette.acid, 0.004],
      ] as const)
    : ([[1, palette.ink, 0]] as const)) {
    const shape = createCutout(createArrow(reach * size, breadth * size));
    layDown(addDecal(arrow, shape, flat(color), [middle, lift, 0]));
  }
}

/** Filled, or nothing of it would be left at this size */
function createArrow(reach: number, breadth: number): FlatPoint[] {
  return [
    [reach, 0],
    [-reach, breadth],
    [-reach * 0.6, 0],
    [-reach, -breadth],
  ];
}

/** Behind the feet of whoever stands there. No sign is higher than a belly. */
const behind = -0.8;
/** A small one stands to the right, or it would hide the next pad. */
const cramped = { x: 0.44, z: -0.56 };
/** Where a pole stands on a turf, see `Pennants` */
export const polePlace = { x: -0.62, z: -0.48 };

interface Spot {
  readonly x: number;
  readonly z: number;
  /** How far it reaches to all sides */
  readonly reach: number;
}

/**
 * What nobody can stand in, compared to the middle of the pad. The teeth of a
 * trap do not count, they are shorter than a boot.
 */
const spots: Partial<Record<PadKind, readonly Spot[]>> = {
  DUEL: [-0.3, 0, 0.3].map((x) => ({ x, z: behind, reach: 0.16 })),
  STEW: [-0.13, 0.13].map((x) => ({ x, z: behind, reach: 0.32 })),
  SWAP: [-0.27, 0.27].map((x) => ({ x, z: behind, reach: 0.2 })),
  // The flag of the pole, too
  TURF: [0, 0.25, 0.5, 0.75].map((along) => ({
    x: polePlace.x + along,
    z: polePlace.z,
    reach: 0.06,
  })),
};

/** Where on the map the sign of a pad stands */
export function findSpots({ x, z, kind }: Pad): Spot[] {
  const isCramped = kind !== "TURF" && hidesAnother({ x, z });
  return (spots[kind] ?? []).map((spot) => ({
    x: x + (isCramped ? cramped.x + spot.x * crampedSize : spot.x),
    z: z + (isCramped ? cramped.z : spot.z),
    reach: spot.reach * (isCramped ? crampedSize : 1),
  }));
}

/**
 * What stands on the special pads. Each has an outline of its own, so that it
 * also works from far away and without colors. A kiosk has its booth, and a turf
 * its flag, see `Pennants`.
 */
const signs: Partial<Record<PadKind, (pad: Group) => void>> = {
  DUEL(pad) {
    // Two bats that cannot wait
    for (const side of [1, -1]) {
      const foot = new Vector3(side * 0.42, 0.02, 0);
      const middle = new Vector3(-side * 0.08, 0.5, side * 0.05);
      const end = new Vector3(-side * 0.5, 1, side * 0.05);
      addRod(pad, foot, middle, [0.045, 0.06], cel(palette.oldWood));
      addRod(pad, middle, end, [0.075, 0.125], cel(palette.palePlank));
    }
  },
  STEW(pad) {
    // Broad but not deep, or it would touch whoever stands in front of it.
    const pot = addGroup(pad);
    pot.scale.x = 1.4;
    const iron = cel(palette.rubber);
    const body = addPart(pot, createBall(0.32, 20, 14), iron, [0, 0.27, 0]);
    body.scale.y = 0.85;
    addPart(pot, createCylinder(0.33, 0.3, 0.1, 20), iron, [0, 0.5, 0]);
    const soup = createCylinder(0.26, 0.26, 0.04, 20);
    addPart(pot, soup, cel(padColors.STEW), [0, 0.56, 0]);
    const spoon = cel(palette.palePlank);
    const [low, high] = [new Vector3(0.05, 0.5, 0), new Vector3(0.28, 0.95, 0)];
    addRod(pot, low, high, 0.045, spoon);
  },
  SWAP(pad) {
    const arrow: FlatPoint[] = [
      [0, 0.46],
      [0.27, 0.12],
      [0.11, 0.12],
      [0.11, -0.4],
      [-0.11, -0.4],
      [-0.11, 0.12],
      [-0.27, 0.12],
    ];
    for (const [side, color] of [
      [-1, padColors.SWAP],
      [1, palette.bone],
    ] as const) {
      const part = addPart(pad, createSlab(arrow, 0.08), cel(color), [
        side * 0.27,
        0.52,
        -0.04,
      ]);
      if (side > 0) part.rotation.z = Math.PI;
    }
  },
};

/** The trap is open, and it has been hungry for a while. */
function addTeeth(pad: Group): void {
  const teeth = 12;
  for (let tooth = 0; tooth < teeth; tooth++) {
    const angle = ((tooth + 0.5) / teeth) * Math.PI * 2;
    const part = addPart(pad, createCone(0.1, 0.32, 4), cel(palette.bone), [
      Math.cos(angle) * 0.74,
      0.16,
      Math.sin(angle) * 0.74,
    ]);
    part.rotation.set(-Math.sin(angle) * 0.35, 0, Math.cos(angle) * 0.35);
  }
}
