import { type Group, MathUtils, Vector3 } from "three";
import type { Stage } from "../district-scene.ts";
import { findHandover } from "./close-up.ts";
import type { Cue, Director } from "./director.ts";
import type { Gang } from "./gang.ts";
import { paymentsIn } from "./payments.ts";
import { buildBundle } from "./props.ts";
import {
  cashDelayMs,
  cashFlightMs,
  cashFlightPerBundleMs,
  countBundles,
  handoverFlightMs,
  planHandover,
} from "./timing.ts";

/** More are never on their way at the same time, except for a rich payday. */
const poolSize = 10;
/** Where the cash ends up, above the feet */
const pocketHeight = 1.3;
/** Far above the picture, even for somebody who stands high up */
const outOfSight = 6;
/** In front of the figure, or its own body would hide it */
const inFront = 0.75;

/** Bundles of cash that fly to whoever gets them. */
export class Cash {
  readonly #bundles: readonly Group[];
  readonly #from = new Vector3();
  readonly #to = new Vector3();
  #used = 0;

  constructor(scene: Stage) {
    this.#bundles = Array.from({ length: poolSize }, () => {
      const bundle = scene.addProp(buildBundle());
      bundle.visible = false;
      return bundle;
    });
  }

  advance(director: Director, gang: Gang, isCalm: boolean): boolean {
    const usedBefore = this.#used;
    this.#used = 0;
    if (!isCalm) {
      for (const cue of director.running) this.#fly(director, cue, gang);
    }
    for (let index = this.#used; index < usedBefore; index++) {
      const bundle = this.#bundles[index];
      if (bundle) bundle.visible = false;
    }
    return this.#used + usedBefore > 0;
  }

  /** Up from whoever pays, and down to whoever gets it, wherever they stand. */
  #handOver(ageMs: number, amount: number, from: Vector3, to: Vector3): void {
    const { count, delay, leavesAt, fallsAt } = planHandover(amount);
    for (let number = 0; number < count; number++) {
      for (const isRising of [true, false]) {
        const startsAt = (isRising ? leavesAt : fallsAt) + number * delay;
        const progress = (ageMs - startsAt) / handoverFlightMs;
        if (progress <= 0 || progress >= 1) continue;
        const bundle = this.#bundles[this.#used];
        if (!bundle) return;
        this.#used++;
        bundle.visible = true;
        bundle.position.copy(isRising ? from : to);
        bundle.position.x += (number - (count - 1) / 2) * 0.16;
        // Slow where it is to be seen: when it leaves, and when it is caught.
        const way = isRising ? progress ** 2 : (1 - progress) ** 1.3;
        bundle.position.y += pocketHeight + outOfSight * way;
        bundle.position.z += inFront;
        bundle.rotation.set(
          0.5 + progress * 1.6,
          number * 0.9 + progress * 2,
          0.25,
        );
        const size = isRising ? progress * 8 : (1 - progress) * 8;
        bundle.scale.setScalar(1.25 * MathUtils.clamp(size, 0, 1));
      }
    }
  }

  #fly(director: Director, cue: Cue, gang: Gang): void {
    const payments = paymentsIn(cue.event);
    const [payer] = payments.filter(({ amount }) => amount < 0);
    const [winner] = payments.filter(({ amount }) => amount > 0);
    // Whoever buys a turf pays nobody who could be seen.
    const to = winner && gang.positionOf(winner.figure);
    if (!winner || !to) return;
    const from = payer && gang.positionOf(payer.figure);
    if (from && findHandover(cue.event)) {
      this.#handOver(director.ageOf(cue), winner.amount, from, to);
      return;
    }
    const isFromTheSky =
      cue.event.type === "PAID_OUT" || cue.event.type === "BET_WON";
    const count = countBundles(winner.amount);
    for (let number = 0; number < count; number++) {
      const progress =
        (director.ageOf(cue) - number * cashDelayMs) /
        (cashFlightMs + count * cashFlightPerBundleMs);
      if (progress <= 0 || progress >= 1) continue;
      const bundle = this.#bundles[this.#used];
      if (!bundle) return;
      this.#used++;
      bundle.visible = true;
      this.#to.copy(to);
      this.#to.y += pocketHeight;
      this.#from.copy(to);
      // Found cash comes out of the pad in front of the feet.
      if (isFromTheSky) this.#from.y += 5.5;
      else this.#from.z += 0.5;
      this.#from.x += (number - (count - 1) / 2) * 0.9;
      bundle.position.lerpVectors(this.#from, this.#to, progress);
      const height = isFromTheSky ? 0 : 3.4;
      bundle.position.y += 4 * height * progress * (1 - progress) * 0.5;
      bundle.position.z += Math.sin(progress * Math.PI) * 0.9;
      bundle.rotation.set(
        progress * 5 + number,
        number * 2 + progress * 3,
        0.4,
      );
      const shrinking = MathUtils.clamp((1 - progress) * 6, 0, 1);
      bundle.scale.setScalar(1.25 * Math.min(1, progress * 8) * shrinking);
    }
  }
}
