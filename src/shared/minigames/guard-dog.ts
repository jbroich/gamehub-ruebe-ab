// Kettenhund: one or two dogs on chains guard the sausages, everybody else
// steals them. A chain is as long as it is, bends around everything that stands
// in the yard, and trips whoever does not jump over it.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import type { Random } from "../random.ts";
import {
  hasCrossed,
  listCorners,
  measureFixedPart,
  moveLeash,
  tangle,
  type Spot,
} from "./leash.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";

/** Every number of the rules. Lengths are in meters, speeds in meters per second. */
export const guardDog = {
  seconds: 28,
  /** Nobody gets through the trunk of a tree. */
  trunkHalfWidth: 0.28,
  /** Whoever is this close to the middle of a tree reaches its sausages. */
  treeReach: 1.8,
  /** So long, every sausage holds on. */
  pullSteps: 24,
  /** After so many steps, the butcher has hung up another one. */
  restockSteps: 22,
  mostLoot: 4,
  /** Compared to a dog. Whoever stays in its range gets caught. */
  thiefSpeed: 0.9,
  /** Every sausage takes this share of the speed. */
  burden: 0.07,
  /** This close to a barrow, everything is safe. */
  barrowReach: 1.25,
  /** Closer than this, somebody picks up what lies around, */
  pickUpReach: 0.8,
  /** but not before it has landed. */
  landingSteps: 9,
  /** A chain with less slack than this is off the ground. */
  tautSlack: 1.6,
  /** Whoever jumps higher than this gets over it. */
  chainHeight: 0.3,
  /** Next to the dog, nobody trips. They get bitten there. */
  spareChain: 0.9,
  tripSteps: 13,
  /** So long, somebody lies there who was bitten. */
  biteSteps: 24,
  /** Whoever runs into the end of the chain faster than this gets yanked back. */
  yankSpeed: 3.4,
  yankSteps: 14,
  yankBackSpeed: 5,
  /** If the chain suddenly gets shorter, it pulls this far in every step. */
  pullBack: 0.1,
} as const;

/** What the yard looks like. Depends on how many figures take part. */
export interface YardPlan {
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** Next to the kennels, one for every dog. */
  readonly anchors: readonly Spot[];
  readonly chainLength: number;
  readonly trees: readonly Spot[];
  /** Only there to be in the way of a chain. */
  readonly hydrants: readonly Spot[];
  /** So many sausages hang on every tree, as long as nobody takes any. */
  readonly sausagesPerTree: number;
  readonly barrows: readonly Spot[];
  /**
   * With so many in the barrows, the thieves have won. Found with simulated
   * games, so that both sides win about equally often.
   */
  readonly goal: number;
}

const plans: Readonly<Record<number, YardPlan>> = {
  4: {
    halfWidth: 6.3,
    halfDepth: 3.5,
    anchors: [{ x: 0, z: -3 }],
    chainLength: 5.3,
    trees: [
      { x: -2.8, z: -0.3 },
      { x: 2.8, z: -0.3 },
    ],
    hydrants: [{ x: 0, z: 0.5 }],
    sausagesPerTree: 8,
    barrows: [
      { x: -5.1, z: 2.3 },
      { x: 5.1, z: 2.3 },
    ],
    goal: 43,
  },
  6: {
    // As much larger as in every other game, see `growField`.
    halfWidth: 8.44,
    halfDepth: 3.92,
    anchors: [
      { x: -2.5, z: -3.4 },
      { x: 2.5, z: -3.4 },
    ],
    chainLength: 5.3,
    trees: [
      { x: -5.1, z: -0.8 },
      { x: -1.75, z: 0.5 },
      { x: 1.75, z: 0.5 },
      { x: 5.1, z: -0.8 },
    ],
    hydrants: [],
    sausagesPerTree: 6,
    barrows: [
      { x: -7.3, z: 2.75 },
      { x: 7.3, z: 2.75 },
    ],
    goal: 28,
  },
};

