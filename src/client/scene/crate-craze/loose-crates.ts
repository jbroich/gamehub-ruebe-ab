import type { Collapse } from "../../../shared/minigames/crate-craze.ts";
import { crateSizes } from "../../../shared/minigames/crate-tower.ts";
import {
  topple,
  type FallingCrate,
} from "../../minigames/crate-craze/topple.ts";
import { createRandom } from "../shapes/random.ts";
import type { Crates } from "./crates.ts";
import type { Debris } from "./debris.ts";
import { groundY } from "./measures.ts";

/** Whoever opens the page later than that has missed it. */
const longestFall = 2;

interface LooseCrate extends FallingCrate {
  readonly foot: { readonly x: number; readonly z: number };
  /** Towards the camera, so that nothing hits the towers next to it. */
  readonly speedZ: number;
  readonly tumble: number;
  seconds: number;
  isBroken: boolean;
}

/** Everything that fell off the towers, until it hits the ground and bursts. */
export class LooseCrates {
  /** The same round always ends in the same mess. */
  readonly #random = createRandom(815);
  #crates: LooseCrate[] = [];

  /** @param foot Where the tower stands. */
  drop(collapse: Collapse, foot: LooseCrate["foot"], seconds: number): void {
    const { between } = this.#random;
    if (seconds > longestFall) return;
    for (const crate of topple(collapse)) {
      this.#crates.push({
        ...crate,
        foot,
        speedZ: between(1.6, 4.2),
        tumble: between(-1, 4.5),
        seconds,
        isBroken: false,
      });
    }
  }

  advance(seconds: number, crates: Crates, debris: Debris): void {
    for (const crate of this.#crates) {
      crate.seconds += seconds;
      const { kind, foot, speedZ, tumble } = crate;
      const seat = crate.placeAt(crate.seconds);
      const flight = Math.max(0, crate.flightAt(crate.seconds));
      const x = foot.x + seat.x;
      const z = foot.z + speedZ * flight;
      const { halfWidth, height } = crateSizes[kind];
      if (seat.y < groundY + 0.6 * Math.min(halfWidth, height / 2)) {
        crate.isBroken = true;
        const middle = x + (height / 2) * Math.sin(seat.angle);
        debris.burst(kind, { x: middle, y: groundY + 0.15, z });
        continue;
      }
      const joint = crates.show(kind, { ...seat, x }, z);
      if (joint) joint.rotation.x = tumble * flight;
    }
    this.#crates = this.#crates.filter(({ isBroken }) => !isBroken);
  }
}
