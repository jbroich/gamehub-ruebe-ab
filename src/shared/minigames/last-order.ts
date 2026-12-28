// Letzte Bestellung: a kitchen shortly before it closes. Everybody has an order
// of their own, and everybody can read all of them. What is missing comes from
// the counters, or from somebody else's plate. In the end, all of them get the
// same order, and there is not enough for everybody.

import {
  bodyRadius,
  createPawn,
  movePawns,
  round,
  shoveCoolDown,
  stepsPerSecond,
  type Arena,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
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
  /** From then on, everybody has the same order, and it is the last one. */
  bellSeconds: 27,
  orderSize: 3,
  halfWidth: 6,
  halfDepth: 3.3,
  counter: { halfWidth: 0.75, halfDepth: 0.45, height: 0.95 },
  /** This close to a counter, somebody takes what they need. */
  grabReach: 0.35,
  /** This close to a hatch, somebody gets rid of a complete order. */
  serveReach: 1.15,
  /** Every counter only has this much at the same time. */
  mostStock: 2,
  /** One of all counters gets something new after so many steps, per player. */
  restockSteps: 72,
  /** Nobody is hit from further away, not even with a slow connection. */
  shoveReach: 3,
  /** Whoever was robbed has some peace for so many steps. */
  peaceSteps: 30,
  /** What the last order brings, for the first one who serves it and so on. */
  lastPoints: [3, 2, 1],
  /** In the air, before somebody can pick it up. */
  landingSteps: 10,
  pickUpReach: 0.75,
  /** If more lies around, somebody has swept away the oldest. */
  mostLoose: 8,
  /** Pages only have to know what has just flown somewhere. */
  rememberedFlights: 12,
} as const;

export const bellStep = lastOrder.bellSeconds * stepsPerSecond;
export const lastStep = lastOrder.seconds * stepsPerSecond;

export interface Place {
  readonly x: number;
  readonly z: number;
}

/** Four along the wall, two in the middle, one for every ingredient. */
export const counters: readonly Place[] = [
  { x: -3.75, z: -2.8 },
  { x: -1.25, z: -2.8 },
  { x: 1.25, z: -2.8 },
  { x: 3.75, z: -2.8 },
  { x: -2, z: 1.15 },
  { x: 2, z: 1.15 },
];
/** On the left and on the right, where the waiters wait. */
export const hatches: readonly Place[] = [
  { x: -lastOrder.halfWidth, z: -0.4 },
  { x: lastOrder.halfWidth, z: -0.4 },
];

/** Something that nobody holds anymore. */
export interface LooseIngredient extends Place {
  readonly id: number;
  readonly kind: number;
  readonly step: number;
  readonly from: Place;
}

/** Something that has gone from one place to another. */
export interface Flight {
  readonly id: number;
  readonly kind: number;
  readonly step: number;
  /** Which counter, or which figure it comes from. */
  readonly from: { readonly counter: number } | { readonly pawn: number };
  readonly to: number;
}

/** An order that somebody got rid of. */
export interface Service {
  readonly step: number;
  readonly by: number;
  readonly hatch: number;
  readonly points: number;
}

/** What pages have to know. Nothing in here is a secret. */
export interface LastOrderDetails {
  figureCount: number;
  /** What everybody needs, by the positions of the ingredients. */
  orders: readonly (readonly number[])[];
  /** What everybody already has of it. */
  plates: readonly (readonly number[])[];
  points: readonly number[];
  /** How much of everything is left on the counters. */
  stock: readonly number[];
  loose: readonly LooseIngredient[];
  flights: readonly Flight[];
  services: readonly Service[];
  /** Whether the bell has rung. */
  isLast: boolean;
}

const arena: Arena = {
  halfWidth: lastOrder.halfWidth,
  halfDepth: lastOrder.halfDepth,
  edge: "WALL",
  obstacles: counters.map(({ x, z }): Obstacle => ({
    x,
    z,
    ...lastOrder.counter,
  })),
};

/**
 * Everybody just walks, jumps and shoves. The server knows the rest. With a
 * plate on the head, nobody lands at full speed: otherwise, holding the key
 * would be the best way to get past everybody.
 */
export const moveCooks: MovePawns = (pawns, inputs) =>
  movePawns(pawns, inputs, arena).map((pawn, position) =>
    brakeLanding(pawns[position], pawn),
  );

export function hasServedLast(
  { isLast, services }: LastOrderDetails,
  position: number,
): boolean {
  return (
    isLast &&
    services.some(({ by, step }) => by === position && step > bellStep)
  );
}

/** What somebody still needs. Nothing after the last order. */
export function listMissing(
  details: LastOrderDetails,
  position: number,
): readonly number[] {
  if (hasServedLast(details, position)) return [];
  const plate = details.plates[position] ?? [];
  const order = details.orders[position] ?? [];
  return order.filter((kind) => !plate.includes(kind));
}

