import { Group, type Object3D, RepeatWrapping } from "three";
import { cel, type Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, layDown } from "../ink/parts.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";
import { createTone, giveTone } from "./emphasis.ts";
import type { Workshop } from "./minigame-scene.ts";

export const railWidth = 0.42;
const railTone = createTone("setting", "#6f6a52");

/** The part of the belt that repeats itself: one arrow on four slats. */
const patternLength = 3.2;
const slatCount = 4;

const pixelsPerMeter = 165;

/** Lighter than everybody who runs on it. The arrows point to where nobody wants to go. */
function createPattern(width: number): Drawing {
  const right = Math.round(width * pixelsPerMeter);
  const bottom = Math.round(patternLength * pixelsPerMeter);
  return {
    width: right,
    height: bottom,
    draw(context) {
      const slat = bottom / slatCount;
      for (let row = 0; row < slatCount; row++) {
        context.fillStyle = row % 2 ? "#938f9b" : "#a5a2ab";
        context.fillRect(0, row * slat, right, slat);
      }
      context.lineWidth = 0.27 * pixelsPerMeter;
      context.lineJoin = "miter";
      // Just dark enough to be seen, because it is not what one has to dodge.
      context.strokeStyle = "#7b7686";
      context.beginPath();
      const tip = 0.6 * pixelsPerMeter;
      const wing = tip + 0.185 * right;
      context.moveTo(right * 0.22, wing);
      context.lineTo(right * 0.5, tip);
      context.lineTo(right * 0.78, wing);
      context.stroke();
    },
  };
}

export interface BeltScenery {
  readonly object: Object3D;
  /** Shows the belt after it has moved this many meters. */
  move(distance: number): void;
}

/** Where a belt lies. It moves from `to` to `from`. */
export interface BeltPlace {
  /** Between the rails, on both sides of the middle. */
  readonly halfWidth: number;
  readonly from: number;
  readonly to: number;
}

/** A belt along z. For another direction, turn the object. */
export function buildBelt(
  { baker, materials }: Workshop,
  { halfWidth, from, to }: BeltPlace,
): BeltScenery {
  const width = 2 * halfWidth + 0.2;
  const length = to - from;
  const pattern = createPattern(width);
  const belt = addThing(new Group());
  const panel = createPanel(width, length);
  const uv = panel.getAttribute("uv");
  for (let corner = 0; corner < uv.count; corner++) {
    uv.setY(corner, (uv.getY(corner) * length) / patternLength);
  }
  const middleZ = (from + to) / 2;
  const rubber = cel("#ffffff", { drawing: pattern });
  layDown(addPart(belt, panel, rubber, [0, 0, middleZ]));

  const texture = materials.textureOf(pattern);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return {
    object: materials.createGroup(baker.bake(belt)),
    move(distance) {
      // The top of the drawing lies at the far end, where the belt moves to.
      texture.offset.y = -(distance / patternLength) % 1;
    },
  };
}

/** Yellow and black, so that at least nobody falls off at the side. */
export function addRails(
  parent: Object3D,
  { halfWidth, from, to }: BeltPlace,
  /** How low the floor is. The belt itself is at 0. */
  floorY: number,
): void {
  const middleZ = (from + to) / 2;
  const railLength = to - from;
  const height = 0.46;
  const blockDistance = 1;
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + railWidth / 2 + 0.03);
    const rail = addThing(parent, [x, 0.06, middleZ]);
    giveTone(rail, railTone);
    const bar = createBox(railWidth, height, railLength, 0.04);
    addPart(rail, bar, cel(palette.acid));
    for (
      let z = -railLength / 2 + 0.4;
      z < railLength / 2;
      z += blockDistance
    ) {
      const block = createBox(railWidth + 0.02, height + 0.02, 0.38, 0.01);
      addPart(rail, block, cel(palette.ink), [0, 0, z]);
    }
    const flank = createBox(railWidth - 0.1, -floorY, railLength, 0.03);
    addPart(parent, flank, cel(palette.slate), [x, floorY / 2 - 0.12, middleZ]);
  }
}
