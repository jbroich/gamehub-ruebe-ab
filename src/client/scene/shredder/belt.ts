import { Group, type Object3D, RepeatWrapping } from "three";
import { shredder } from "../../../shared/minigames/shredder.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { createBall, createBox, createPanel } from "../shapes/geometries.ts";
import { beltEndZ, floorY, railWidth, teethZ } from "./measures.ts";

/** The part of the belt that repeats itself: one arrow on four slats. */
const patternLength = 3.2;
const slatCount = 4;
const beltStartZ = teethZ - 1.2;
const length = beltEndZ - beltStartZ;

const pixelsPerMeter = 165;

/** Slats and arrows that point to where nobody wants to go. */
function createPattern(width: number): Drawing {
  const right = Math.round(width * pixelsPerMeter);
  const bottom = Math.round(patternLength * pixelsPerMeter);
  return {
    width: right,
    height: bottom,
    draw(context) {
      const slat = bottom / slatCount;
      for (let row = 0; row < slatCount; row++) {
        context.fillStyle = row % 2 ? "#35323f" : "#444152";
        context.fillRect(0, row * slat, right, slat);
      }
      context.lineWidth = 0.27 * pixelsPerMeter;
      context.lineJoin = "miter";
      context.strokeStyle = "#d99a1c";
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

export function buildBelt(
  { baker, materials }: Workshop,
  halfWidth: number,
): BeltScenery {
  const width = 2 * halfWidth + 0.2;
  const pattern = createPattern(width);
  const belt = addThing(new Group());
  const panel = createPanel(width, length);
  const uv = panel.getAttribute("uv");
  for (let corner = 0; corner < uv.count; corner++) {
    uv.setY(corner, (uv.getY(corner) * length) / patternLength);
  }
  const middleZ = (beltStartZ + beltEndZ) / 2;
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

/** Nobody gets any further towards the camera, only crates do not care. */
const barrierZ = shredder.halfDepth + 0.12;

/** The rules stop everybody at the front, so there has to be something. */
export function addLightBarrier(hall: Object3D, halfWidth: number): void {
  const beam = flat(palette.red, { isPulledForward: true });
  const line = createPanel(2 * halfWidth, 0.07);
  layDown(addDecal(hall, line, beam, [0, 0.01, barrierZ]));
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + railWidth / 2);
    const post = addThing(hall, [x, 0.45, barrierZ]);
    addPart(post, createBox(0.24, 0.42, 0.3, 0.04), cel(palette.iron));
    const eye = createBall(0.085, 12, 8);
    addDecal(post, eye, flat("#ff5a2a"), [-side * 0.12, 0.05, 0]);
    addDecal(post, eye, flat("#ff5a2a"), [0, 0.05, 0.15]);
  }
}

/** Yellow and black, so that at least nobody falls off at the side. */
export function addRails(hall: Object3D, halfWidth: number): void {
  const middleZ = (teethZ + beltEndZ) / 2;
  const railLength = beltEndZ - teethZ;
  const height = 0.46;
  const blockDistance = 1;
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + railWidth / 2 + 0.03);
    const rail = addThing(hall, [x, 0.06, middleZ]);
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
    addPart(hall, flank, cel(palette.slate), [x, floorY / 2 - 0.12, middleZ]);
  }
}
