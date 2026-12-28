// Schrottmagnet: the smaller team moves the magnet of a crane, the larger one
// carries scrap to two presses. The magnet only takes whoever carries metal, throws
// them out of the yard, and all of their scrap is gone.
//
// The pawns of the operators are where the magnet is, so their pages move it at
// once, and all others see it like any other pawn. Once it falls, its place is
// fixed and known to everybody, long before it touches the ground.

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
  type Pawn,
} from "../movement.ts";
import { createRandom, drawInteger } from "../random.ts";
import { EventLog, type GameEvent } from "./event-log.ts";
import { throwAt } from "./loose-things.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { Timeline } from "./timeline.ts";

export const scrapKinds = ["GEAR", "PIPE", "CAN", "WHEEL"] as const;
export type ScrapKind = (typeof scrapKinds)[number];

/** Every number of the rules. Lengths are in meters, times in steps. */
export const scrapMagnet = {
  yard: { halfWidth: 6.6, halfDepth: 3.3 },
  /**
   * There is a press at both ends. Whoever gets this far away from the middle
   * throws everything into it. With only one, the magnet would just wait there.
   */
  pressX: 5.6,
  pressHalfDepth: 1.3,
  /** So far from the middle, everybody begins, and lands once they were fished. */
  startX: 4.6,
  /** Scrap does not lie any further away from the middle than this. */
  scrapX: 2.4,
  /** So much of it lies around at the same time. */
  scrapCount: 4,
  /** Until there is something new after somebody took a piece. */
  refill: 3 * stepsPerSecond,
  /** From the middle of somebody to a piece. */
  grabDistance: 0.8,
  mostCarried: 3,
  /**
   * What the press gives for nothing up to everything at once. A single piece is
   * worth less than a third of two. Otherwise, four runners who never carry more
   * and stay at the edge would be too fast for any crane.
   */
  worth: [0, 3, 10, 20],
  /** With nothing up to everything, somebody is this fast compared to usual. */
  pace: [1, 0.88, 0.76, 0.64],
  /**
   * Whatever is this close to the middle of the magnet hangs on it. With two
   * operators, it is a larger one.
   */
  magnetRadii: [1.7, 1.75],
  /**
   * How far its middle gets. It does not reach the presses, or nobody would ever
   * get rid of anything.
   */
  crane: { halfWidth: 3.7, halfDepth: 2.1 },
  /** How high its lower side hangs, and how low it gets. */
  hoverHeight: 2.9,
  lowestHeight: 1.45,
  /** The operators ride on top of it. */
  plateHeight: 0.42,
  /** In meters per second, and per second squared. */
  magnetSpeed: 8,
  magnetAcceleration: 24,
  /** From the key to the moment in which it takes whoever is below. */
  fall: 12,
  /** So long, it stays down there, */
  hold: 5,
  /** and so long after the key, it can fall again. */
  reload: [30, 28],
  /** Whoever hangs on it goes up, flies off and thinks about it. */
  lift: 9,
  flight: 24,
  daze: 30,
  /** So many points win the game for the runners. */
  target: 100,
  gameSteps: 35 * stepsPerSecond,
} as const;

/** Two operators stand next to each other, so that both have a name. */
const operatorDistance = 0.55;

/** The magnet falls from here, no matter what happens to it afterwards. */
export interface Drop extends GameEvent {
  readonly x: number;
  readonly z: number;
  /** Who has pressed the key. */
  readonly position: number;
}

export interface Pickup extends GameEvent {
  readonly position: number;
  /** The number of the piece. */
  readonly scrap: number;
}

/** Somebody has lost everything they carried, */
export interface Loss extends GameEvent {
  readonly position: number;
}

/** or has thrown it into the press on the left (-1) or on the right (1). */
export interface Delivery extends Loss {
  readonly side: number;
}