/** A sausage that somebody has lost. */
export interface LooseSausage extends Spot {
  readonly id: number;
  /** In which step it was lost, */
  readonly step: number;
  /** and where. From there, it flies to its place. */
  readonly from: Spot;
}

/** What pages have to know. Everything else is in the pawns. */
export interface GuardDogDetails {
  figureCount: number;
  /** How many sausages still hang on every tree. */
  trees: readonly number[];
  /** How many are in every barrow. */
  barrows: readonly number[];
  loose: readonly LooseSausage[];
  /** How often a dog has caught somebody, by the dog. */
  bites: readonly number[];
}

export const lastStep = guardDog.seconds * stepsPerSecond;

/** The yard, its chains, and everything about the sausages that is known. */
export class Yard {
  readonly plan: YardPlan;
  /** The first figures are dogs, all others are thieves. */
  readonly dogCount: number;
  /** Everything a chain bends around. */
  readonly posts: readonly Spot[];
  /** Whatever the server says from now on, this is what counts. */
  details: GuardDogDetails;
  readonly #arena: Arena;

  constructor(figureCount: number) {
    const plan = plans[figureCount];
    if (!plan) throw new RangeError(`${figureCount} are no fair chase`);
    this.plan = plan;
    this.posts = [...plan.trees, ...plan.hydrants];
    this.dogCount = countSmallerTeam(figureCount);
    this.details = {
      figureCount,
      trees: plan.trees.map(() => plan.sausagesPerTree),
      barrows: plan.barrows.map(() => 0),
      loose: [],
      bites: plan.anchors.map(() => 0),
    };
    const { trunkHalfWidth: halfWidth } = guardDog;
    this.#arena = {
      halfWidth: plan.halfWidth,
      halfDepth: plan.halfDepth,
      edge: "WALL",
      obstacles: this.posts.map(({ x, z }): Obstacle => ({
        x,
        z,
        halfWidth,
        halfDepth: halfWidth,
        height: 3,
      })),
    };
  }

  get stolen(): number {
    return this.details.barrows.reduce((sum, count) => sum + count, 0);
  }

  isDog(position: number): boolean {
    return position < this.dogCount;
  }

  anchorOf(dog: number): Spot {
    return this.plan.anchors[dog] as Spot;
  }

  /** From the anchor over everything it bends around to the dog. */
  chainOf(dog: number, pawn: Pawn): readonly Spot[] {
    return listCorners(pawn.leash ?? [], this.anchorOf(dog), pawn);
  }

  /** Where a dog can still get to: a circle around the last bend. */
  rangeOf(dog: number, { leash = [] }: Pawn): Spot & { radius: number } {
    const anchor = this.anchorOf(dog);
    const { x, z } = leash.at(-1) ?? anchor;
    const radius = this.plan.chainLength - measureFixedPart(leash, anchor);
    return { x, z, radius: Math.max(bodyRadius, radius) };
  }

  /** How much of the chain lies on the ground. */
  slackOf(dog: number, pawn: Pawn): number {
    const { x, z, radius } = this.rangeOf(dog, pawn);
    return Math.max(0, radius - distanceBetween({ x, z }, pawn));
  }

  /** Whether the chain is off the ground, so that people trip over it. */
  isTaut(dog: number, pawn: Pawn): boolean {
    return this.slackOf(dog, pawn) < guardDog.tautSlack;
  }

  /** The tree somebody reaches from here, if there is one. */
  findTree(spot: Spot): number | undefined {
    return findWithin(this.plan.trees, spot, guardDog.treeReach);
  }

  findBarrow(spot: Spot): number | undefined {
    return findWithin(this.plan.barrows, spot, guardDog.barrowReach);
  }

  /** Moves all pawns by one step. Pages run it, too. */
  readonly move: MovePawns = (pawns, inputs) => {
    const wishes = pawns.map((pawn, position) =>
      this.#limitWish(pawn, inputs[position] ?? idle, position),
    );
    const moved = movePawns(pawns, wishes, this.#arena);
    const dogs = this.#holdBack(pawns, moved);
    return moved.map((pawn, position) => {
      if (this.isDog(position)) return dogs[position] as Pawn;
      const before = pawns[position] as Pawn;
      const seen = inputs[position]?.seenPawns;
      return this.#moveThief(before, pawn, (dog) => {
        const now = seen?.[dog];
        // Whoever jumped in time on their screen has jumped in time.
        if (now) return { now, before: goBack(now) };
        return { now: dogs[dog] as Pawn, before: pawns[dog] as Pawn };
      });
    });
  };

  /** Thieves have both hands full, and sausages are heavy. */
  #limitWish({ loot = 0 }: Pawn, wish: Input, position: number): Input {
    if (this.isDog(position)) return wish;
    const { x, z } = wish;
    const { thiefSpeed, burden } = guardDog;
    const length = Math.max(1, Math.sqrt(x * x + z * z));
    const share = (thiefSpeed - burden * loot) / length;
    return { ...wish, x: x * share, z: z * share, shove: false };
  }

  /** Every dog only gets as far as its chain allows. */
  #holdBack(before: readonly Pawn[], moved: readonly Pawn[]): Pawn[] {
    const dogs = moved.slice(0, this.dogCount).map((pawn, dog) => {
      const old = before[dog] as Pawn;
      const held = this.#pullBack(dog, old, pawn);
      const { leash = [] } = old;
      return {
        ...held,
        leash: moveLeash(leash, this.anchorOf(dog), this.posts, old, held),
      };
    });
    const [one, other] = dogs;
    if (!one || !other) return dogs;
    const [first, second] = tangle(
      { bends: one.leash, anchor: this.anchorOf(0), end: one },
      { bends: other.leash, anchor: this.anchorOf(1), end: other },
    );
    return [
      { ...one, leash: first },
      { ...other, leash: second },
    ];
  }

  #pullBack(dog: number, before: Pawn, pawn: Pawn): Pawn {
    const { x, z, radius } = this.rangeOf(dog, before);
    const pivot = { x, z };
    const distance = distanceBetween(pivot, pawn);
    if (distance <= radius) return pawn;
    const outX = (pawn.x - x) / distance;
    const outZ = (pawn.z - z) / distance;
    // Never further out than before, and back in bit by bit.
    const reached = Math.max(
      radius,
      Math.min(distance, distanceBetween(pivot, before)) - guardDog.pullBack,
    );
    const speed = pawn.velocityX * outX + pawn.velocityZ * outZ;
    const isYanked = speed > guardDog.yankSpeed && pawn.staggerSteps === 0;
    const back = Math.max(0, speed) + (isYanked ? guardDog.yankBackSpeed : 0);
    return {
      ...pawn,
      x: round(x + outX * reached),
      z: round(z + outZ * reached),
      velocityX: round(pawn.velocityX - outX * back),
      velocityZ: round(pawn.velocityZ - outZ * back),
      staggerSteps: isYanked ? guardDog.yankSteps : pawn.staggerSteps,
    };
  }

  #moveThief(
    before: Pawn,
    moved: Pawn,
    lookAt: (dog: number) => { before: Pawn; now: Pawn },
  ): Pawn {
    // Either way, nothing stays in anybody's hands.
    const isBitten = moved.staggerSteps > before.staggerSteps;
    if (isBitten) return { ...moved, staggerSteps: guardDog.biteSteps };
    const canTrip = moved.staggerSteps === 0 && moved.y < guardDog.chainHeight;
    const hasTripped =
      canTrip &&
      this.plan.anchors.some((_, dog) => {
        const seen = lookAt(dog);
        return (
          this.isTaut(dog, seen.now) &&
          hasCrossed(
            this.chainOf(dog, seen.before),
            this.chainOf(dog, seen.now),
            before,
            moved,
            guardDog.spareChain,
          )
        );
      });
    if (hasTripped) return { ...moved, staggerSteps: guardDog.tripSteps };
    return this.#carry(before, moved);
  }

  /** Sausages into the hands, and out of them into a barrow. */
  #carry(before: Pawn, moved: Pawn): Pawn {
    const { loot = 0, pullSteps = 0 } = before;
    if (this.findBarrow(moved) !== undefined) return moved;
    const tree = this.findTree(moved);
    // Whoever jumps has to let go.
    const canPull =
      tree !== undefined &&
      moved.y === 0 &&
      moved.staggerSteps === 0 &&
      loot < guardDog.mostLoot &&
      (this.details.trees[tree] ?? 0) > 0;
    const pulled = canPull ? pullSteps + 1 : 0;
    const isOff = pulled >= guardDog.pullSteps;
    const next = loot + (isOff ? 1 : 0);
    return {
      ...moved,
      ...(next > 0 && { loot: next }),
      ...(pulled > 0 && !isOff && { pullSteps: pulled }),
    };
  }
}

