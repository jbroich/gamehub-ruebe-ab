import type { Object3D } from "three";
import { district as pads, type Pad } from "../../../shared/map.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { padSymbols } from "./pad-symbols.ts";

/** How far a figure stands above the ground of its pad. */
export const padHeight = 0.14;
const cornerCount = 8;
/** From the middle to a corner. To the sides, it is a little less. */
export const padRadius = 0.9;
const symbolRadius = 0.8;
/**
 * There are only so many numbers for things, see `Baker`. Pads that share one
 * lie so far apart that they never touch in the picture.
 */
const sheetCount = 12;
/** From the middle of a pad, a way starts and ends below the plate. */
const wayStart = 0.8;
/** Where a way leads up or down, only the way there is painted. */
const stubLength = 0.75;

/** The pads of the board, with a painted arrow wherever a way leads. */
export function buildPads(district: Object3D): void {
  const sheets = Array.from({ length: sheetCount }, () => addThing(district));
  for (const [number, pad] of pads.entries()) {
    const sheet = sheets[number % sheetCount];
    if (sheet) addPad(sheet, pad);
  }
  for (const pad of pads) {
    for (const { to } of pad.next) {
      const next = pads[to];
      if (next) addWay(district, pad, next, pad.next.length > 1);
    }
  }
}

/** A steel plate, held by a rivet at every corner. */
function addPad(sheet: Thing, { x, y, z, kind, area }: Pad): void {
  const pad = addGroup(sheet, [x, y, z]);
  const plate = createCylinder(
    padRadius - 0.04,
    padRadius,
    padHeight,
    cornerCount,
  );
  const steel = addPart(pad, plate, cel("#cfd2c4"), [0, padHeight / 2, 0]);
  steel.rotation.y = Math.PI / cornerCount;
  if (area === "CANAL" && y > 0) {
    // Bridges are bent and pads are not, so girders fill the gap.
    const girder = createBox(1.5, 0.3, 1.5, 0.02);
    addPart(pad, girder, cel(palette.iron), [0, -0.15, 0]);
  }
  const symbol = createDisc(symbolRadius, cornerCount, Math.PI / cornerCount);
  const paint = cel("#ffffff", { drawing: padSymbols[kind] });
  layDown(addDecal(pad, symbol, paint, [0, 0.146, 0]));
  for (let rivet = 0; rivet < cornerCount; rivet++) {
    const angle = rivet * 0.785;
    addDecal(pad, createBall(0.034, 6, 5), flat(palette.ink), [
      Math.cos(angle) * 0.79,
      0.15,
      Math.sin(angle) * 0.79,
    ]);
  }
}

/** An arrow in worn paint. At a fork it is yellow, because it is a choice. */
function addWay(
  district: Object3D,
  from: Pad,
  to: Pad,
  isChoice: boolean,
): void {
  const isLevel = Math.abs(from.y - to.y) < 0.05;
  // Ramps and bridges show the way themselves.
  if (!isLevel && from.y > 0.05) return;
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const start = wayStart;
  const end = isLevel ? distance - wayStart : start + stubLength;
  const way = addGroup(district, [from.x, from.y + 0.013, from.z]);
  way.rotation.y = Math.atan2(from.z - to.z, to.x - from.x);
  const paint = flat(isChoice ? palette.acid : palette.bone);
  const ink = flat(palette.ink);
  const middle = (start + end) / 2;
  layDown(addDecal(way, createPanel(end - start, 0.46), ink, [middle, 0, 0]));
  layDown(
    addDecal(way, createPanel(end - start, 0.36), paint, [middle, 0.004, 0]),
  );
  const arrow: FlatPoint[] = [
    [0.13, 0],
    [-0.07, 0.15],
    [-0.13, 0.15],
    [-0.13, -0.15],
    [-0.07, -0.15],
  ];
  layDown(addDecal(way, createCutout(arrow), ink, [middle, 0.008, 0]));
}