export interface ScrapMagnetDetails {
  readonly seed: number;
  readonly figureCount: number;
  readonly drops: readonly Drop[];
  readonly pickups: readonly Pickup[];
  readonly deliveries: readonly Delivery[];
  readonly catches: readonly Loss[];
}

export interface Scrap {
  readonly id: number;
  readonly kind: ScrapKind;
  readonly x: number;
  readonly z: number;
  /** Before that, it is not there yet. */
  readonly comesAt: number;
}

export interface ScrapState {
  readonly scraps: readonly Scrap[];
  /** What everybody carries, by position. */
  readonly loads: readonly (readonly ScrapKind[])[];
  /** The points of both presses together. */
  readonly pressed: number;
  /** How many pieces there have been. */
  readonly count: number;
}

/** The yard, the crane above it, and all the scrap. */
export class Scrapyard {
  readonly figureCount: number;
  readonly operatorCount: number;
  readonly #seed: number;
  readonly #drops: EventLog<Drop>;
  readonly #pickups: EventLog<Pickup>;
  readonly #deliveries: EventLog<Delivery>;
  readonly #catches: EventLog<Loss>;
  readonly #states: Timeline<ScrapState>;
  #own: number | undefined;

  constructor({ seed, figureCount, ...news }: ScrapMagnetDetails) {
    this.#seed = seed;
    this.figureCount = figureCount;
    this.operatorCount = countSmallerTeam(figureCount);
    const count = scrapMagnet.scrapCount;
    const scraps = Array.from({ length: count }, (_, id) => this.#place(id, 0));
    const loads = Array.from({ length: figureCount }, () => []);
    this.#states = new Timeline<ScrapState>(
      { scraps, loads, pressed: 0, count },
      (state, step) => this.#advance(state, step),
    );
    const onChange = (step: number) => this.#states.changeFrom(step);
    const isSame = (guess: Loss, known: Loss) =>
      guess.position === known.position && guess.step === known.step;
    this.#drops = new EventLog<Drop>({
      // Both operators may press at the same time, but it only falls once.
      isSame: (guess, known) => guess.step === known.step,
      onChange,
    });
    this.#pickups = new EventLog<Pickup>({
      isSame: (guess, known) => guess.scrap === known.scrap,
      onChange,
    });
    this.#deliveries = new EventLog<Delivery>({ isSame, onChange });
    this.#catches = new EventLog<Loss>({ isSame, onChange });
    this.learn(news);
  }

  /** What the server says. Only adds something to what it said before. */
  learn(news: Omit<ScrapMagnetDetails, "seed" | "figureCount">): void {
    this.#drops.learn(news.drops);
    this.#pickups.learn(news.pickups);
    this.#deliveries.learn(news.deliveries);
    this.#catches.learn(news.catches);
  }

  /** A page can only be sure about its own figure, or about nobody with -1. */
  guessOnlyFor(own: number): void {
    this.#own = own;
  }

  get #logs() {
    return [this.#drops, this.#pickups, this.#deliveries, this.#catches];
  }

  /** Only for the server, for which nothing is a guess. */
  confirm(): void {
    for (const log of this.#logs) log.confirm();
  }

  get news(): Omit<ScrapMagnetDetails, "seed" | "figureCount"> {
    return {
      drops: this.#drops.known,
      pickups: this.#pickups.known,
      deliveries: this.#deliveries.known,
      catches: this.#catches.known,
    };
  }

  /** Some numbers in the rules depend on how many operators there are. */
  #pick<Item>([one, two]: readonly [Item, Item]): Item {
    return this.operatorCount === 1 ? one : two;
  }

  get reload(): number {
    return this.#pick(scrapMagnet.reload);
  }

  get magnetRadius(): number {
    return this.#pick(scrapMagnet.magnetRadii);
  }

  isOperator(position: number): boolean {
    return position < this.operatorCount;
  }

  stateAt(step: number): ScrapState {
    return this.#states.at(step);
  }

  /** The last time the magnet fell. */
  findLatestDrop(step: number): Drop | undefined {
    return this.#drops.all.findLast((drop) => drop.step <= step);
  }

  /** When somebody was fished for the last time. */
  findLatestCatch(position: number, step: number): Loss | undefined {
    return this.#catches.all.findLast(
      (loss) => loss.position === position && loss.step <= step,
    );
  }

  /** When somebody has thrown something into the press for the last time. */
  findLatestDeliveryOf(position: number, step: number): Delivery | undefined {
    return this.#deliveries.all.findLast(
      (loss) => loss.position === position && loss.step <= step,
    );
  }

  /** The same for one of the presses. */
  findLatestDeliveryTo(side: number, step: number): Delivery | undefined {
    return this.#deliveries.all.findLast(
      (delivery) => delivery.side === side && delivery.step <= step,
    );
  }

  countCatches(step: number): number {
    return this.#catches.all.filter((loss) => loss.step <= step).length;
  }

  /** How far to the right of its middle an operator stands on the magnet. */
  offsetOf(position: number): number {
    if (this.operatorCount === 1) return 0;
    return position === 0 ? -operatorDistance : operatorDistance;
  }

  /** One of them drives along the yard, the other one across. */
  findMagnet(pawns: readonly Pawn[]): { x: number; z: number; y: number } {
    const first = pawns[0];
    const second = pawns[this.operatorCount - 1];
    if (!first || !second) throw new Error("Nobody operates the crane");
    const y = first.y - scrapMagnet.plateHeight;
    return { x: first.x - this.offsetOf(0), y, z: second.z };
  }

  createPawns(): Pawn[] {
    const { startX, hoverHeight, plateHeight, yard } = scrapMagnet;
    const runnerCount = this.figureCount - this.operatorCount;
    return Array.from({ length: this.figureCount }, (_, position) => {
      if (this.isOperator(position)) {
        const pawn = createPawn(this.offsetOf(position), 0);
        return { ...pawn, y: round(hoverHeight + plateHeight) };
      }
      const place = position - this.operatorCount;
      // They take turns, so that both presses have somebody close by.
      const side = place % 2 === 0 ? -1 : 1;
      const share = (place + 0.5) / runnerCount - 0.5;
      const z = share * 2 * (yard.halfDepth - 0.4);
      return { ...createPawn(side * startX, z), facingX: -side, facingZ: 0 };
    });
  }

  /** Lets the ones steer the crane, and the others run. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    for (const log of this.#logs) log.forget(step);
    const { loads } = this.stateAt(step - 1);
    const isRunning = (pawn: Pawn, position: number) =>
      !this.isOperator(position) && pawn.staggerSteps === 0;
    const walked = movePawns(
      // Whoever flies is in nobody's way, and neither is the magnet.
      pawns.map((pawn, position) =>
        isRunning(pawn, position) ? pawn : { ...pawn, y: -1 },
      ),
      inputs.map((input, position) =>
        slowDown(input, loads[position]?.length ?? 0),
      ),
      arena,
    );
    const magnets = this.#moveMagnet(pawns, inputs, step);
    return pawns.map((pawn, position) => {
      const magnet = magnets[position];
      if (magnet) return magnet;
      const moved = walked[position];
      if (!moved || !isRunning(pawn, position)) return flyOff(pawn);
      return this.#judge(moved, position, step);
    });
  };

  #mayDecideFor(position: number): boolean {
    return position === (this.#own ?? position);
  }

  /** Returns the pawns of the operators. */
  #moveMagnet(
    pawns: readonly Pawn[],
    inputs: readonly Input[],
    step: number,
  ): Pawn[] {
    const operators = pawns.slice(0, this.operatorCount);
    const isAlone = this.operatorCount === 1;
    const { reload } = this;
    const { fall, hold, lift } = scrapMagnet;
    const coolDown = operators[0]?.shoveCoolDownSteps ?? 0;
    // Whoever hangs on it has to be up there before it drives on.
    const isDown = coolDown > reload - fall - hold - lift;
    const isPressed = operators.map((_, position) => {
      const input = inputs[position] ?? idle;
      return coolDown === 0 && (input.jump || input.shove);
    });
    const presser = isPressed.indexOf(true);
    const steered = operators.map((pawn, position) => {
      const input = inputs[position] ?? idle;
      const wish = {
        x: isAlone || position === 0 ? input.x : 0,
        z: isAlone || position === 1 ? input.z : 0,
      };
      return isDown
        ? { ...pawn, velocityX: 0, velocityZ: 0 }
        : drive(pawn, wish, this.offsetOf(position));
    });
    const { x, z } = this.findMagnet(steered);
    if (presser >= 0 && this.#mayDecideFor(presser)) {
      this.#drops.guess({ step, position: presser, x: round(x), z: round(z) });
    }
    const left = presser >= 0 ? reload : Math.max(0, coolDown - 1);
    const height =
      left === 0 ? scrapMagnet.hoverHeight : findMagnetHeight(reload - left);
    const y = round(height + scrapMagnet.plateHeight);
    // Everybody follows the other one, so that both stay together.
    return steered.map((pawn, position) => ({
      ...pawn,
      x: round(x + this.offsetOf(position)),
      y,
      z: round(z),
      shoveCoolDownSteps: left,
    }));
  }

  /** What happens to somebody who runs around, and what they do on the way. */
  #judge(pawn: Pawn, position: number, step: number): Pawn {
    const { scraps, loads, pressed } = this.stateAt(step - 1);
    const load = loads[position] ?? [];
    const mayDecide = this.#mayDecideFor(position);
    const drop = this.#drops.all.findLast(
      (one) => one.step + scrapMagnet.fall === step,
    );
    if (drop && load.length > 0) {
      const [wayX, wayZ] = [pawn.x - drop.x, pawn.z - drop.z];
      const reach = this.magnetRadius;
      if (wayX * wayX + wayZ * wayZ < reach * reach) {
        if (mayDecide) this.#catches.guess({ step, position });
        return hang(pawn, findRim(drop, reach, position));
      }
    }
    const { pressX, pressHalfDepth, mostCarried, grabDistance } = scrapMagnet;
    const isAtPress =
      Math.abs(pawn.x) + bodyRadius > pressX &&
      Math.abs(pawn.z) < pressHalfDepth;
    if (isAtPress && load.length > 0) {
      if (mayDecide && pressed < scrapMagnet.target) {
        this.#deliveries.guess({ step, position, side: Math.sign(pawn.x) });
      }
      return pawn;
    }
    if (load.length >= mostCarried || !mayDecide) return pawn;
    const scrap = scraps.find(
      ({ id, x, z, comesAt }) =>
        comesAt <= step &&
        // Two who come at the same time do not get the same piece.
        !this.#pickups.all.some((pickup) => pickup.scrap === id) &&
        (x - pawn.x) ** 2 + (z - pawn.z) ** 2 < grabDistance ** 2,
    );
    if (scrap) this.#pickups.guess({ step, position, scrap: scrap.id });
    return pawn;
  }

  #advance(before: ScrapState, step: number): ScrapState {
    const now = (event: GameEvent) => event.step === step;
    const pickups = this.#pickups.all.filter(now);
    const deliveries = this.#deliveries.all.filter(now);
    const catches = this.#catches.all.filter(now);
    const drop = this.#drops.all.find(
      (one) => one.step + scrapMagnet.fall === step,
    );
    const isQuiet =
      pickups.length + deliveries.length + catches.length === 0 && !drop;
    if (isQuiet) return before;
    let { scraps, pressed, count } = before;
    const loads = [...before.loads];
    for (const { position, scrap } of pickups) {
      const piece = scraps.find(({ id }) => id === scrap);
      if (!piece) continue;
      loads[position] = [...(loads[position] ?? []), piece.kind];
      const next = this.#place(count, step + scrapMagnet.refill);
      scraps = scraps.map((one) => (one === piece ? next : one));
      count++;
    }
    // A magnet does not care who the metal belongs to.
    for (const piece of drop ? this.listBelow(drop, before, step) : []) {
      const next = this.#place(count, step + scrapMagnet.refill);
      scraps = scraps.map((one) => (one === piece ? next : one));
      count++;
    }
    for (const { position } of deliveries) {
      pressed += scrapMagnet.worth[loads[position]?.length ?? 0] ?? 0;
      loads[position] = [];
    }
    for (const { position } of catches) loads[position] = [];
    return { scraps, loads, pressed, count };
  }

  /** What lies below the magnet when it is down. */
  listBelow(
    { x, z }: Drop,
    { scraps }: Pick<ScrapState, "scraps">,
    step: number,
  ): readonly Scrap[] {
    return scraps.filter(
      (scrap) =>
        scrap.comesAt <= step &&
        (scrap.x - x) ** 2 + (scrap.z - z) ** 2 < this.magnetRadius ** 2,
    );
  }

  /** Where a piece lies only depends on its number, so nobody has to tell. */
  #place(id: number, comesAt: number): Scrap {
    const random = createRandom(this.#seed + id * 7919);
    // The first numbers of similar seeds are similar, too.
    random();
    const { scrapX, yard } = scrapMagnet;
    const between = (low: number, high: number) =>
      round(low + random() * (high - low));
    return {
      id,
      kind: scrapKinds[id % scrapKinds.length] ?? "GEAR",
      x: between(-scrapX, scrapX),
      z: between(0.7 - yard.halfDepth, yard.halfDepth - 0.7),
      comesAt: Math.round(comesAt),
    };
  }
}

