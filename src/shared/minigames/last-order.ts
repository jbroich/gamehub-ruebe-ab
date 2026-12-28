// Letzte Bestellung: a kitchen shortly before it closes. Everybody has a counter
// of their own with a slip on it. What is on the slip lies in the crates on the
// other side of the kitchen, and nobody can carry more than one thing. Whoever
// is short of something may also help themselves at somebody else's counter.

import {
  bodyRadius,
  createPawn,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { brakeLanding } from "./track.ts";

export const ingredients = [
  "FISH",
  "CHEESE",
  "EGG",
  "BREAD",
  "SAUSAGE",
  "BOTTLE",
] as const;
export type Ingredient = (typeof ingredients)[number];

/** Every number of the rules. Lengths are in meters. */
export const lastOrder = {
  seconds: 40,
  /** From then on, every order counts twice. */
  bellSeconds: 30,
  orderSize: 3,
  counter: { halfWidth: 1.15, halfDepth: 0.45, height: 0.55 },
  crate: { halfWidth: 0.95, halfDepth: 0.55, height: 0.8 },
  /**
   * How far somebody may be away from what they touch. More for whatever helps
   * them, and hardly anything to steal, so that nobody does that by accident.
   */
  grabReach: 0.55,
  serveReach: 0.6,
  stealReach: 0.2,
  /**
   * So long, somebody has to stand at a counter until they have stolen something.
   * Enough for its owner to come back, and to shove.
   */
  stealSteps: 30,
  /** After a theft, somebody puts a lid on what is left for so long. */
  lidSteps: 7 * stepsPerSecond,
  /** Whoever has just lost something holds on more tightly for so long. */
  gripSteps: 3 * stepsPerSecond,
  /** In the air, before somebody can pick it up. */
  landingSteps: 10,
  pickUpReach: 0.85,
  /** Nobody eats from the floor for longer than that. */
  looseSteps: 7 * stepsPerSecond,
  /** Pages only have to know what has just happened. */
  rememberedDeeds: 16,
} as const;

export const bellStep = lastOrder.bellSeconds * stepsPerSecond;
export const lastStep = lastOrder.seconds * stepsPerSecond;

export interface Place {
  readonly x: number;
  readonly z: number;
}

export interface CratePlace extends Place {
  /** Which wall it stands at. */
  readonly wall: "BACK" | "LEFT" | "RIGHT";
}

/** Where everything is. Nothing stands in the room, only along its edges. */
export interface Kitchen {
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** One for every ingredient. */
  readonly crates: readonly CratePlace[];
  /** One for everybody, in the same order as their cards. */
  readonly counters: readonly Place[];
}

export function planKitchen(figureCount: number): Kitchen {
  const room = growField({ halfWidth: 6.4, halfDepth: 3.1 }, figureCount);
  const { halfWidth, halfDepth } = room;
  const { counter, crate } = lastOrder;
  const back = round(-halfDepth - crate.halfDepth);
  const side = round(halfWidth + crate.halfDepth);
  const [near, far] = [round(halfWidth * 0.24), round(halfWidth * 0.72)];
  const besides = round(halfDepth * -0.12);
  const gap = (2 * halfWidth) / figureCount;
  return {
    halfWidth,
    halfDepth,
    crates: [
      { x: -side, z: besides, wall: "LEFT" },
      { x: -far, z: back, wall: "BACK" },
      { x: -near, z: back, wall: "BACK" },
      { x: near, z: back, wall: "BACK" },
      { x: far, z: back, wall: "BACK" },
      { x: side, z: besides, wall: "RIGHT" },
    ],
    counters: Array.from({ length: figureCount }, (_, position) => ({
      x: round((position - (figureCount - 1) / 2) * gap),
      z: round(halfDepth + counter.halfDepth),
    })),
  };
}

/** Something that nobody holds anymore. */
export interface LooseIngredient extends Place {
  readonly id: number;
  readonly kind: number;
  readonly step: number;
  readonly from: Place;
}

/**
 * Whatever changes who has what. TAKE is out of a crate, PICK off the floor,
 * STEAL off somebody else's counter, DROP when somebody was shoved, BRING onto
 * the own counter, and FINISH if nothing is missing there anymore.
 */
export interface Deed {
  readonly id: number;
  readonly step: number;
  readonly what: "TAKE" | "PICK" | "STEAL" | "DROP" | "BRING" | "FINISH";
  readonly by: number;
  readonly kind: number;
  /** Whose counter it was. */
  readonly victim?: number;
  /** What an order brought, and what was on the slip. */
  readonly points?: number;
  readonly order?: readonly number[];
}

/** Somebody has their hands in somebody else's order. */
export interface Theft {
  readonly victim: number;
  readonly kind: number;
  /** In which step they began. */
  readonly step: number;
}

/** What pages have to know. Nothing in here is a secret. */
export interface LastOrderDetails {
  figureCount: number;
  /** What is on everybody's slip, by the positions of the ingredients. */
  orders: readonly (readonly number[])[];
  /** What already lies on everybody's counter. */
  served: readonly (readonly number[])[];
  /** What everybody holds above their head right now. */
  carried: readonly (number | null)[];
  /** What everybody is stealing right now, but does not have yet. */
  thefts: readonly (Theft | null)[];
  points: readonly number[];
  /** Until which step there is a lid on what lies on a counter. */
  lidUntil: readonly number[];
  loose: readonly LooseIngredient[];
  deeds: readonly Deed[];
}

/**
 * Everybody just walks, jumps and shoves. The server knows the rest. With a
 * fish above the head, nobody lands at full speed: otherwise, holding the key
 * would be the best way to get past everybody.
 */
export function createCookMovement(figureCount: number): MovePawns {
  const { halfWidth, halfDepth } = planKitchen(figureCount);
  const arena: Arena = { halfWidth, halfDepth, edge: "WALL" };
  return (pawns, inputs) =>
    movePawns(pawns, inputs, arena).map((pawn, position) =>
      brakeLanding(pawns[position], pawn),
    );
}

/** What is still missing on somebody's counter, wherever it is right now. */
export function listMissing(
  { orders, served }: LastOrderDetails,
  position: number,
): readonly number[] {
  const done = served[position] ?? [];
  return (orders[position] ?? []).filter((kind) => !done.includes(kind));
}

/** Nobody can steal from somebody who has just been robbed. */
export function hasLid(
  { lidUntil }: LastOrderDetails,
  position: number,
  step: number,
): boolean {
  return step < (lidUntil[position] ?? 0);
}

/** Which crate somebody can reach into from here. */
export function findCrate(
  { crates, halfWidth, halfDepth }: Kitchen,
  { x, z }: Place,
): number | undefined {
  const { crate, grabReach } = lastOrder;
  const aside = crate.halfWidth + 0.3;
  const index = crates.findIndex((one) => {
    if (one.wall === "BACK") {
      return (
        z + halfDepth <= bodyRadius + grabReach && Math.abs(x - one.x) <= aside
      );
    }
    const side = one.wall === "LEFT" ? -1 : 1;
    return (
      halfWidth - side * x <= bodyRadius + grabReach &&
      Math.abs(z - one.z) <= aside
    );
  });
  return index < 0 ? undefined : index;
}

/** Whether somebody stands at this counter. */
function isAtCounter(
  { counters, halfDepth }: Kitchen,
  { x, z }: Place,
  owner: number,
  isOwn: boolean,
): boolean {
  const { counter, serveReach, stealReach } = lastOrder;
  const reach = isOwn ? serveReach : stealReach;
  const aside = counter.halfWidth + (isOwn ? 0.3 : 0);
  return (
    halfDepth - z <= bodyRadius + reach &&
    Math.abs(x - (counters[owner]?.x ?? Infinity)) <= aside
  );
}

/** Everybody behind their own counter, with a look at the guests. */
export function createLastOrderPawns(figureCount: number): Pawn[] {
  const { counters, halfDepth } = planKitchen(figureCount);
  return counters.map(({ x }) => createPawn(x, halfDepth - 1.5));
}

export function createLastOrderRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: LastOrderDetails } {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const kitchen = planKitchen(figureCount);
  const move = createCookMovement(figureCount);
  const choices = kitchen.counters.map((counter) =>
    listFairOrders(kitchen, counter),
  );
  let details: LastOrderDetails = {
    figureCount,
    orders: everybody.map((position) => drawOrder(position)),
    served: everybody.map(() => []),
    carried: everybody.map(() => null),
    thefts: everybody.map(() => null),
    points: everybody.map(() => 0),
    lidUntil: everybody.map(() => 0),
    loose: [],
    deeds: [],
  };
  /** Until when nobody can knock anything out of somebody's hands. */
  const gripUntil = everybody.map(() => 0);
  let nextId = 0;
  let isOver = false;

  const change = (news: Partial<LastOrderDetails>) => {
    details = { ...details, ...news };
  };
  const hold = (position: number, kind: number | null) =>
    change({ carried: replace(details.carried, position, kind) });
  const setTheft = (position: number, theft: Theft | null) =>
    change({ thefts: replace(details.thefts, position, theft) });
  const tell = (deed: Omit<Deed, "id">) => {
    const deeds = [...details.deeds, { id: nextId++, ...deed }];
    change({ deeds: deeds.slice(-lastOrder.rememberedDeeds) });
  };

  /** Always a different one than before. */
  function drawOrder(
    position: number,
    before: readonly number[] = [],
  ): readonly number[] {
    const news = (choices[position] ?? []).filter(
      (order) => order.join() !== before.join(),
    );
    return shuffle(news[drawInteger(random, 0, news.length - 1)] ?? [], random);
  }

  /** Whoever is shoved needs both hands for something else. */
  function dropWhatFalls(
    before: readonly Pawn[],
    pawns: readonly Pawn[],
    step: number,
  ): void {
    for (const position of everybody) {
      const [last, pawn] = [before[position], pawns[position]];
      const kind = details.carried[position] ?? null;
      if (!last || !pawn || kind === null) continue;
      if (pawn.staggerSteps <= last.staggerSteps) continue;
      if (step < (gripUntil[position] ?? 0)) continue;
      gripUntil[position] = step + lastOrder.gripSteps;
      hold(position, null);
      const angle = random() * 2 * Math.PI;
      const spot = findFloor(
        kitchen,
        pawn.x + Math.cos(angle),
        pawn.z + Math.sin(angle),
      );
      const from = { x: pawn.x, z: pawn.z };
      const lost = { id: nextId++, kind, step, from, ...spot };
      change({ loose: [...details.loose, lost] });
      tell({ step, what: "DROP", by: position, kind });
    }
  }

  /** With empty hands, whatever is missing on the own counter. */
  function takeSomething(position: number, pawn: Pawn, step: number): void {
    const missing = listMissing(details, position);
    const found = details.loose.find(
      (one) =>
        step - one.step >= lastOrder.landingSteps &&
        missing.includes(one.kind) &&
        distanceBetween(one, pawn) <= lastOrder.pickUpReach,
    );
    if (found) {
      change({ loose: details.loose.filter((one) => one !== found) });
      hold(position, found.kind);
      tell({ step, what: "PICK", by: position, kind: found.kind });
      return;
    }
    const crate = findCrate(kitchen, pawn);
    if (crate !== undefined && missing.includes(crate)) {
      hold(position, crate);
      tell({ step, what: "TAKE", by: position, kind: crate });
      return;
    }
    steal(position, pawn, missing, step);
  }

  /** Takes a while, and whoever goes away has to begin again. */
  function steal(
    position: number,
    pawn: Pawn,
    missing: readonly number[],
    step: number,
  ): void {
    const victim = everybody.find(
      (other) =>
        other !== position &&
        !hasLid(details, other, step) &&
        isAtCounter(kitchen, pawn, other, false),
    );
    const plate = victim === undefined ? [] : (details.served[victim] ?? []);
    const kind = plate.find((one) => missing.includes(one));
    const before = details.thefts[position] ?? null;
    if (victim === undefined || kind === undefined) {
      if (before) setTheft(position, null);
      return;
    }
    if (before?.victim !== victim || before.kind !== kind) {
      setTheft(position, { victim, kind, step });
      return;
    }
    if (step - before.step < lastOrder.stealSteps) return;
    const rest = plate.filter((one) => one !== kind);
    const until = step + lastOrder.lidSteps;
    change({
      served: replace(details.served, victim, rest),
      lidUntil: replace(details.lidUntil, victim, until),
    });
    setTheft(position, null);
    hold(position, kind);
    tell({ step, what: "STEAL", by: position, kind, victim });
  }

  function bring(position: number, kind: number, step: number): void {
    const plate = [...(details.served[position] ?? []), kind];
    const order = details.orders[position] ?? [];
    hold(position, null);
    tell({ step, what: "BRING", by: position, kind });
    if (plate.length < order.length) {
      change({ served: replace(details.served, position, plate) });
      return;
    }
    const points = step > bellStep ? 2 : 1;
    const known = details.points[position] ?? 0;
    change({
      points: replace(details.points, position, known + points),
      served: replace(details.served, position, []),
      orders: replace(details.orders, position, drawOrder(position, order)),
    });
    tell({ step, what: "FINISH", by: position, kind, points, order });
  }

  return {
    pawns: createLastOrderPawns(figureCount),
    get details() {
      return details;
    },
    get isOver() {
      return isOver;
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      if (isOver) return moved;
      dropWhatFalls(pawns, moved, step);
      // Nobody is always the first one.
      for (const index of everybody) {
        const position = (index + step) % figureCount;
        const pawn = moved[position];
        if (!pawn) continue;
        if (pawn.staggerSteps > 0) {
          if (details.thefts[position]) setTheft(position, null);
          continue;
        }
        const kind = details.carried[position] ?? null;
        if (kind === null) takeSomething(position, pawn, step);
        else if (isAtCounter(kitchen, pawn, position, true)) {
          bring(position, kind, step);
        }
      }
      const isStale = (one: LooseIngredient) =>
        step - one.step > lastOrder.looseSteps;
      if (details.loose.some(isStale)) {
        change({ loose: details.loose.filter((one) => !isStale(one)) });
      }
      isOver = step >= lastStep;
      return moved;
    },
    /** If two have served equally much, it counts what lies on the counter. */
    rank() {
      const { points, served } = details;
      const results = everybody.map(
        (position) =>
          (points[position] ?? 0) * (lastOrder.orderSize + 1) +
          (served[position]?.length ?? 0),
      );
      const levels = [...new Set(results)].toSorted(
        (one, other) => other - one,
      );
      return levels.map((level) =>
        everybody.filter((position) => results[position] === level),
      );
    },
  };
}

