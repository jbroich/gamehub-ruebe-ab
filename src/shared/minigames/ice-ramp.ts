// The long ramp of the cold store: how it winds, how it falls, and everything
// that hangs, lies and stands in the way. All of it follows from the seed and
// from the number of the step, so every page knows it.

import { round, stepsPerSecond } from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import { findGrowth } from "./field-size.ts";
import { sineOfTurns } from "./trigonometry.ts";

/** Everything about the ramp in meters. The way down is counted from the start. */
export const iceRamp = {
  /** From the start to the line at the bottom. */
  length: 246,
  /** From the line to the boxes. */
  runOut: 9,
  /** For four, from the middle to the snow at both sides. */
  halfWidth: 4.4,
  /** In meters per second. The further down, the faster it goes. */
  pace: { top: 7.6, bottom: 11.4 },
  /** How far it goes down with every meter. */
  slope: 0.2,
  /** How far the bends swing to both sides, and how long they are. */
  bends: { reach: 4.2, length: 74 },
  /** Without a hole in the ground there is no need to jump. */
  gap: { length: 2.6 },
  /** Planks that throw a tray into the air, with or without a hole behind them. */
  kicker: { length: 2.4, height: 0.75, halfWidth: 1.2 },
  ham: { radius: 0.52, reach: 1.15, period: 3.8 * stepsPerSecond },
  block: 0.62,
  forklift: { halfDepth: 0.62, period: 6.8 * stepsPerSecond },
  gloss: { halfWidth: 0.75, length: 6 },
} as const;

/** Seconds from one thing to the next one, so that everybody has seen it in time. */
const [closest, furthest] = [1.85, 2.15];
/** Seconds from one thing to the planks or the bare ice behind it. */
const treatAfter = 0.6;
const firstPlace = 23;
/** Nobody wants to be stopped right in front of the line. */
const lastPlace = iceRamp.length - 13;

interface Obstruction {
  /** Whatever has the same one is next to each other, and one thing to pass. */
  readonly row: number;
  readonly way: number;
}

/** A block of ice. Whoever hits it with the front flies off. */
export interface IceBlock extends Obstruction {
  readonly kind: "BLOCK";
  readonly x: number;
}
/** A ham on a chain. It swings from side to side. */
export interface Ham extends Obstruction {
  readonly kind: "HAM";
  /** Right below the hook. */
  readonly x: number;
  /** Where in its swing it begins, in full turns. */
  readonly beat: number;
}
/** It drives to and fro across the way, from one side to the other one. */
export interface Forklift extends Obstruction {
  readonly kind: "FORKLIFT";
  /** The middle of its way. */
  readonly x: number;
  readonly halfWidth: number;
  /** How far it gets from there. */
  readonly reach: number;
  /** Where on its way it begins, in full turns. */
  readonly beat: number;
  /** To which side its back looks. */
  readonly side: -1 | 1;
}
/** A hole that begins there, across the whole ramp, and planks that lead over a part of it. */
export interface Gap extends Obstruction {
  readonly kind: "GAP";
  /** The middle of the planks. */
  readonly x: number;
  readonly halfWidth: number;
}
export type Hazard = IceBlock | Ham | Forklift | Gap;
export type HazardKind = Hazard["kind"];

/** Planks that end there. */
export interface Kicker {
  readonly way: number;
  readonly x: number;
  readonly halfWidth: number;
}

/** Bare ice that shines. Whoever slides over it gets faster. */
export interface Gloss {
  readonly way: number;
  readonly x: number;
}

export const hazardKinds = ["BLOCK", "HAM", "FORKLIFT", "GAP"] as const;

export class IceRamp {
  readonly halfWidth: number;
  /** From the top to the bottom. */
  readonly hazards: readonly Hazard[];
  readonly glosses: readonly Gloss[];
  /** Whoever takes them flies, and nobody has to. */
  readonly kickers: readonly Kicker[];
  readonly #turn: 1 | -1;
  readonly #beat: number;

