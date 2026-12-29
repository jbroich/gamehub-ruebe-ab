import { type Group, MathUtils, type Object3D } from "three";
import type { Stage } from "../district-scene.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, Thing } from "../ink/parts.ts";
import {
  createBall,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";
import type { Cue, Director } from "./director.ts";
import type { Gang } from "./gang.ts";
import { potDropMs } from "./timing.ts";

const { clamp, smoothstep } = MathUtils;

const height = 0.78;
const radius = 0.92;
/** Up to the rim, or nobody would see it. */
const soupHeight = height;
const dropHeight = 7;
/** How long the pot still wobbles after its landing, in milliseconds. */
const wobbleMs = 700;

/** Goes around whoever starts a stew, so that they are the first in it. */
export class Pot {
  readonly #pot: Group;
  readonly #bubbles: readonly Object3D[];
  #seconds = 0;

  constructor(scene: Stage) {
    const { pot, bubbles } = buildPot();
    this.#pot = scene.addProp(pot);
    this.#pot.visible = false;
    this.#bubbles = bubbles;
  }

  /** @returns whether anything looks different than before. */
  advance(
    director: Director,
    gang: Gang,
    seconds: number,
    isCalm: boolean,
  ): boolean {
    this.#seconds += seconds;
    const pot = this.#pot;
    const wasVisible = pot.visible;
    const cue = findStew(director.running);
    const place = cue && "figure" in cue.event && cue.event.figure;
    const owner = typeof place === "number" && gang.positionOf(place);
    pot.visible = Boolean(owner);
    if (!cue || !owner) return wasVisible;
    pot.position.copy(owner);
    pot.rotation.set(0, 0, 0);
    pot.scale.setScalar(1);
    if (isCalm) return true;
    if (cue.event.type === "STEW_STARTED") {
      const ageMs = director.ageOf(cue);
      const fall = clamp(ageMs / potDropMs, 0, 1);
      pot.position.y += dropHeight * (1 - fall * fall);
      const swing = clamp(1 - (ageMs - potDropMs) / wobbleMs, 0, 1);
      if (fall === 1) pot.rotation.z = 0.13 * swing * Math.sin(ageMs / 45);
    } else {
      // Gone before the next thing happens on the pad.
      const left = 1 - smoothstep(director.progressOf(cue), 0.94, 1);
      pot.scale.setScalar(Math.max(0.001, left));
    }
    for (const [index, bubble] of this.#bubbles.entries()) {
      const rise = (this.#seconds * 1.3 + index * 0.37) % 1;
      bubble.position.y = soupHeight - 0.06 + rise * 0.1;
      bubble.scale.setScalar(Math.max(0.001, Math.sin(rise * Math.PI)));
    }
    return true;
  }
}

function findStew(running: readonly Cue[]): Cue | undefined {
  return running.findLast(
    ({ event }) =>
      event.type === "STEW_STARTED" || event.type === "TEAMS_DRAWN",
  );
}

/** Large enough that somebody can stand in it. */
function buildPot() {
  const pot = new Thing();
  const iron = cel(palette.iron);
  const wall = createCylinder(radius, radius * 0.9, height, 28);
  addPart(pot, wall, iron, [0, height / 2, 0]);
  const rim = createRing(radius, 0.06, 10, 28);
  addPart(pot, rim, cel(palette.steel), [0, height, 0]).rotation.x =
    Math.PI / 2;
  for (const side of [-1, 1]) {
    const handle = createRing(0.17, 0.05, 10, 14);
    addPart(pot, handle, cel(palette.red), [side * (radius + 0.1), 0.52, 0]);
  }
  const soup = createDisc(radius * 0.93, 28);
  layDown(addDecal(pot, soup, flat(palette.orange), [0, soupHeight + 0.01, 0]));
  const bubbles = Array.from({ length: 7 }, (_, index) => {
    const angle = index * 2.4;
    const reach = 0.55 + (index % 3) * 0.1;
    return addPart(
      pot,
      createBall(0.09 + (index % 2) * 0.03, 10, 8),
      cel(palette.sunset),
      [Math.cos(angle) * reach, soupHeight, Math.sin(angle) * reach],
    );
  });
  return { pot, bubbles };
}
