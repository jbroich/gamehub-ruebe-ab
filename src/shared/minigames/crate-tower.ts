// How a tower of crates stands, leans, sways and breaks. No physics engine, but
// an honest one: a tower only breaks once the weight above a joint is visibly
// beyond the edge it rests on, and until then it leans to that side more and more.

import {
  moveFrom,
  roundFinely,
  swing,
  type Seat,
  type Sway,
} from "./balance.ts";

export type CrateKind = "FLAT" | "USUAL" | "TALL";

/** In meters. The larger a crate, the heavier. */
export const crateSizes: Readonly<
  Record<CrateKind, { readonly halfWidth: number; readonly height: number }>
> = {
  FLAT: { halfWidth: 0.72, height: 0.34 },
  USUAL: { halfWidth: 0.57, height: 0.5 },
  TALL: { halfWidth: 0.42, height: 0.8 },
};

/** What every tower stands on. */
export const palletHalfWidth = 0.8;

const balance = {
  /**
   * How far a joint gives way whose weight is right above its edge, in radians.
   * It grows with the square, so whoever stacks well gets a straight tower.
   */
  lean: 0.065,
  /** Which share of that happens in every step. */
  creep: 0.045,
  /** Swings per second of a tower without any height, and how height slows it. */
  frequency: 1.5,
  slowness: 0.34,
  /** Which share of its speed the sway loses per second. */
  damping: 0.95,
  /**
   * By how much the wind bends the top of the highest tower one can think of, in
   * radians, and at which height it is half of that.
   */
  windage: 0.12,
  windageHeight: 3,
  /** How much a crate that lands beside the middle pushes the tower. */
  kick: 1.4,
} as const;

/** A crate that belongs to a tower. */
export interface StandingCrate {
  readonly kind: CrateKind;
  /** How far its middle is from the middle of the crate below it. */
  readonly offset: number;
  /** How far the joint below it gave way, positive to the right. */
  readonly lean: number;
}

/** Its sway comes on top of how it leans. */
export interface Tower extends Sway {
  /** From bottom to top. */
  readonly crates: readonly StandingCrate[];
}

export const emptyTower: Tower = { crates: [], sway: 0, swaySpeed: 0 };

export interface TowerShape {
  /** The bottoms of the crates, from bottom to top. */
  readonly seats: readonly Seat[];
  /** The middle of the highest surface. */
  readonly top: Seat;
  readonly topHalfWidth: number;
  /**
   * For every joint, where the weight above it is: 0 in the middle of what it
   * rests on, and 1 or -1 right above the edge.
   */
  readonly strains: readonly number[];
}

const ground: Seat = { x: 0, y: 0, angle: 0 };

/** Rules, bots and pictures ask for the same shapes again and again. */
const knownShapes = new WeakMap<Tower, TowerShape>();

/** Everything that follows from how crooked a tower is at this moment. */
export function shapeOf(tower: Tower): TowerShape {
  const known = knownShapes.get(tower);
  if (known) return known;
  const shape = findShape(tower);
  knownShapes.set(tower, shape);
  return shape;
}

function findShape({ crates, sway }: Tower): TowerShape {
  const seats: Seat[] = [];
  const supports: { left: number; right: number }[] = [];
  let top = ground;
  let topHalfWidth = palletHalfWidth;
  for (const { kind, offset, lean } of crates) {
    const { halfWidth, height } = crateSizes[kind];
    const left = Math.max(-topHalfWidth, offset - halfWidth);
    const right = Math.min(topHalfWidth, offset + halfWidth);
    supports.push({
      left: moveFrom(top, left, 0).x,
      right: moveFrom(top, right, 0).x,
    });
    const give = lean + sway / crates.length;
    // It tips over the edge on that side, so a gap opens on the other one.
    const edge = give > 0 ? right : left;
    const hinge = moveFrom(top, edge, 0);
    const turned = { ...hinge, angle: top.angle + give };
    const seat = moveFrom(turned, offset - edge, 0);
    seats.push(seat);
    top = moveFrom(seat, 0, height);
    topHalfWidth = halfWidth;
  }

  const strains = crates.map(() => 0);
  let weight = 0;
  let moment = 0;
  for (let joint = crates.length - 1; joint >= 0; joint--) {
    const crate = crates[joint] as StandingCrate;
    const { left, right } = supports[joint] as (typeof supports)[number];
    const { halfWidth, height } = crateSizes[crate.kind];
    const middle = moveFrom(seats[joint] as Seat, 0, height / 2);
    weight += halfWidth * height;
    moment += halfWidth * height * middle.x;
    strains[joint] = (2 * (moment / weight) - left - right) / (right - left);
  }
  return { seats, top, topHalfWidth, strains };
}

/** The joint that gives in, and to which side, or nothing if all of them hold. */
export function findBreak(
  tower: Tower,
): { joint: number; side: number } | undefined {
  const { strains } = shapeOf(tower);
  let worst: { joint: number; side: number } | undefined;
  let most = 1;
  strains.forEach((strain, joint) => {
    if (Math.abs(strain) < most) return;
    most = Math.abs(strain);
    worst = { joint, side: strain > 0 ? 1 : -1 };
  });
  return worst;
}

/** How high it would be if it stood straight. */
export function sumHeights(crates: readonly StandingCrate[]): number {
  return crates.reduce((sum, { kind }) => sum + crateSizes[kind].height, 0);
}

/** Where the sway comes to rest if the wind goes on like this. */
function findBend(height: number, wind: number): number {
  const { windage, windageHeight } = balance;
  return (wind * windage * height) / (height + windageHeight);
}

/** Lets one step pass. The wind blows to the right if it is positive. */
export function settle(tower: Tower, wind: number): Tower {
  const { crates } = tower;
  if (crates.length === 0) return emptyTower;
  const { strains } = shapeOf(tower);
  const height = sumHeights(crates);
  const { lean, creep, frequency, slowness, damping } = balance;
  return {
    ...swing(tower, {
      goal: findBend(height, wind),
      frequency: frequency / (1 + slowness * height),
      damping,
    }),
    crates: crates.map((crate, joint) => {
      const strain = strains[joint] ?? 0;
      const goal = lean * strain * Math.abs(strain);
      const next = crate.lean + (goal - crate.lean) * creep;
      return { ...crate, lean: roundFinely(next) };
    }),
  };
}

/** Puts one more crate on top, `offset` beside the middle of the surface. */
export function addCrate(tower: Tower, kind: CrateKind, offset: number): Tower {
  const { halfWidth, height } = crateSizes[kind];
  const weight = (halfWidth * height) / 0.285;
  const kick =
    (balance.kick * offset * weight) / (1 + sumHeights(tower.crates));
  return {
    crates: [...tower.crates, { kind, offset: roundFinely(offset), lean: 0 }],
    sway: tower.sway,
    swaySpeed: roundFinely(tower.swaySpeed + kick),
  };
}

/** What is left below a joint that broke. It gets a push to the other side. */
export function breakOff(tower: Tower, joint: number, side: number): Tower {
  return {
    crates: tower.crates.slice(0, joint),
    sway: roundFinely(tower.sway / 2),
    swaySpeed: roundFinely(-0.25 * side),
  };
}
