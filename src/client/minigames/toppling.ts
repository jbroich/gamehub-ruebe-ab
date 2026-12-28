import type { Seat } from "../../shared/minigames/balance.ts";

/** A bit slower than in reality, so that everybody can enjoy the view. */
const gravity = 17;
/** How long something tips over as a whole before it comes apart. */
const topplingSeconds = 0.55;
/** The upper end is the fastest, so it is gone first. */
const whipSeconds = 0.22;
/** A single thing just slips off. */
const slipSeconds = 0.16;
const fastestFlight = 5;

/** One thing on its way down. It never stops, however deep that is. */
export interface Fall {
  /** Where it is after so many seconds. */
  placeAt(seconds: number): Seat;
  /** How long it already flies on its own. Below 0, it still tips over. */
  flightAt(seconds: number): number;
}

/**
 * How everything comes down that tips over an edge. At first it turns around the
 * hinge as a whole. Then everything flies on alone.
 * @param seats Where everything was, from bottom to top.
 * @param side To the right if it is 1, to the left if it is -1.
 */
export function toppleOver(
  seats: readonly Seat[],
  hinge: { readonly x: number; readonly y: number },
  side: number,
): Fall[] {
  return seats.map((seat, index) => {
    const share = seats.length > 1 ? index / (seats.length - 1) : 1;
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
      seats.length > 1 ? topplingSeconds - whipSeconds * share : slipSeconds;
    const from = tipOver(leavesAt);
    const before = tipOver(leavesAt - 0.01);
    const speedX = Math.max(
      -fastestFlight,
      Math.min(fastestFlight, (from.x - before.x) / 0.01),
    );
    const speedY = (from.y - before.y) / 0.01;
    // Neighbors must not turn in step, or they would still look like one.
    const spin = side * (0.7 + ((index * 0.62) % 1) * 2.4);
    return {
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

/**
 * How everything comes down once the ground below it breaks. What is right above
 * the gap goes first, and everything turns towards it.
 */
export function plungeInto(seats: readonly Seat[], gapX: number): Fall[] {
  return seats.map((seat, index) => {
    const distance = gapX - seat.x;
    const leavesAt = 0.05 + 0.13 * Math.abs(distance);
    const spin = Math.sign(distance) * (0.8 + ((index * 0.62) % 1) * 1.6);
    return {
      flightAt: (seconds) => seconds - leavesAt,
      placeAt(seconds) {
        const flight = Math.max(0, seconds - leavesAt);
        return {
          x: seat.x + distance * Math.min(0.8, 1.3 * flight),
          y: seat.y - (gravity / 2) * flight ** 2,
          angle: seat.angle + spin * flight,
        };
      },
    };
  });
}
