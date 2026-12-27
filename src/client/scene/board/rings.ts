import type { Group } from "three";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import { padHeight } from "../district/pads.ts";
import { buildRing } from "./props.ts";

/** Lets the pads shine that matter right now. */
export class Rings {
  readonly #scene: Stage;
  readonly #rings: Group[] = [];
  #pads: readonly number[] = [];
  #seconds = 0;

  constructor(scene: Stage) {
    this.#scene = scene;
    // The first one is there from the start, so that nobody waits for it later.
    this.#addRing(this.#scene.addProp(buildRing()));
  }

  /** @returns whether anything looks different than before. */
  show(pads: readonly number[]): boolean {
    if (
      pads.length === this.#pads.length &&
      pads.every((pad, index) => pad === this.#pads[index])
    ) {
      return false;
    }
    this.#pads = [...pads];
    for (const [index, pad] of pads.entries()) {
      const ring = this.#rings[index] ?? this.#copyRing();
      ring.position.copy(standingPlaceOn(pad));
      ring.position.y -= padHeight;
    }
    for (const [index, ring] of this.#rings.entries()) {
      ring.visible = index < pads.length;
    }
    return true;
  }

  /** @returns whether anything moves. */
  advance(seconds: number, isCalm: boolean): boolean {
    if (this.#pads.length === 0) return false;
    this.#seconds += seconds;
    const pulse = isCalm ? 1 : 1 + 0.06 * Math.sin(this.#seconds * 6);
    for (const ring of this.#rings) ring.scale.set(pulse, 1, pulse);
    return !isCalm;
  }

  #copyRing(): Group {
    const [pattern] = this.#rings;
    if (!pattern) throw new Error("There is no ring to copy");
    return this.#addRing(this.#scene.addCopy(pattern));
  }

  #addRing(ring: Group): Group {
    ring.visible = false;
    this.#rings.push(ring);
    return ring;
  }
}
