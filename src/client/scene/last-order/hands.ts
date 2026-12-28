import { MathUtils, Vector3 } from "three";
import {
  type Deed,
  type Kitchen,
  lastOrder,
  type LastOrderDetails,
} from "../../../shared/minigames/last-order.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Counters } from "./counters.ts";
import { flightSteps } from "./counters.ts";
import type { Pantry } from "./pantry.ts";

const { clamp, lerp } = MathUtils;

/** Larger than it is, because everybody has to see who has what. */
const carriedSize = 1.5;
/** From the top of the head to the middle of whatever lies on it. */
const headroom = 0.36;
/** So much higher, the name hangs then. */
export const raisedBy = 0.72;
/** Before it is gone, it blinks for so long. */
const blinkSteps = 45;

/** Everything that is not in its place: above heads, in the air, on the floor. */
export class Hands {
  readonly #heights: readonly number[];
  readonly #kitchen: Kitchen;
  readonly #counters: Counters;
  readonly #from = new Vector3();
  readonly #to = new Vector3();

  /** @param heights Of everybody, from the ground to the top of the head. */
  constructor(
    heights: readonly number[],
    kitchen: Kitchen,
    counters: Counters,
  ) {
    this.#heights = heights;
    this.#kitchen = kitchen;
    this.#counters = counters;
  }

  show(
    details: LastOrderDetails,
    pawns: readonly Pawn[],
    pantry: Pantry,
    step: number,
  ): void {
    pawns.forEach((pawn, position) => {
      const latest = details.deeds.findLast(
        ({ by, what }) => by === position && what !== "FINISH",
      );
      const kind = details.carried[position] ?? null;
      const age = step - (latest?.step ?? -Infinity);
      const share = clamp(age / flightSteps, 0, 1);
      this.#findHead(position, pawn, this.#to);
      if (kind !== null) {
        if (latest && share < 1) {
          this.#findSource(details, latest, pawn, this.#from);
        } else this.#from.copy(this.#to);
        this.#fly(kind, share, pantry);
      } else if (latest?.what === "BRING" && share < 1) {
        // On its way from the head to the counter.
        this.#from.copy(this.#to);
        const finish = details.deeds.findLast(
          ({ by, what, step: at }) =>
            by === position && what === "FINISH" && at === latest.step,
        );
        const order = finish?.order ?? details.orders[position] ?? [];
        this.#counters.placeOf(position, order.indexOf(latest.kind), this.#to);
        this.#fly(latest.kind, share, pantry);
      }
    });
  }

  #fly(kind: number, share: number, pantry: Pantry): void {
    const food = pantry.take(kind);
    if (!food) return;
    food.position.lerpVectors(this.#from, this.#to, share);
    food.position.y += 1.6 * share * (1 - share);
    const tumble = share < 1 ? share * Math.PI * 2 : 0;
    food.rotation.set(-0.35, 0, tumble);
    food.scale.setScalar(carriedSize);
  }

  #findHead(position: number, { x, y, z }: Pawn, target: Vector3): Vector3 {
    const height = this.#heights[position] ?? 2;
    return target.set(x, y + height + headroom, z);
  }

  #findSource(
    { orders }: LastOrderDetails,
    { what, kind, victim }: Deed,
    { x, z }: Pawn,
    target: Vector3,
  ): Vector3 {
    const crate = this.#kitchen.crates[kind];
    if (what === "TAKE" && crate) {
      return target.set(crate.x, lastOrder.crate.height + 0.3, crate.z);
    }
    if (what === "STEAL" && victim !== undefined) {
      const slot = Math.max(0, orders[victim]?.indexOf(kind) ?? 0);
      return this.#counters.placeOf(victim, slot, target);
    }
    return target.set(x, 0.2, z);
  }

  showLoose({ loose }: LastOrderDetails, pantry: Pantry, step: number): void {
    const { landingSteps, looseSteps } = lastOrder;
    for (const { id, kind, step: lost, from, x, z } of loose) {
      const age = step - lost;
      const left = looseSteps - age;
      if (left < blinkSteps && Math.floor(left / 4) % 2 === 0) continue;
      const food = pantry.take(kind);
      if (!food) continue;
      const share = clamp(age / landingSteps, 0, 1);
      food.position.set(
        lerp(from.x, x, share),
        0.2 + 2.2 * (1 - share) + 2.6 * share * (1 - share),
        lerp(from.z, z, share),
      );
      food.rotation.set(-0.95 + (1 - share) * 6, 0, 0.5 * Math.sin(id));
      food.scale.setScalar(1.35);
    }
  }
}