/**
 * Some counters are closer to the crates than others. So everybody only gets
 * orders that are about equally far to run for.
 */
function listFairOrders(
  kitchen: Kitchen,
  counter: Place,
): readonly (readonly number[])[] {
  const all = ingredients.flatMap((_, first) =>
    ingredients.flatMap((_, second) =>
      ingredients.flatMap((_, third) =>
        first < second && second < third ? [[first, second, third]] : [],
      ),
    ),
  );
  const measureWay = (from: Place, order: readonly number[]) =>
    order.reduce((sum, kind) => sum + measureRun(kitchen, from, kind), 0);
  const ways = kitchen.counters.flatMap((from) =>
    all.map((order) => measureWay(from, order)),
  );
  const usual = ways.reduce((sum, way) => sum + way, 0) / ways.length;
  const { counters } = kitchen;
  const isAtEdge = counter === counters[0] || counter === counters.at(-1);
  const extra = edgeShares[counters.length] ?? 0;
  const goal = usual * (isAtEdge ? 1 + extra : 1 - extra);
  const missBy = (order: readonly number[]) =>
    Math.abs(measureWay(counter, order) - goal);
  return all
    .toSorted((one, other) => missBy(one) - missBy(other))
    .slice(0, fairOrders);
}

/** Out of twenty that are possible. */
const fairOrders = 8;