/** The dogs wait at their kennels, the thieves at their barrows. */
export function createGuardDogPawns(figureCount: number): Pawn[] {
  const { plan, dogCount } = new Yard(figureCount);
  return Array.from({ length: figureCount }, (_, position) => {
    if (position < dogCount) {
      const { x, z } = plan.anchors[position] as Spot;
      return { ...createPawn(x, z + 1.4), leash: [] };
    }
    const thief = position - dogCount;
    const count = figureCount - dogCount;
    // From one barrow to the other, all along the front
    const [left, right] = plan.barrows as [Spot, Spot];
    const share = thief / (count - 1);
    const pawn = createPawn(left.x + (right.x - left.x) * share, left.z + 0.4);
    return { ...pawn, facingX: 0, facingZ: -1 };
  });
}

export function createGuardDogRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { yard: Yard } {
  const yard = new Yard(figureCount);
  const { dogCount } = yard;
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const dogs = everybody.slice(0, dogCount);
  const thieves = everybody.slice(dogCount);
  let nextId = 0;
  let isTimeUp = false;

  const isOver = () => isTimeUp || yard.stolen >= yard.plan.goal;
  const change = (news: Partial<GuardDogDetails>) => {
    yard.details = { ...yard.details, ...news };
  };

  /** Everything that somebody carried flies through the yard. */
  function spill(count: number, { x, z }: Pawn, step: number): void {
    const from = { x, z };
    const lost = Array.from({ length: count }, (): LooseSausage => {
      const spot = findLandingPlace(yard, from, random);
      return { id: nextId++, step, from, ...spot };
    });
    change({ loose: [...yard.details.loose, ...lost] });
  }

  /** It was whichever dog is closest, because nobody else bites. */
  function noticeBite(before: Pawn, pawn: Pawn, pawns: readonly Pawn[]): void {
    const isBitten =
      pawn.staggerSteps === guardDog.biteSteps &&
      before.staggerSteps < guardDog.biteSteps;
    if (!isBitten) return;
    const [dog] = dogs.toSorted(
      (one, other) =>
        distanceBetween(pawns[one] as Pawn, pawn) -
        distanceBetween(pawns[other] as Pawn, pawn),
    );
    change({ bites: addTo(yard.details.bites, dog, 1) });
  }

  /** What changes because of what one thief did in this step. */
  function settle(before: Pawn, pawn: Pawn, step: number): Pawn {
    const { loot: had = 0 } = before;
    const { loot: has = 0 } = pawn;
    if (has > had) {
      const tree = yard.findTree(pawn);
      change({ trees: addTo(yard.details.trees, tree, -1) });
    }
    if (had === 0) return pawn;
    const barrow = yard.findBarrow(pawn);
    if (barrow !== undefined && pawn.staggerSteps === 0) {
      change({ barrows: addTo(yard.details.barrows, barrow, had) });
    } else if (has === 0) spill(had, pawn, step);
    return pawn;
  }

  /** Whoever walks over a sausage has it, and dogs bring it back. */
  function pickUp(pawns: Pawn[], step: number): void {
    const { landingSteps, pickUpReach, mostLoot } = guardDog;
    const left = yard.details.loose.filter((sausage) => {
      if (step - sausage.step < landingSteps) return true;
      const finder = pawns.findIndex(
        (pawn, position) =>
          pawn.staggerSteps === 0 &&
          distanceBetween(pawn, sausage) < pickUpReach &&
          (yard.isDog(position) || (pawn.loot ?? 0) < mostLoot),
      );
      const pawn = pawns[finder];
      if (!pawn) return true;
      if (yard.isDog(finder)) {
        const { trees } = yard.details;
        const emptiest = trees.indexOf(Math.min(...trees));
        // If all of them are full, nobody notices that it is missing.
        const isFull = trees[emptiest] === yard.plan.sausagesPerTree;
        if (!isFull) change({ trees: addTo(trees, emptiest, 1) });
      } else pawns[finder] = { ...pawn, loot: (pawn.loot ?? 0) + 1 };
      return false;
    });
    if (left.length < yard.details.loose.length) change({ loose: left });
  }

  /** No tree is ever worth guarding alone, because the other ones fill up. */
  function restock(step: number): void {
    if (step % guardDog.restockSteps > 0) return;
    const { sausagesPerTree } = yard.plan;
    const { trees } = yard.details;
    if (trees.every((count) => count >= sausagesPerTree)) return;
    change({
      trees: trees.map((count) =>
        Math.max(count, Math.min(count + 1, sausagesPerTree)),
      ),
    });
  }

  return {
    yard,
    pawns: createGuardDogPawns(figureCount),
    get details(): GuardDogDetails {
      return yard.details;
    },
    get isOver() {
      return isOver();
    },
    step(pawns, inputs, step) {
      const moved = yard.move(pawns, inputs, step);
      if (isOver()) return moved;
      for (const position of thieves) {
        const pawn = moved[position] as Pawn;
        noticeBite(pawns[position] as Pawn, pawn, moved);
        moved[position] = settle(pawns[position] as Pawn, pawn, step);
      }
      pickUp(moved, step);
      restock(step);
      isTimeUp = step >= lastStep;
      return moved;
    },
    rank: () =>
      yard.stolen >= yard.plan.goal ? [thieves, dogs] : [dogs, thieves],
  };
}