const arena: Arena = { ...scrapMagnet.yard, edge: "WALL" };

/** Metal is heavy, and there is nobody here to shove. */
function slowDown(input: Input, count: number): Input {
  const { pace } = scrapMagnet;
  const share = pace[Math.min(count, pace.length - 1) as 0] ?? 1;
  const length = Math.sqrt(input.x * input.x + input.z * input.z);
  const scale = length > 1 ? share / length : share;
  return { ...input, x: input.x * scale, z: input.z * scale, shove: false };
}

/** Heavy things need a moment to start, and one to stop. */
function drive(
  pawn: Pawn,
  { x, z }: { x: number; z: number },
  offset: number,
): Pawn {
  const { magnetSpeed, magnetAcceleration, crane } = scrapMagnet;
  const length = Math.max(1, Math.sqrt(x * x + z * z));
  const missingX = (x / length) * magnetSpeed - pawn.velocityX;
  const missingZ = (z / length) * magnetSpeed - pawn.velocityZ;
  const missing = Math.sqrt(missingX * missingX + missingZ * missingZ);
  const change = magnetAcceleration / stepsPerSecond;
  const share = missing > change ? change / missing : 1;
  const velocityX = pawn.velocityX + missingX * share;
  const velocityZ = pawn.velocityZ + missingZ * share;
  const limit = (value: number, most: number) =>
    Math.min(most, Math.max(-most, value));
  const middleX = pawn.x - offset + velocityX / stepsPerSecond;
  const middleZ = pawn.z + velocityZ / stepsPerSecond;
  return {
    ...pawn,
    x: limit(middleX, crane.halfWidth) + offset,
    z: limit(middleZ, crane.halfDepth),
    velocityX: round(velocityX),
    velocityZ: round(velocityZ),
  };
}