  constructor(seed: number, figureCount: number) {
    const random = createRandom(seed);
    this.halfWidth = round(iceRamp.halfWidth * findGrowth(figureCount).width);
    this.#turn = random() < 0.5 ? 1 : -1;
    this.#beat = random() * 0.25;
    const stops = drawStops(random);
    this.hazards = drawKinds(random, stops.length).flatMap((kind, row) =>
      this.#build({ kind, row, way: stops[row] ?? 0 }, random),
    );
    // After everything in the way comes something that makes it worth it.
    const treats = stops
      .slice(0, -1)
      .map((stop) => this.#drawTreat(stop, random));
    this.glosses = treats.filter((_, index) => index % 2 === 1);
    this.kickers = treats
      .filter((_, index) => index % 2 === 0)
      .map((treat) => ({ ...treat, halfWidth: iceRamp.kicker.halfWidth }));
  }

  /** Where the middle of the ramp is. */
  centerAt(way: number): number {
    const { reach, length } = iceRamp.bends;
    // Straight at the top and at the bottom.
    const share = Math.min(
      1,
      Math.max(0, way - 6) / 34,
      Math.max(0, iceRamp.length + 4 - way) / 34,
    );
    const calm = share * share * (3 - 2 * share);
    const turns = way / length + this.#beat;
    const swing = sineOfTurns(turns) + 0.35 * sineOfTurns(1.9 * turns);
    return this.#turn * reach * calm * swing;
  }

  /** By how much the middle moves to the side with every meter. */
  leanAt(way: number): number {
    return (this.centerAt(way + 0.5) - this.centerAt(way - 0.5)) / 1;
  }

  /** How high the ice lies, without any planks. The hall below is flat. */
  floorAt(way: number): number {
    return Math.max(0, iceRamp.length + 3 - way) * iceRamp.slope;
  }

  /** How much higher the planks are at a place. */
  plankAt(way: number, x: number): number {
    for (const hazard of this.hazards) {
      if (hazard.kind !== "GAP") continue;
      const height = findPlank(hazard, way, x);
      if (height > 0) return height;
    }
    for (const kicker of this.kickers) {
      const height = findPlank(kicker, way, x);
      if (height > 0) return height;
    }
    return 0;
  }

  isGloss(way: number, x: number): boolean {
    const { halfWidth, length } = iceRamp.gloss;
    return this.glosses.some(
      (gloss) =>
        Math.abs(way - gloss.way) < length / 2 &&
        // It follows the bends, like everything on the ground.
        Math.abs(x - gloss.x - this.centerAt(way) + this.centerAt(gloss.way)) <
          halfWidth + 0.2,
    );
  }

  #build(
    { kind, row, way }: Obstruction & { readonly kind: HazardKind },
    random: Random,
  ): Hazard[] {
    const middle = this.centerAt(way);
    const { halfWidth } = this;
    switch (kind) {
      case "BLOCK": {
        // As many places as fit side by side, and most of them stay free.
        const count = Math.floor((2 * halfWidth) / 2.05);
        let free = Array.from({ length: count }, (_, place) => place);
        while (free.length > 2) {
          const place = drawFrom(random, free);
          free = free.filter((other) => other !== place);
        }
        return free.map((place, index) => {
          const at = way + (index % 2 === 0 ? -0.9 : 0.9);
          const aside = ((place + 0.5) / count) * 2 - 1;
          const x = this.centerAt(at) + aside * halfWidth;
          return { kind, row, way: at, x: round(x) };
        });
      }
      case "HAM": {
        const count = halfWidth > 5 ? 3 : 2;
        const beat = random();
        return Array.from({ length: count }, (_, place) => ({
          kind,
          row,
          way,
          x: round(middle + (((place + 0.5) / count) * 2 - 1) * halfWidth),
          // One after the other, so that there is always a way through.
          beat: beat + place * 0.5,
        }));
      }
      case "FORKLIFT": {
        const side = random() < 0.5 ? 1 : -1;
        const half = round(halfWidth * 0.44);
        const reach = round(halfWidth - half);
        const [x, beat] = [round(middle), random()];
        return [{ kind, row, way, x, halfWidth: half, reach, beat, side }];
      }
      case "GAP": {
        const half = round(halfWidth * 0.6);
        const side = drawInteger(random, -1, 1);
        const x = round(middle + side * (halfWidth - half));
        return [{ kind, row, way, x, halfWidth: half }];
      }
    }
  }

  #drawTreat(stop: number, random: Random): Gloss {
    const way = round(stop + treatAfter * paceAt(stop));
    const reach = this.halfWidth - 1.6;
    const aside = (random() * 2 - 1) * reach;
    return { way, x: round(this.centerAt(way) + aside) };
  }
}

/** How fast a tray slides there if nothing happens to it. */
export function paceAt(way: number): number {
  const { top, bottom } = iceRamp.pace;
  const share = Math.min(1, Math.max(0, way / (iceRamp.length - 30)));
  return top + (bottom - top) * share;
}

/** Where the middle of something is in a step. Hams swing and forklifts drive. */
export function placeOf(hazard: Hazard, step: number): number {
  const { kind, x } = hazard;
  if (kind === "HAM") {
    const { reach, period } = iceRamp.ham;
    return x + reach * sineOfTurns(step / period + hazard.beat);
  }
  if (kind === "FORKLIFT") {
    const turns = step / iceRamp.forklift.period + hazard.beat;
    return x + hazard.reach * sineOfTurns(turns);
  }
  return x;
}

function findPlank(kicker: Kicker, way: number, x: number): number {
  const { length, height } = iceRamp.kicker;
  const deep = way - (kicker.way - length);
  if (deep < 0 || way > kicker.way) return 0;
  if (Math.abs(x - kicker.x) > kicker.halfWidth) return 0;
  return (deep / length) * height;
}

function drawStops(random: Random): number[] {
  const stops: number[] = [];
  for (let way = firstPlace; way < lastPlace;) {
    stops.push(way);
    const seconds = closest + random() * (furthest - closest);
    way = round(way + seconds * paceAt(way));
  }
  return stops;
}

/** Every kind comes back, but never twice in a row. */
function drawKinds(random: Random, count: number): HazardKind[] {
  // The first one is the easiest, because everybody is still close together.
  const kinds: HazardKind[] = ["BLOCK"];
  let bag: HazardKind[] = [];
  while (kinds.length < count) {
    if (bag.length === 0) bag = [...hazardKinds];
    const possible = bag.filter((kind) => kind !== kinds.at(-1));
    const kind = drawFrom(random, possible.length > 0 ? possible : hazardKinds);
    bag = bag.filter((other) => other !== kind);
    kinds.push(kind);
  }
  return kinds;
}
