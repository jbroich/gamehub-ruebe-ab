// Kistenkette: two teams throw goods from hand to hand until their truck is
// full. Whoever presses the key when something arrives catches it, and the next
// press throws it on. Everything else falls to the ground and is lost.
//
// A press is the only thing the server has to tell. What flies where follows from
// all presses so far, so every page calculates the same chains as the server.

import {
  createPawn,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import { EventLog, type GameEvent } from "./event-log.ts";
import { predictPath, throwAt, type Place } from "./loose-things.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Timeline } from "./timeline.ts";

export const goodsKinds = ["CRATE", "MELON", "FISH"] as const;
export type GoodsKind = (typeof goodsKinds)[number];

/** How something flies and how it wants to be caught. Times are in steps. */
interface Goods {
  /** From one pair of hands to the next one. */
  readonly flight: number;
  /** In meters per second squared. More of it means a higher bow. */
  readonly gravity: number;
  /** So much too early or too late, it still ends up in the hands. */
  readonly tolerance: number;
  /** For so long, somebody can hold it. */
  readonly longestHold: number;
}

/** Every number of the rules. Lengths are in meters, times in steps. */
export const crateChain = {
  goods: {
    CRATE: { flight: 26, gravity: 13, tolerance: 4, longestHold: Infinity },
    // Comes in a straight line, and earlier than everybody thinks.
    MELON: { flight: 21, gravity: 6, tolerance: 4, longestHold: Infinity },
    // Flies higher than all others, and wriggles out of everybody's hands.
    FISH: { flight: 38, gravity: 9, tolerance: 4, longestHold: 14 },
  } satisfies Record<GoodsKind, Goods>,
  /**
   * With each thing that comes, everything flies faster by this share, down to
   * the shortest one. Both teams get the same, so it is fair.
   */
  hurry: 0.02,
  shortestFlight: 0.78,
  /** Comes over and over, shuffled each time. The same for both teams. */
  load: ["CRATE", "CRATE", "MELON", "MELON", "FISH"],
  /** So many have to be on the truck, with two and with three in a chain. */
  fullTruck: { 2: 20, 3: 17 },
  /** Between two of a chain, and from the last one to the truck. */
  spacing: { 2: 3.6, 3: 2.7 },
  /** The middle of the chain is here. The trucks stand to the right of it. */
  middleX: -0.7,
  /**
   * One team stands on the ramp behind the other one, so high that nothing the
   * front one throws ever gets in front of it.
   */
  rows: [
    { y: 0, z: 2.3 },
    { y: 1.5, z: -2.7 },
  ],
  /** How far hands reach to both sides, */
  reach: 0.42,
  /** and how high they are, compared to the loading area of a truck. */
  handHeight: 0.8,
  truckHeight: 1.25,
  /** The arms have to swing before something flies. */
  swing: 3,
  /**
   * Whoever catches something exactly can throw it on at once. If all of a chain
   * did that with the same thing, it counts twice.
   */
  perfectCatch: 1,
  usualHold: 5,
  /**
   * Whoever grabs at nothing needs a moment. If something is on its way to them
   * already, that was their only try for it. Otherwise, hammering on the key would
   * catch everything.
   */
  missedGrab: 13,
  /** So soon after a catch or a throw, a second press was only nervousness. */
  secondPress: 6,
  /** And whoever has just been hit on the foot even more. */
  hurtFoot: 18,
  /**
   * Nothing overtakes anything. So much time is between two things that arrive in
   * the same hands, or nobody could catch both of them.
   */
  arrivalGap: 13,
  /** Between the first one throwing something on and the next one coming. */
  refill: 5,
  gameSteps: 40 * stepsPerSecond,
} as const;

/** Pages show for so long where something fell. */
const rememberedFlights = 1.6 * stepsPerSecond;
/** The first goods come once everybody has found the key. */
const firstRefill = 20;

/** The ways of something: from a slide, through many hands, onto a truck. */
export interface Flight {
  readonly id: number;
  readonly kind: GoodsKind;
  /** By the place in the chain. -1 is the slide it comes from, */
  readonly from: number;
  /** and one more than there are figures is the truck. */
  readonly to: number;
  readonly leavesAt: number;
  readonly arrivesAt: number;
  /** Whether everybody so far has caught it exactly, and at least one has. */
  readonly isGolden: boolean;
  /** When somebody had it in their hands, or when it was on the truck. */
  readonly caughtAt?: number;
  /** Whether they caught it exactly, */
  readonly isExact?: boolean;
  /** and whether that is true for everybody before them as well. */
  readonly wasExact?: boolean;
  /** When it was lost, because nobody caught it or held it for too long. */
  readonly lostAt?: number;
}

export interface Hands {
  /** What they hold, and since when. */
  readonly holds?: {
    readonly id: number;
    readonly kind: GoodsKind;
    readonly since: number;
    /** From then on, they may throw it. */
    readonly readyAt: number;
    readonly isGolden: boolean;
  };
  /** Until then, nobody can count on them. */
  readonly busyUntil: number;
  /** The last time they grabbed, threw or lost something. */
  readonly latest?: { readonly step: number; readonly what: HandsNews };
}

export type HandsNews = "CATCH" | "PERFECT" | "THROW" | "MISS" | "LOSE";

/** One team, its goods and its truck. */
export interface Chain {
  readonly hands: readonly Hands[];
  /** What is in the air, and what was there a moment ago. */
  readonly flights: readonly Flight[];
  /** How many have come down the slide. */
  readonly sent: number;
  /** When the next one comes. Unknown as long as the first one is busy. */
  readonly nextAt: number | undefined;
  /**
   * What is on the truck, in the order in which it got there. Whatever counts
   * twice is there twice.
   */
  readonly loaded: readonly GoodsKind[];
  readonly lost: number;
}

/** Somebody has pressed the key. */
export interface Press extends GameEvent {
  readonly position: number;
}

export interface CrateChainDetails {
  readonly seed: number;
  readonly figureCount: number;
  /** Packed, because there are many: see `packPress`. */
  readonly presses: readonly number[];
}

/** Six figures at most, and a single number is much shorter than an object. */
const positionsPerStep = 8;

export function packPress({ step, position }: Press): number {
  return step * positionsPerStep + position;
}

function unpackPress(packed: number): Press {
  const position = packed % positionsPerStep;
  return { step: (packed - position) / positionsPerStep, position };
}

/** Both chains, and everything that flies through them. */
export class Chains {
  readonly figureCount: number;
  /** How many stand in one chain. */
  readonly length: number;
  readonly fullTruck: number;
  readonly #load: readonly GoodsKind[];
  readonly #presses: EventLog<Press>;
  readonly #states: Timeline<readonly [Chain, Chain]>;
  #own: number | undefined;
  #front: 0 | 1 = 0;

  constructor({ seed, figureCount, presses }: CrateChainDetails) {
    this.figureCount = figureCount;
    this.length = figureCount / 2;
    const { fullTruck, load } = crateChain;
    if (this.length !== 2 && this.length !== 3) {
      throw new RangeError(`No chain for ${figureCount} figures`);
    }
    this.fullTruck = fullTruck[this.length];
    const random = createRandom(seed);
    this.#load = Array.from({ length: 16 }, () => shuffle(load, random)).flat();
    const chain: Chain = {
      hands: Array.from({ length: this.length }, () => ({ busyUntil: 0 })),
      flights: [],
      sent: 0,
      nextAt: firstRefill,
      loaded: [],
      lost: 0,
    };
    this.#states = new Timeline<readonly [Chain, Chain]>(
      [chain, chain],
      ([first, second], step) => {
        const presses = this.#presses.all.filter(
          (press) => press.step === step,
        );
        return [
          this.#advance(first, 0, presses, step),
          this.#advance(second, 1, presses, step),
        ];
      },
    );
    this.#presses = new EventLog<Press>({
      isSame: (guess, known) =>
        guess.position === known.position && guess.step === known.step,
      onChange: (step) => this.#states.changeFrom(step),
    });
    this.learn({ presses });
  }

  /** What the server says. Only adds something to what it said before. */
  learn({ presses }: Pick<CrateChainDetails, "presses">): void {
    const { known } = this.#presses;
    if (presses.length === known.length) return;
    const fresh = presses.slice(known.length).map(unpackPress);
    this.#presses.learn([...known, ...fresh]);
  }

  /** A page can only be sure about its own figure, or about nobody with -1. */
  guessOnlyFor(own: number): void {
    this.#own = own;
  }

  /**
   * Every page shows its own team in front, so that nothing flies between a
   * player and their own hands. What happens does not depend on that.
   */
  lookFrom(own: number): void {
    this.#front = own < 0 ? 0 : this.findPlace(own).team;
  }

  /** Where a team stands: 0 for the front, 1 for the ramp. */
  findRow(team: 0 | 1): 0 | 1 {
    return team === this.#front ? 0 : 1;
  }

  /** Only for the server, for which nothing is a guess. */
  confirm(): void {
    this.#presses.confirm();
  }

  get presses(): readonly number[] {
    return this.#presses.known.map(packPress);
  }

  /** Which team somebody is in, and where in the chain they stand. */
  findPlace(position: number): { team: 0 | 1; place: number } {
    const team = position < this.length ? 0 : 1;
    return { team, place: position - team * this.length };
  }

  findPosition(team: number, place: number): number {
    return team * this.length + place;
  }

  stateAt(step: number): readonly [Chain, Chain] {
    return this.#states.at(step);
  }

  /** What comes down the slide next. Everybody can see it lie there. */
  listWaiting({ sent }: Pick<Chain, "sent">, count: number): GoodsKind[] {
    return Array.from(
      { length: count },
      (_, index) => this.#load[(sent + index) % this.#load.length] ?? "CRATE",
    );
  }

  /** From the first one to the last one, and then the truck. */
  findX(place: number): number {
    const spacing = crateChain.spacing[this.length as 2 | 3];
    return crateChain.middleX + (place - (this.length - 1) / 2) * spacing;
  }

  createPawns(): Pawn[] {
    return Array.from({ length: this.figureCount }, (_, position) => {
      const { team, place } = this.findPlace(position);
      const { y, z } = crateChain.rows[this.findRow(team)];
      const pawn = createPawn(this.findX(place), z);
      return { ...pawn, y, facingX: -1, facingZ: 0 };
    });
  }

  /** Where something flies from: hands that reach out, or the end of a slide. */
  findStart(team: 0 | 1, place: number): Place {
    const { y, z } = crateChain.rows[this.findRow(team)];
    const height = y + crateChain.handHeight + (place < 0 ? 0.6 : 0);
    return { x: this.findX(place) + crateChain.reach, y: height, z };
  }

  /** Where something flies to: hands on the other side, or a truck. */
  findEnd(team: 0 | 1, place: number): Place {
    const { y, z } = crateChain.rows[this.findRow(team)];
    const isTruck = place === this.length;
    return {
      x: this.findX(place) + (isTruck ? 0.5 : -crateChain.reach),
      y: isTruck ? crateChain.truckHeight : y + crateChain.handHeight,
      z,
    };
  }

  /** Everybody stays where they are and only uses their hands. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    this.#presses.forget(step);
    const isDown = pawns.map((pawn, position) => {
      const input = inputs[position];
      const isPressed = input !== undefined && isGrabbing(input);
      const isNew = isPressed && pawn.shoveCoolDownSteps === 0;
      if (isNew && position === (this.#own ?? position)) {
        this.#presses.guess({ step, position });
      }
      return isPressed;
    });
    const state = this.stateAt(step);
    return pawns.map((pawn, position) => {
      const { team, place } = this.findPlace(position);
      const isLoaded = state[team].hands[place]?.holds !== undefined;
      return {
        ...pawn,
        // Everybody looks at where the next thing comes from or goes to.
        facingX: isLoaded ? 1 : -1,
        // Holding the key is not enough, it has to be pressed again.
        shoveCoolDownSteps: isDown[position] ? 1 : 0,
      };
    });
  };

  #advance(
    chain: Chain,
    team: 0 | 1,
    presses: readonly Press[],
    step: number,
  ): Chain {
    const hands = [...chain.hands];
    const flights = chain.flights.filter(
      ({ caughtAt, lostAt }) =>
        step - (caughtAt ?? lostAt ?? step) < rememberedFlights,
    );
    const loaded = [...chain.loaded];
    let { sent, nextAt, lost } = chain;

    const throwOn = (
      from: number,
      { id, kind, isGolden }: Pick<Flight, "id" | "kind" | "isGolden">,
      leavesAt: number,
    ) => {
      const to = from + 1;
      const before = flights.filter((flight) => flight.to === to);
      const latest = Math.max(...before.map((flight) => flight.arrivesAt));
      const earliest = to < this.length ? latest + crateChain.arrivalGap : 0;
      const usual = leavesAt + findFlightSteps(kind, id);
      const arrivesAt = Math.max(usual, earliest);
      flights.push({ id, kind, from, to, leavesAt, arrivesAt, isGolden });
    };
    const lose = (flight: Flight) => {
      flights[flights.indexOf(flight)] = { ...flight, lostAt: step };
      lost++;
    };
    const change = (place: number, news: Partial<Hands>, what: HandsNews) => {
      const { holds: _, ...rest } = hands[place] ?? { busyUntil: 0 };
      hands[place] = { ...rest, ...news, latest: { step, what } };
    };

    for (const { position } of presses) {
      const at = this.findPlace(position);
      const own = hands[at.place];
      if (at.team !== team || !own || own.busyUntil > step) continue;
      if (own.holds) {
        if (own.holds.readyAt > step) continue;
        throwOn(at.place, own.holds, step + crateChain.swing);
        change(at.place, {}, "THROW");
        if (at.place === 0) nextAt = step + crateChain.refill;
        continue;
      }
      const coming = findComing(flights, at.place);
      const tolerance = coming ? crateChain.goods[coming.kind].tolerance : 0;
      if (!coming || Math.abs(step - coming.arrivesAt) > tolerance) {
        const { latest } = own;
        const isNervous =
          latest !== undefined && step - latest.step <= crateChain.secondPress;
        if (isNervous) continue;
        const missesUntil = coming ? coming.arrivesAt + tolerance + 1 : 0;
        const busyUntil = Math.max(step + crateChain.missedGrab, missesUntil);
        change(at.place, { busyUntil }, "MISS");
        continue;
      }
      const isPerfect =
        Math.abs(step - coming.arrivesAt) <= crateChain.perfectCatch;
      const isGolden = isPerfect && (at.place === 0 || coming.isGolden);
      const since = Math.max(step, coming.arrivesAt);
      const hold = isPerfect ? 1 : crateChain.usualHold;
      const { id, kind } = coming;
      flights[flights.indexOf(coming)] = {
        ...coming,
        caughtAt: since,
        isExact: isPerfect,
        wasExact: isGolden,
      };
      change(
        at.place,
        { holds: { id, kind, since, readyAt: since + hold, isGolden } },
        isPerfect ? "PERFECT" : "CATCH",
      );
    }

    for (const flight of [...flights]) {
      const { kind, to, arrivesAt, caughtAt, lostAt } = flight;
      if (caughtAt !== undefined || lostAt !== undefined) continue;
      if (to === this.length) {
        if (step < arrivesAt) continue;
        flights[flights.indexOf(flight)] = { ...flight, caughtAt: step };
        loaded.push(kind);
        if (flight.isGolden) loaded.push(kind);
        continue;
      }
      // Nobody can catch anything with their hands full.
      const isFull = hands[to]?.holds !== undefined && step >= arrivesAt;
      const isLate = step > arrivesAt + crateChain.goods[kind].tolerance;
      if (!isFull && !isLate) continue;
      lose(flight);
      if (!isFull) {
        change(to, { busyUntil: step + crateChain.hurtFoot }, "LOSE");
        if (to === 0) nextAt = step + crateChain.hurtFoot;
      }
    }

    hands.forEach(({ holds }, place) => {
      if (!holds) return;
      const { longestHold } = crateChain.goods[holds.kind];
      if (step - holds.since <= longestHold) return;
      // It slips through the fingers, right in front of whoever held it.
      const { id, kind, since } = holds;
      const slip = { id, kind, from: place, to: place };
      const at = { leavesAt: since, arrivesAt: step, lostAt: step };
      flights.push({ ...slip, ...at, isGolden: false });
      lost++;
      change(place, { busyUntil: step + crateChain.hurtFoot }, "LOSE");
      if (place === 0) nextAt = step + crateChain.hurtFoot;
    });

    if (nextAt !== undefined && step >= nextAt) {
      const [kind = "CRATE"] = this.listWaiting({ sent }, 1);
      throwOn(-1, { id: sent, kind, isGolden: false }, step);
      sent++;
      nextAt = undefined;
    }
    return { hands, flights, sent, nextAt, loaded, lost };
  }
}

function shuffle<Item>(items: readonly Item[], random: Random): Item[] {
  let left = [...items];
  return items.map(() => {
    const item = drawFrom(random, left);
    left = left.toSpliced(left.indexOf(item), 1);
    return item;
  });
}

/** There is only one thing to do, so every key of the game does it. */
export function isGrabbing({ jump, shove }: Input): boolean {
  return jump || shove;
}