/** How high the magnet hangs so many steps after somebody has pressed. */
export function findMagnetHeight(steps: number): number {
  const { hoverHeight, lowestHeight, fall, hold, lift } = scrapMagnet;
  const depth = hoverHeight - lowestHeight;
  // At first, it only trembles. Then it comes down like a stone.
  if (steps < fall) return hoverHeight - depth * (steps / fall) ** 3;
  const rising = Math.min(1, Math.max(0, steps - fall - hold) / lift);
  return lowestHeight + depth * rising;
}

/** At the front edge, where everybody can see who it is. */
function findRim(
  { x, z }: Drop,
  reach: number,
  position: number,
): { x: number; z: number } {
  return { x: x + ((position % 3) - 1) * 0.75, z: z + reach - 0.35 };
}

/** Begins the way up. The rest follows from the steps that are left. */
function hang(pawn: Pawn, { x, z }: { x: number; z: number }): Pawn {
  const { hold, lift, flight, daze } = scrapMagnet;
  return {
    ...pawn,
    velocityX: round(((x - pawn.x) * stepsPerSecond) / hold),
    velocityY: 0,
    velocityZ: round(((z - pawn.z) * stepsPerSecond) / hold),
    staggerSteps: hold + lift + flight + daze,
    shoveCoolDownSteps: 0,
  };
}

