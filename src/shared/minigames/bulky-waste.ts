// Sperrmüll: the evening before the bulky waste is collected, everything flies
// out of the windows of a backyard. The shadow says where it lands. Good things
// belong to whoever stands there first, and everybody else should not be there
// when a piano comes. Whoever is hit lies flat for a moment and loses some of the
// loot, which is there for anybody then. In the end, a whole wardrobe comes down,
// and whatever was in it lies all over the yard.

import {
  type Arena,
  createPawn,
  idle,
  type MovePawns,
  movePawns,
  type Obstacle,
  type Pawn,
  round,
  stepsPerSecond,
} from "../movement.ts";
import { drawFrom, type Random } from "../random.ts";
import { findDistance, type Place } from "./circle.ts";
import { findGrowth, growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { ShoveWatch } from "./shove-watch.ts";

export type LootKind = "RADIO" | "GNOME" | "LAMP" | "TOOTH";
export type JunkKind = "FRIDGE" | "PIANO" | "TUB" | "DIAPERS" | "WARDROBE";
export type DropKind = LootKind | JunkKind;

/** Every number of the rules. Lengths are in meters. */
export const bulkyWaste = {
  /** Until then, everybody may look around. */
  firstThrow: 0.7 * stepsPerSecond,
  /** How long something falls, at the beginning and right before the finale. */
  firstFall: 2 * stepsPerSecond,
  lastFall: 1.35 * stepsPerSecond,
  /** With four figures, so much time is between two throws. */
  firstPause: 1.05 * stepsPerSecond,
  lastPause: 0.55 * stepsPerSecond,
  /** The rest is loot. */
  junkShare: 0.42,
  /** So often, junk follows something good, or comes down where somebody is. */
  spiteShare: 0.75,
  /** So long, loot lies on the ground in one piece before it falls apart. */
  graceSteps: 12,
  /** Whoever is so close to it gets it. */
  grabDistance: 1,
  /** So far beyond its own size, junk still hits whoever stands there. */
  touch: 0.2,
  /** So long, junk is in everybody's way before it breaks into pieces. */
  restSteps: 22,
  /** For so long, somebody lies flat below it. */
  flatSteps: 1.5 * stepsPerSecond,
  /** How much of the loot flies away, at least one and at most so many. */
  lostShare: 0.4,
  mostLost: 4,
  /** How far it flies, and how long that takes. */
  scatter: { least: 1.5, most: 2.7, steps: 16 },
  /** So long after a shove, a hit is the fault of whoever shoved. */
  creditSeconds: 1.4,
  /** The last throw before the wardrobe. */
  lastThrow: 26.5 * stepsPerSecond,
  /** Everybody has seen the edge of its shadow long before it lands. */
  wardrobeAt: 828,
  wardrobeFall: 84,
  /** What was in it, for every figure. */
  wardrobeLoot: 2,
  /** After that, whatever nobody has picked up belongs to the garbage men. */
  lastStep: 36 * stepsPerSecond,
} as const;

/** What it is worth. It takes a sharp eye to see a tooth in its glass. */
export const worth: Readonly<Record<LootKind, number>> = {
  RADIO: 1,
  GNOME: 1,
  LAMP: 1,
  TOOTH: 3,
};

/** How large the shadow of junk is, from its middle. */
export const junkRadius: Readonly<Record<JunkKind, number>> = {
  FRIDGE: 0.95,
  PIANO: 1.45,
  TUB: 1.25,
  DIAPERS: 0.8,
  WARDROBE: 2.7,
};

/** How wide and deep it is once it stands there, from its middle. */
const junkSize: Readonly<Record<JunkKind, readonly [number, number]>> = {
  FRIDGE: [0.58, 0.5],
  PIANO: [1.14, 0.9],
  TUB: [1.12, 0.6],
  DIAPERS: [0.46, 0.46],
  WARDROBE: [1.85, 0.72],
};

/** Something on its way from a window to the ground. */
export interface Drop {
  readonly id: number;
  readonly kind: DropKind;
  /** Where it lands. */
  readonly x: number;
  readonly z: number;
  /** Which of the windows it comes from. */
  readonly window: number;
  readonly thrownAt: number;
  readonly landsAt: number;
  readonly taken?: { readonly by: number; readonly step: number };
}

/** Loot that somebody has lost, or that was in the wardrobe. */
export interface Loose {
  readonly id: number;
  readonly kind: LootKind;
  readonly from: Place;
  readonly x: number;
  readonly z: number;
  /** In this step, it began to fly. */
  readonly step: number;
}

/** Somebody who was hit. */
export interface Hit {
  readonly step: number;
  readonly position: number;
  readonly kind: JunkKind;
  /** Who shoved them there, if anybody did. */
  readonly by?: number;
}

/** What pages have to know. */
export interface BulkyWasteDetails {
  readonly figureCount: number;
  readonly drops: readonly Drop[];
  readonly loose: readonly Loose[];
  /** What everybody has in the basket is worth, by the position of the pawns. */
  readonly points: readonly number[];
  readonly lastHits: readonly Hit[];
  readonly isOver?: true;
}

type HitPawn = Pawn & { readonly flatSteps?: number };

/** For how many more steps somebody lies flat below whatever has hit them. */
export function findFlatSteps(pawn: Pawn | undefined): number {
  return (pawn as HitPawn | undefined)?.flatSteps ?? 0;
}

export function isJunk(kind: DropKind): kind is JunkKind {
  return kind in junkRadius;
}

/** The wardrobe grows with the yard, or six could simply walk around it. */
export function findRadius(kind: JunkKind, figureCount: number): number {
  const { radius } = findGrowth(figureCount);
  return kind === "WARDROBE" ? junkRadius[kind] * radius : junkRadius[kind];
}

/** Whether loot has not fallen apart yet. */
export function isInOnePiece(
  { landsAt }: Pick<Drop, "landsAt">,
  step: number,
): boolean {
  return step <= landsAt + bulkyWaste.graceSteps;
}

export function findYard(figureCount: number) {
  return growField({ halfWidth: 5.7, halfDepth: 3.7 }, figureCount);
}

/** Next to each other in the house at the back, all of them open. */
export function findWindows(figureCount: number): number[] {
  const { halfWidth } = findYard(figureCount);
  const count = figureCount > 4 ? 6 : 5;
  return Array.from({ length: count }, (_, index) =>
    round(((index + 0.5) / count - 0.5) * 2 * (halfWidth + 0.4)),
  );
}

/** Whether something lands on somebody in this very step. */
export function findJunkAbove(
  { drops, figureCount }: Pick<BulkyWasteDetails, "drops" | "figureCount">,
  pawn: Place,
  step: number,
): Drop | undefined {
  return drops.find(
    (drop) =>
      drop.landsAt === step &&
      isJunk(drop.kind) &&
      findDistance(drop, pawn) <
        findRadius(drop.kind, figureCount) + bulkyWaste.touch,
  );
}

/** Whatever has landed and still stands there. Nobody jumps over a piano. */
export function listObstacles(
  { drops }: Pick<BulkyWasteDetails, "drops">,
  step: number,
): Obstacle[] {
  return drops.flatMap(({ kind, x, z, landsAt }) => {
    const isThere = step > landsAt && step < landsAt + bulkyWaste.restSteps;
    if (!isJunk(kind) || !isThere) return [];
    const [halfWidth, halfDepth] = junkSize[kind];
    return [{ x, z, halfWidth, halfDepth, height: 3 }];
  });
}

/** Runs on both sides, because everybody knows early enough what is coming. */
export function createYardMove(
  readDetails: () => BulkyWasteDetails,
  figureCount: number,
): MovePawns {
  const yard: Arena = { ...findYard(figureCount), edge: "WALL" };
  return (pawns, inputs, step) => {
    const isFlat = (position: number) => findFlatSteps(pawns[position]) > 0;
    const wishes = inputs.map((input, position) =>
      isFlat(position) ? idle : { ...input, jump: false },
    );
    const details = readDetails();
    const arena = { ...yard, obstacles: listObstacles(details, step) };
    return movePawns(pawns, wishes, arena).map((moved, position) => {
      const before = pawns[position] as Pawn;
      // Whoever has a piano on top of them goes nowhere.
      const pawn = isFlat(position) ? lieStill(before) : moved;
      const flatSteps = findFlatSteps(before) - 1;
      if (flatSteps > 0) return { ...pawn, flatSteps };
      const isHit =
        flatSteps < 0 &&
        !details.isOver &&
        findJunkAbove(details, pawn, step) !== undefined;
      return isHit
        ? { ...lieStill(pawn), flatSteps: bulkyWaste.flatSteps }
        : pawn;
    });
  };
}

function lieStill({ x, z, facingX, facingZ }: Pawn): Pawn {
  return { ...createPawn(x, z), facingX, facingZ };
}

/** All around the middle, with about the same way to everywhere. */
export function createBulkyWastePawns(figureCount: number): Pawn[] {
  const { halfWidth, halfDepth } = findYard(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    const angle = (2 * Math.PI * (position + 0.5)) / figureCount;
    return createPawn(
      Math.sin(angle) * halfWidth * 0.5,
      -Math.cos(angle) * halfDepth * 0.5,
    );
  });
}

