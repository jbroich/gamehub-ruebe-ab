import type { Site, Yard } from "../../../shared/minigames/crate-craze.ts";
import { type Seat } from "../../../shared/minigames/balance.ts";
import {
  shapeOf,
  type TowerShape,
} from "../../../shared/minigames/crate-tower.ts";

/** A tower between two steps, because pictures come more often than steps. */
export interface SiteView {
  readonly site: Site;
  readonly shape: TowerShape;
  readonly hookY: number;
}

/** @param step With fractions, as in `Moment`. */
export function viewSite(yard: Yard, position: number, step: number): SiteView {
  const before = yard.siteAt(position, Math.floor(step));
  const shape = shapeOf(before.tower);
  const share = step - Math.floor(step);
  const view = { site: before, shape, hookY: before.hookY };
  if (share === 0) return view;
  const after = yard.siteAt(position, Math.ceil(step));
  const next = shapeOf(after.tower);
  const hookY = blend(before.hookY, after.hookY, share);
  // Whatever landed or fell in between did so at one moment.
  if (next.seats.length !== shape.seats.length) return { ...view, hookY };
  return {
    site: before,
    hookY,
    shape: {
      ...shape,
      seats: shape.seats.map((seat, index) =>
        blendSeats(seat, next.seats[index] ?? seat, share),
      ),
      top: blendSeats(shape.top, next.top, share),
    },
  };
}

function blendSeats(from: Seat, to: Seat, share: number): Seat {
  return {
    x: blend(from.x, to.x, share),
    y: blend(from.y, to.y, share),
    angle: blend(from.angle, to.angle, share),
  };
}

function blend(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}