/** Hangs, goes up, flies out of the yard and sits there for a moment. */
function flyOff(pawn: Pawn): Pawn {
  const { lift, flight, daze, hoverHeight, lowestHeight, startX } = scrapMagnet;
  const staggerSteps = pawn.staggerSteps - 1;
  const still = { velocityX: 0, velocityY: 0, velocityZ: 0 };
  if (staggerSteps < daze) return { ...pawn, ...still, y: 0, staggerSteps };
  if (staggerSteps >= daze + flight) {
    const isHeld = staggerSteps >= daze + flight + lift;
    const x = round(pawn.x + pawn.velocityX / stepsPerSecond);
    const z = round(pawn.z + pawn.velocityZ / stepsPerSecond);
    if (isHeld) return { ...pawn, x, z, staggerSteps };
    const depth = hoverHeight - lowestHeight;
    const y = round(pawn.y + depth / lift);
    if (staggerSteps > daze + flight) {
      return { ...pawn, ...still, y, staggerSteps };
    }
    // The magnet lets go with a swing, towards the end that is closer.
    const from = { x: pawn.x, y, z: pawn.z };
    const farthest = scrapMagnet.yard.halfDepth - bodyRadius;
    const landingZ = Math.min(farthest, Math.max(-farthest, pawn.z));
    const to = { x: pawn.x < 0 ? -startX : startX, y: 0, z: landingZ };
    const velocity = throwAt(from, to, flight, flightGravity);
    return { ...pawn, ...velocity, y, staggerSteps };
  }
  const velocityY = pawn.velocityY - flightGravity / stepsPerSecond;
  return {
    ...pawn,
    x: round(pawn.x + pawn.velocityX / stepsPerSecond),
    y: round(Math.max(0, pawn.y + velocityY / stepsPerSecond)),
    velocityY: round(velocityY),
    staggerSteps,
  };
}

const flightGravity = 26;

export function createScrapMagnetRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: ScrapMagnetDetails;
  readonly yard: Scrapyard;
} {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const nothing = { drops: [], pickups: [], deliveries: [], catches: [] };
  const yard = new Scrapyard({ seed, figureCount, ...nothing });
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const operators = everybody.filter((position) => yard.isOperator(position));
  const runners = everybody.filter((position) => !yard.isOperator(position));
  let latest = 0;
  const isPressFull = () => yard.stateAt(latest).pressed >= scrapMagnet.target;

  return {
    yard,
    pawns: yard.createPawns(),
    get details() {
      return { seed, figureCount, ...yard.news };
    },
    step(pawns, inputs, step) {
      latest = step;
      const moved = yard.move(pawns, inputs, step);
      yard.confirm();
      return moved;
    },
    get isOver() {
      return isPressFull() || latest >= scrapMagnet.gameSteps;
    },
    rank: () => (isPressFull() ? [runners, operators] : [operators, runners]),
  };
}