export function createBulkyWasteRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: BulkyWasteDetails } {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const yard = findYard(figureCount);
  const windows = findWindows(figureCount);
  const shoves = new ShoveWatch(bulkyWaste.creditSeconds);
  /** What everybody has, the latest thing comes last. */
  const baskets: LootKind[][] = everybody.map(() => []);
  let details: BulkyWasteDetails = {
    figureCount,
    drops: [],
    loose: [],
    points: everybody.map(() => 0),
    lastHits: [],
  };
  let nextThrow: number = bulkyWaste.firstThrow;
  let nextId = 0;
  let decidedAt = Infinity;
  const move = createYardMove(() => details, figureCount);

  const draw = (from: number, to: number) => from + (to - from) * random();

  /** From 0 at the beginning to 1 right before the wardrobe. */
  const progressAt = (step: number) => Math.min(1, step / bulkyWaste.lastThrow);

  function addDrop(drop: Omit<Drop, "id">): void {
    // Whatever is long over is not worth another message.
    const recent = details.drops.filter(
      ({ landsAt }) => landsAt + stepsPerSecond > drop.thrownAt,
    );
    details = { ...details, drops: [...recent, { ...drop, id: nextId++ }] };
  }

  function throwSomething(pawns: readonly Pawn[], step: number): void {
    const share = progressAt(step);
    const { firstFall, lastFall, junkShare, spiteShare } = bulkyWaste;
    const fall = Math.round(firstFall + (lastFall - firstFall) * share);
    const window = Math.floor(random() * windows.length);
    const isBad = random() < junkShare;
    const target = details.drops.findLast(
      ({ kind, landsAt }) => !isJunk(kind) && landsAt > step + 18,
    );
    const kind = isBad ? drawJunk(random, share) : drawLoot(random);
    let landsAt = step + fall;
    let place = drawPlace();
    if (isBad && random() < spiteShare) {
      // Right behind something good, so that nobody gets it for free. And whoever
      // only stands around does not stay there for long, either.
      const goal: Place = target ?? drawFrom(random, pawns);
      const angle = random() * 2 * Math.PI;
      const distance = draw(0.3, 1.2);
      place = keepInYard({
        x: goal.x + Math.sin(angle) * distance,
        z: goal.z + Math.cos(angle) * distance,
      });
      const delay = Math.round(draw(8, 16));
      landsAt = Math.max(landsAt, (target?.landsAt ?? 0) + delay);
    }
    addDrop({ kind, ...place, window, thrownAt: step, landsAt });
  }

  function keepInYard({ x, z }: Place): Place {
    const [mostX, mostZ] = [yard.halfWidth - 0.7, yard.halfDepth - 0.7];
    return {
      x: round(Math.min(mostX, Math.max(-mostX, x))),
      z: round(Math.min(mostZ, Math.max(-mostZ, z))),
    };
  }

  /** Somewhere with as much room around it as possible. */
  function drawPlace(): Place {
    const underway = details.drops.filter(({ taken }) => !taken).slice(-5);
    const candidates = Array.from({ length: 6 }, () =>
      keepInYard({
        x: draw(-yard.halfWidth, yard.halfWidth),
        z: draw(-yard.halfDepth, yard.halfDepth),
      }),
    );
    const roomAround = (place: Place) =>
      Math.min(3, ...underway.map((drop) => findDistance(drop, place)));
    return candidates.reduce((best, next) =>
      roomAround(next) > roomAround(best) ? next : best,
    );
  }

  /** @param reach Compared to how far loot flies out of a basket. */
  function scatter(
    kinds: readonly LootKind[],
    from: Place,
    step: number,
    reach = 1,
  ): void {
    const { least, most } = bulkyWaste.scatter;
    const first = random();
    const start = { x: round(from.x), z: round(from.z) };
    const fresh = kinds.map((kind, index): Loose => {
      const angle = 2 * Math.PI * (first + index / kinds.length);
      const distance = draw(least, most) * reach;
      const place = keepInYard({
        x: from.x + Math.sin(angle) * distance,
        z: from.z + Math.cos(angle) * distance,
      });
      return { id: nextId++, kind, from: start, ...place, step };
    });
    details = { ...details, loose: [...details.loose, ...fresh] };
  }

  function updatePoints(): void {
    const points = baskets.map((basket) =>
      basket.reduce((sum, kind) => sum + worth[kind], 0),
    );
    details = { ...details, points };
  }

  function hit(pawn: Pawn, position: number, kind: JunkKind, step: number) {
    const by = shoves.takeCulprit(position, step);
    const news = { step, position, kind, ...(by !== undefined && { by }) };
    const lastHits = details.lastHits.filter(
      (last) => step - last.step < 2 * stepsPerSecond,
    );
    details = { ...details, lastHits: [...lastHits, news] };
    const basket = baskets[position] ?? [];
    const { lostShare, mostLost } = bulkyWaste;
    const count = Math.min(mostLost, Math.ceil(basket.length * lostShare));
    if (count === 0) return;
    scatter(basket.splice(basket.length - count), pawn, step);
    updatePoints();
  }

  /** The closest one who stands on their own feet, if anybody is close enough. */
  function findTaker(pawns: readonly Pawn[], place: Place): number | undefined {
    const [closest] = everybody
      .map((position) => {
        const pawn = pawns[position] as Pawn;
        const isAble = pawn.staggerSteps === 0 && findFlatSteps(pawn) === 0;
        const distance = isAble ? findDistance(pawn, place) : Infinity;
        return { position, distance };
      })
      .filter(({ distance }) => distance < bulkyWaste.grabDistance)
      .toSorted((one, other) => one.distance - other.distance);
    return closest?.position;
  }

  function give(position: number, kind: LootKind): void {
    baskets[position]?.push(kind);
    updatePoints();
  }

  function catchLoot(pawns: readonly Pawn[], step: number): void {
    for (const drop of details.drops) {
      const { kind, landsAt, taken } = drop;
      if (isJunk(kind) || taken || step < landsAt) continue;
      if (!isInOnePiece(drop, step)) continue;
      const by = findTaker(pawns, drop);
      if (by === undefined) continue;
      const drops = details.drops.map((other) =>
        other === drop ? { ...drop, taken: { by, step } } : other,
      );
      details = { ...details, drops };
      give(by, kind);
    }
    for (const thing of details.loose) {
      if (step < thing.step + bulkyWaste.scatter.steps) continue;
      const by = findTaker(pawns, thing);
      if (by === undefined) continue;
      const loose = details.loose.filter((other) => other !== thing);
      details = { ...details, loose };
      give(by, thing.kind);
    }
  }

  /** Once it is on the ground, everything that was in the wardrobe flies out. */
  function openWardrobe(step: number): void {
    const wardrobe = details.drops.find(({ kind }) => kind === "WARDROBE");
    if (wardrobe?.landsAt !== step) return;
    const count = bulkyWaste.wardrobeLoot * figureCount;
    const kinds = Array.from({ length: count }, (_, index) =>
      index === 0 ? "TOOTH" : drawFrom(random, plainLoot),
    );
    const half = Math.ceil(count / 2);
    scatter(kinds.slice(0, half), wardrobe, step, 0.9);
    scatter(kinds.slice(half), wardrobe, step, 1.6);
  }

  function throwOn(pawns: readonly Pawn[], step: number): void {
    const { wardrobeAt, wardrobeFall, lastThrow } = bulkyWaste;
    if (step === wardrobeAt) {
      const place = keepInYard({
        x: draw(-0.3, 0.3) * yard.halfWidth,
        z: draw(-0.2, 0.2) * yard.halfDepth,
      });
      const window = Math.floor(windows.length / 2);
      const landsAt = step + wardrobeFall;
      addDrop({ kind: "WARDROBE", ...place, window, thrownAt: step, landsAt });
    }
    if (step < nextThrow || step > lastThrow) return;
    throwSomething(pawns, step);
    const { firstPause, lastPause } = bulkyWaste;
    const pause = firstPause + (lastPause - firstPause) * progressAt(step);
    nextThrow += ((pause * 4) / Math.max(3, figureCount)) * draw(0.75, 1.25);
  }

  return {
    pawns: createBulkyWastePawns(figureCount),
    get details() {
      return details;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (details.isOver) return moved;
      shoves.watch(pawns, moved, step);
      for (const position of everybody) {
        const pawn = moved[position] as Pawn;
        if (findFlatSteps(pawn) !== bulkyWaste.flatSteps) continue;
        const junk = findJunkAbove(details, pawn, step);
        if (junk) hit(pawn, position, junk.kind as JunkKind, step);
      }
      openWardrobe(step);
      catchLoot(moved, step);
      throwOn(moved, step);
      // With nothing left to fight for, nobody has to wait.
      const { wardrobeAt, wardrobeFall, lastStep } = bulkyWaste;
      const isCleared =
        step > wardrobeAt + wardrobeFall && details.loose.length === 0;
      if (isCleared) decidedAt = Math.min(decidedAt, step + stepsPerSecond);
      if (step >= Math.min(decidedAt, lastStep)) {
        details = { ...details, isOver: true };
      }
      return moved;
    },
    get isOver() {
      return details.isOver === true;
    },
    rank() {
      const { points } = details;
      return [...new Set(points)]
        .toSorted((one, other) => other - one)
        .map((count) => everybody.filter((at) => points[at] === count));
    },
  };
}

const plainLoot = ["RADIO", "GNOME", "LAMP"] as const;

function drawLoot(random: Random): LootKind {
  return random() < 0.12 ? "TOOTH" : drawFrom(random, plainLoot);
}

/** At first the small things, and the heaviest ones only later. */
function drawJunk(random: Random, progress: number): JunkKind {
  const luck = random() + 0.5 * progress;
  if (luck < 0.34) return "DIAPERS";
  if (luck < 0.68) return "FRIDGE";
  return luck < 1 ? "TUB" : "PIANO";
}
