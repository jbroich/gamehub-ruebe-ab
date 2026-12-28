import type { Collapse } from "../../../shared/minigames/crate-craze.ts";
import { type Seat } from "../../../shared/minigames/balance.ts";
import {
  crateSizes,
  type CrateKind,
} from "../../../shared/minigames/crate-tower.ts";

/** A bit slower than in reality, so that everybody can enjoy the view. */
const gravity = 17;
/** How long the upper part of a tower tips over before it comes apart. */
const topplingSeconds = 0.55;
/** The highest crates are the fastest, so they are gone first. */
const whipSeconds = 0.22;
/** A single crate just slips off. */
const slipSeconds = 0.16;
const fastestFlight = 5;

/** A crate that is on its way down. */
export interface FallingCrate {
  readonly kind: CrateKind;
  /** Where it is after so many seconds, relative to the foot of its tower. */
  readonly placeAt: (seconds: number) => Seat;
  /** How long it already flies on its own. Below 0, it still tips over. */
  readonly flightAt: (seconds: number) => number;
}

/**
 * How everything comes down that broke off a tower. At first it tips over as a
 * whole, around the edge where it broke. Then every crate flies on alone.
 */
export function topple({ pieces, side }: Collapse): FallingCrate[] {
  const [lowest] = pieces;
  if (!lowest) return [];
  const hinge = {
    x: lowest.seat.x + side * crateSizes[lowest.kind].halfWidth * 0.8,
    y: lowest.seat.y,
  };
  return pieces.map(({ kind, seat }, index) => {
    const share = pieces.length > 1 ? index / (pieces.length - 1) : 1;
    const [x, y] = [seat.x - hinge.x, seat.y - hinge.y];
    const tipOver = (seconds: number): Seat => {
      const turned = Math.max(0, 1.3 * seconds ** 2 + 3.4 * seconds ** 3);
      // The upper end lags behind, which makes it look heavy.
      const turn = side * turned * (1 - 0.12 * share * Math.min(1, turned * 3));
      const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
      return {
        x: hinge.x + x * cosine + y * sine,
        y: hinge.y - x * sine + y * cosine,
        angle: seat.angle + turn,
      };
    };
    const leavesAt =
      pieces.length > 1 ? topplingSeconds - whipSeconds * share : slipSeconds;
    const from = tipOver(leavesAt);
    const before = tipOver(leavesAt - 0.01);
    const speedX = Math.max(
      -fastestFlight,
      Math.min(fastestFlight, (from.x - before.x) / 0.01),
    );
    const speedY = (from.y - before.y) / 0.01;
    // Neighbors must not turn in step, or they would still look like a tower.
    const spin = side * (0.7 + ((index * 0.62) % 1) * 2.4);
    return {
      kind,
      flightAt: (seconds) => seconds - leavesAt,
      placeAt(seconds) {
        const flight = seconds - leavesAt;
        if (flight <= 0) return tipOver(seconds);
        return {
          x: from.x + speedX * flight,
          y: from.y + speedY * flight - (gravity / 2) * flight ** 2,
          angle: from.angle + spin * flight,
        };
      },
    };
  });
}
