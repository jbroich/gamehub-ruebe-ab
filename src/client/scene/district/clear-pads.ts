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
import { clearPadColors, clearPadSymbols } from "./clear-pad-symbols.ts";
import { rankAs } from "./emphasis.ts";
import { padHeight } from "./pads.ts";

const cornerCount = 8;
/** Nothing special happens on a pad with cash, so it is just a stone. */
const cashRadius = 0.57;
const specialRadius = 0.82;
/** See `buildPads`: as few numbers for things as possible */
const sheetCount = 12;

const radiusOf = (kind: PadKind) =>
  kind === "CASH" ? cashRadius : specialRadius;

/**
 * The pads for whoever sees them for the first time. Special ones are larger
 * than the others, and something stands on them that nobody can mix up.
 */
export function buildClearPads(district: Object3D): void {
  const sheets = Array.from({ length: sheetCount }, () =>
    rankAs(addThing(district), "PAD"),
  );
  const arrows = rankAs(addGroup(district), "PAD");
  for (const [number, pad] of pads.entries()) {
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
  const isSpecial = kind !== "CASH";
  const radius = radiusOf(kind);
  // Round and angular ones differ even without any color.
  const sides = isSpecial ? cornerCount : 24;
  const plate = createCylinder(radius - 0.03, radius, padHeight, sides);
  const paint = cel(isSpecial ? palette.iron : palette.concrete);
  const side = addPart(pad, plate, paint, [0, padHeight / 2, 0]);
  side.rotation.y = Math.PI / sides;
  if (area === "CANAL" && y > 0) {
    // Bridges are bent and pads are not, so girders fill the gap.
    const width = radius * 1.65;
    const girder = createBox(width, 0.3, width, 0.02);
    addPart(pad, girder, cel(palette.iron), [0, -0.15, 0]);
  }
  const top = createDisc(radius - 0.07, sides, Math.PI / sides);
  // Shines a bit by itself: in a blue shadow, no color is what it seems to be.
  const symbol = flat("#ffffff", { drawing: clearPadSymbols[kind] });
  layDown(addDecal(pad, top, symbol, [0, padHeight + 0.006, 0]));
  const sign = addGroup(pad, [0, padHeight, 0]);
  if (hidesAnother({ x, z })) sign.scale.setScalar(crampedSize);
  signs[kind]?.(sign);
}

/** One bold arrow from pad to pad. At a fork it is yellow: it is a choice. */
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
  const start = radiusOf(from.kind) - 0.05;
  const end = isLevel ? distance - radiusOf(to.kind) + 0.05 : start + 0.6;
  const reach = Math.min(0.38, Math.max(0.24, (end - start) / 2));
  const arrow = addGroup(arrows, [from.x, from.y + 0.034, from.z]);
  arrow.rotation.y = Math.atan2(from.z - to.z, to.x - from.x);
  const middle = (start + end) / 2;
  for (const [size, color, lift] of isChoice
    ? ([
        [1.4, palette.ink, 0],
        [0.95, palette.acid, 0.004],
      ] as const)
    : ([[1, palette.ink, 0]] as const)) {
    const shape = createCutout(createArrow(reach * size, 0.45 * size));
    layDown(addDecal(arrow, shape, flat(color), [middle, lift, 0]));
  }
}

/** Broad, so that much of it is to be seen from the low angle of the camera */
function createArrow(reach: number, breadth: number): FlatPoint[] {
  return [
    [reach, 0],
    [-reach * 0.5, breadth],
    [-reach, breadth],
    [-reach * 0.35, 0],
    [-reach, -breadth],
    [-reach * 0.5, -breadth],
  ];
}

/** Behind the feet of whoever stands there, and no higher than a belly */
const back = -0.6;

/**
 * What stands on the special pads. Each has an outline of its own, so that it
 * also works from far away and without colors. A kiosk has its booth, and a turf
 * its flag, see `Pennants`.
 */
const signs: Partial<Record<PadKind, (pad: Group) => void>> = {
  DUEL(pad) {
    // Two bats that cannot wait
    for (const side of [1, -1]) {
      const foot = new Vector3(side * 0.42, 0.02, back);
      const middle = new Vector3(-side * 0.08, 0.5, back + side * 0.05);
      const end = new Vector3(-side * 0.5, 1, back + side * 0.05);
      addRod(pad, foot, middle, [0.045, 0.06], cel(palette.oldWood));
      addRod(pad, middle, end, [0.075, 0.125], cel(palette.palePlank));
    }
  },
  STEW(pad) {
    const pot = addGroup(pad, [0, 0, back + 0.04]);
    const iron = cel(palette.rubber);
    const body = addPart(pot, createBall(0.4, 20, 14), iron, [0, 0.36, 0]);
    body.scale.y = 0.82;
    addPart(pot, createCylinder(0.4, 0.36, 0.12, 20), iron, [0, 0.62, 0]);
    const soup = createCylinder(0.33, 0.33, 0.04, 20);
    addPart(pot, soup, cel(clearPadColors.STEW), [0, 0.68, 0]);
    const spoon = cel(palette.palePlank);
    const [low, high] = [new Vector3(0.08, 0.6, 0), new Vector3(0.42, 1.1, 0)];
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
      [-1, clearPadColors.SWAP],
      [1, palette.bone],
    ] as const) {
      const part = addPart(pad, createSlab(arrow, 0.08), cel(color), [
        side * 0.27,
        0.52,
        back,
      ]);
      if (side > 0) part.rotation.z = Math.PI;
    }
  },
  TRAP(pad) {
    // It is open, and it has been hungry for a while.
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
  },
};