export function isComplete(
  details: LastOrderDetails,
  position: number,
): boolean {
  return (
    !hasServedLast(details, position) &&
    listMissing(details, position).length === 0
  );
}

/** The counter somebody can reach from here, on the ground or on top of it. */
export function findCounter({ x, z }: Place): number | undefined {
  const { counter, grabReach } = lastOrder;
  const index = counters.findIndex(
    (one) =>
      Math.abs(x - one.x) <= counter.halfWidth + bodyRadius + grabReach &&
      Math.abs(z - one.z) <= counter.halfDepth + bodyRadius + grabReach,
  );
  return index < 0 ? undefined : index;
}

export function findHatch(place: Place): number | undefined {
  const index = hatches.findIndex(
    (hatch) => distanceBetween(hatch, place) <= lastOrder.serveReach,
  );
  return index < 0 ? undefined : index;
}

/** In the free space between the counters, around its middle. */
export function createLastOrderPawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) => {
    const share = figureCount === 1 ? 0 : position / (figureCount - 1) - 0.5;
    const pawn = createPawn(share * 1.35 * (figureCount - 1), -0.7);
    return { ...pawn, facingX: 0, facingZ: 1 };
  });
}

export function createLastOrderRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: LastOrderDetails } {
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const { mostStock, orderSize } = lastOrder;
  let details: LastOrderDetails = {
    figureCount,
    orders: everybody.map(() => drawOrder(random)),
    plates: everybody.map(() => []),
    points: everybody.map(() => 0),
    stock: ingredients.map(() => mostStock),
    loose: [],
    flights: [],
    services: [],
    isLast: false,
  };
  /** Until when nobody can take anything from somebody. */
  const peaceUntil = everybody.map(() => 0);
  let nextId = 0;
  let isTimeUp = false;

  const change = (news: Partial<LastOrderDetails>) => {
    details = { ...details, ...news };
  };
  const setPlate = (position: number, plate: readonly number[]) =>
    change({ plates: replace(details.plates, position, plate) });
  const needs = (position: number, kind: number) =>
    listMissing(details, position).includes(kind);

  function give(
    kind: number,
    from: Flight["from"],
    to: number,
    step: number,
  ): void {
    setPlate(to, [...(details.plates[to] ?? []), kind]);
    const flight: Flight = { id: nextId++, kind, step, from, to };
    const flights = [...details.flights, flight];
    change({ flights: flights.slice(-lastOrder.rememberedFlights) });
  }

  /** Whoever shoves somebody gets what they need, or it falls on the floor. */
  function rob(
    before: readonly Pawn[],
    pawns: readonly Pawn[],
    step: number,
  ): void {
    const robbers = everybody.filter(
      (position) =>
        pawns[position]?.shoveCoolDownSteps === shoveCoolDown &&
        (before[position]?.shoveCoolDownSteps ?? 0) < shoveCoolDown,
    );
    const isHit = (position: number) =>
      (pawns[position]?.staggerSteps ?? 0) >
      (before[position]?.staggerSteps ?? 0);
    for (const robber of robbers) {
      const pawn = pawns[robber] as Pawn;
      const hasMissed = !everybody.some(
        (other) =>
          other !== robber &&
          isHit(other) &&
          distanceBetween(pawns[other] as Pawn, pawn) < lastOrder.shoveReach,
      );
      const plate = details.plates[robber] ?? [];
      if (!hasMissed || plate.length === 0) continue;
      // A plate on the head does not forgive a blow into thin air.
      setPlate(robber, plate.slice(0, -1));
      drop(plate.at(-1) as number, pawn, step);
    }
    for (const victim of everybody) {
      const pawn = pawns[victim] as Pawn;
      const plate = details.plates[victim] ?? [];
      if (
        !isHit(victim) ||
        plate.length === 0 ||
        step < (peaceUntil[victim] ?? 0)
      ) {
        continue;
      }
      const [robber] = robbers
        .filter((position) => position !== victim)
        .toSorted(
          (one, other) =>
            distanceBetween(pawns[one] as Pawn, pawn) -
            distanceBetween(pawns[other] as Pawn, pawn),
        );
      if (robber === undefined) continue;
      peaceUntil[victim] = step + lastOrder.peaceSteps;
      const wanted = plate.find((kind) => needs(robber, kind));
      const kind = wanted ?? (plate.at(-1) as number);
      setPlate(
        victim,
        plate.filter((one) => one !== kind),
      );
      if (wanted === undefined) drop(kind, pawn, step);
      else give(kind, { pawn: victim }, robber, step);
    }
  }

  function drop(kind: number, { x, z }: Pawn, step: number): void {
    const angle = random() * 2 * Math.PI;
    const from = { x, z };
    const spot = findFloor(x + Math.cos(angle), z + Math.sin(angle));
    const lost: LooseIngredient = { id: nextId++, kind, step, from, ...spot };
    const loose = [...details.loose, lost].slice(-lastOrder.mostLoose);
    change({ loose });
  }

  /** From the floor and from the counters, if nobody else was faster. */
  function grab(pawns: readonly Pawn[], step: number): void {
    // Nobody is always the first one.
    const inTurn = everybody.map((position) => (position + step) % figureCount);
    for (const position of inTurn) {
      const pawn = pawns[position] as Pawn;
      if (pawn.staggerSteps > 0) continue;
      const found = details.loose.find(
        (one) =>
          step - one.step >= lastOrder.landingSteps &&
          distanceBetween(one, pawn) < lastOrder.pickUpReach &&
          needs(position, one.kind),
      );
      if (found) {
        change({ loose: details.loose.filter((one) => one !== found) });
        setPlate(position, [...(details.plates[position] ?? []), found.kind]);
      }
      const counter = findCounter(pawn);
      if (counter === undefined || !needs(position, counter)) continue;
      const left = details.stock[counter] ?? 0;
      if (left === 0) continue;
      change({ stock: replace(details.stock, counter, left - 1) });
      give(counter, { counter }, position, step);
    }
  }

  function serve(pawns: readonly Pawn[], step: number): void {
    for (const position of everybody) {
      const pawn = pawns[position] as Pawn;
      const hatch = findHatch(pawn);
      if (hatch === undefined || pawn.staggerSteps > 0) continue;
      if (!isComplete(details, position)) continue;
      const { services, isLast } = details;
      const before = services.filter((one) => one.step > bellStep).length;
      const points = isLast ? (lastOrder.lastPoints[before] ?? 0) : 1;
      const known = details.points[position] ?? 0;
      change({
        points: replace(details.points, position, known + points),
        services: [...services, { step, by: position, hatch, points }],
        plates: replace(details.plates, position, []),
        ...(!isLast && {
          orders: replace(details.orders, position, drawOrder(random)),
        }),
      });
    }
  }

  /** The same slip for everybody. Whatever is still on a plate may help. */
  function ringBell(): void {
    const order = drawOrder(random);
    change({
      isLast: true,
      orders: everybody.map(() => order),
      plates: details.plates.map((plate) =>
        plate.filter((kind) => order.includes(kind)),
      ),
    });
  }

  function restock(step: number): void {
    const pause = Math.round(lastOrder.restockSteps / figureCount);
    if (step % pause > 0) return;
    const lowest = Math.min(...details.stock);
    if (lowest >= mostStock) return;
    // Whatever is needed most urgently, or anything of what is missing.
    const empty = details.stock.flatMap((left, kind) =>
      left === lowest ? [kind] : [],
    );
    const kind = empty[drawInteger(random, 0, empty.length - 1)] as number;
    change({ stock: replace(details.stock, kind, lowest + 1) });
  }

  const isOver = () => {
    if (isTimeUp) return true;
    // After that, there is nothing left to win.
    const paid = Math.min(figureCount, lastOrder.lastPoints.length);
    const served = details.services.filter(({ step }) => step > bellStep);
    return details.isLast && served.length >= paid;
  };

  return {
    pawns: createLastOrderPawns(figureCount),
    get details() {
      return details;
    },
    get isOver() {
      return isOver();
    },
    step(pawns, inputs, step) {
      const moved = moveCooks(pawns, inputs, step);
      if (isOver()) return moved;
      if (step === bellStep) ringBell();
      rob(pawns, moved, step);
      serve(moved, step);
      grab(moved, step);
      restock(step);
      isTimeUp = step >= lastStep;
      return moved;
    },
    rank() {
      const { points } = details;
      const levels = [...new Set(points)].toSorted((one, other) => other - one);
      return levels.map((level) =>
        everybody.filter((position) => points[position] === level),
      );
    },
  };

  /** Always something different, but nothing twice on one slip. */
  function drawOrder(random: Random): readonly number[] {
    const left = ingredients.map((_, kind) => kind);
    return Array.from({ length: orderSize }, () => {
      const [kind = 0] = left.splice(
        drawInteger(random, 0, left.length - 1),
        1,
      );
      return kind;
    });
  }
}

/** Where something can lie, so that everybody gets to it. */
function findFloor(x: number, z: number): Place {
  const { halfWidth, halfDepth, counter } = lastOrder;
  const margin = 0.45;
  const limit = (value: number, reach: number) =>
    Math.min(reach - margin, Math.max(margin - reach, value));
  const place = {
    x: round(limit(x, halfWidth)),
    z: round(limit(z, halfDepth)),
  };
  const above = counters.find(
    (one) =>
      Math.abs(place.x - one.x) < counter.halfWidth + 0.2 &&
      Math.abs(place.z - one.z) < counter.halfDepth + 0.2,
  );
  if (!above) return place;
  // In front of the counter, there is always room.
  return { x: place.x, z: round(above.z + counter.halfDepth + 0.6) };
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