/** What arrives next in somebody's hands. */
function findComing(
  flights: readonly Flight[],
  place: number,
): Flight | undefined {
  return flights
    .filter(
      ({ to, caughtAt, lostAt }) =>
        to === place && caughtAt === undefined && lostAt === undefined,
    )
    .toSorted((one, other) => one.arrivesAt - other.arrivesAt)[0];
}

/** How long something flies. The later it comes, the faster it is. */
export function findFlightSteps(kind: GoodsKind, id: number): number {
  const { goods, hurry, shortestFlight } = crateChain;
  return Math.round(
    goods[kind].flight * Math.max(shortestFlight, 1 - id * hurry),
  );
}

/**
 * Every place on the way of something, one for each step. The bow stays the same
 * however fast it is, so that everybody recognizes it.
 */
export function findBow(
  from: Place,
  to: Place,
  kind: GoodsKind,
  flight: number,
): Place[] {
  const { flight: usualFlight, gravity: usualGravity } = crateChain.goods[kind];
  const gravity = usualGravity * (usualFlight / flight) ** 2;
  const material = { radius: 0, gravity, friction: 0, bounce: 0, skid: 0 };
  const thrown = { ...from, ...throwAt(from, to, flight, gravity) };
  return predictPath(thrown, material, flight, () => false);
}

export function createCrateChainRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: CrateChainDetails;
  readonly chains: Chains;
} {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const chains = new Chains({ seed, figureCount, presses: [] });
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const teams = ([0, 1] as const).map((team) =>
    everybody.filter((position) => chains.findPlace(position).team === team),
  );
  let latest = 0;
  const countLoads = () =>
    chains.stateAt(latest).map(({ loaded }) => loaded.length);

  return {
    chains,
    pawns: chains.createPawns(),
    get details() {
      return { seed, figureCount, presses: chains.presses };
    },
    step(pawns, inputs, step) {
      latest = step;
      const moved = chains.move(pawns, inputs, step);
      chains.confirm();
      return moved;
    },
    get isOver() {
      const isFull = Math.max(...countLoads()) >= chains.fullTruck;
      return isFull || latest >= crateChain.gameSteps;
    },
    rank() {
      const [first = 0, second = 0] = countLoads();
      if (first === second) return [everybody];
      return first > second ? teams : teams.toReversed();
    },
  };
}