/**
 * So much further, those at both ends have to run than those in the middle,
 * where everybody comes along and helps themselves.
 */
const edgeShares: Readonly<Record<number, number>> = {
  3: 0.03,
  4: 0.05,
  5: 0.09,
  6: 0.11,
};

/** From where somebody reaches a counter to where they reach into a crate. */
function measureRun(
  { crates, halfWidth, halfDepth }: Kitchen,
  counter: Place,
  kind: number,
): number {
  const crate = crates[kind];
  if (!crate) return 0;
  const { grabReach, serveReach } = lastOrder;
  const aside = lastOrder.crate.halfWidth + 0.3;
  const front = halfDepth - bodyRadius - serveReach;
  const across = Math.abs(crate.x - counter.x);
  const half = lastOrder.counter.halfWidth + 0.3;
  if (crate.wall === "BACK") {
    const x = Math.max(0, across - aside - half);
    return measureWalk(x, front + halfDepth - bodyRadius - grabReach);
  }
  const inside = halfWidth - bodyRadius - grabReach;
  const side = crate.wall === "LEFT" ? -1 : 1;
  const x = Math.max(0, inside - side * counter.x - half);
  return measureWalk(x, Math.max(0, front - crate.z - aside));
}

/** With keys, there are only eight directions, so many ways are no straight line. */
function measureWalk(x: number, z: number): number {
  return Math.max(x, z) + 0.414 * Math.min(x, z);
}

function shuffle(items: readonly number[], random: Random): readonly number[] {
  const left = [...items];
  return items.map(() => {
    const [item = 0] = left.splice(drawInteger(random, 0, left.length - 1), 1);
    return item;
  });
}

/** Where something can lie, so that everybody gets to it. */
function findFloor(
  { halfWidth, halfDepth }: Kitchen,
  x: number,
  z: number,
): Place {
  const margin = 0.6;
  const limit = (value: number, reach: number) =>
    round(Math.min(reach - margin, Math.max(margin - reach, value)));
  return { x: limit(x, halfWidth), z: limit(z, halfDepth) };
}

function replace<Item>(
  items: readonly Item[],
  position: number,
  next: Item,
): readonly Item[] {
  return items.map((item, index) => (index === position ? next : item));
}

export function distanceBetween(one: Place, other: Place): number {
  const x = other.x - one.x;
  const z = other.z - one.z;
  return Math.sqrt(x * x + z * z);
}
