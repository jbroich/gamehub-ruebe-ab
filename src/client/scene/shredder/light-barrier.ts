import type { Object3D } from "three";
import { shredder } from "../../../shared/minigames/shredder.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import { railWidth } from "../minigame/moving-belt.ts";
import { createBall, createBox, createPanel } from "../shapes/geometries.ts";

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