/** Where somebody was a step ago, as far as that can be seen. */
function goBack(pawn: Pawn): Pawn {
  return {
    ...pawn,
    x: pawn.x - pawn.velocityX / stepsPerSecond,
    z: pawn.z - pawn.velocityZ / stepsPerSecond,
  };
}

/** Somewhere around, but nowhere nobody could get it from. */
function findLandingPlace(
  { plan: { halfWidth, halfDepth }, posts }: Yard,
  from: Spot,
  random: Random,
): Spot {
  const angle = random() * 2 * Math.PI;
  const distance = 0.7 + 0.8 * random();
  const margin = 0.4;
  const limit = (value: number, reach: number) =>
    Math.min(reach - margin, Math.max(margin - reach, value));
  const place = {
    x: round(limit(from.x + Math.cos(angle) * distance, halfWidth)),
    z: round(limit(from.z + Math.sin(angle) * distance, halfDepth)),
  };
  const trunk = posts.find((tree) => distanceBetween(tree, place) < 0.7);
  // On the other side of a trunk, there is always room.
  return trunk ? { x: round(place.x), z: round(trunk.z + 0.9) } : place;
}

function addTo(
  counts: readonly number[],
  wanted: number | undefined,
  change: number,
): readonly number[] {
  return counts.map((count, index) =>
    index === wanted ? count + change : count,
  );
}

function findWithin(
  spots: readonly Spot[],
  spot: Spot,
  reach: number,
): number | undefined {
  const index = spots.findIndex((one) => distanceBetween(one, spot) <= reach);
  return index < 0 ? undefined : index;
}

export function distanceBetween(one: Spot, other: Spot): number {
  const x = other.x - one.x;
  const z = other.z - one.z;
  return Math.sqrt(x * x + z * z);
}
