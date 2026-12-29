// Kresse sagt: she stands on her crate and gives orders. If "Zack!" is on her
// sign, everybody has to do at once what the arrow shows. If there is no word, or
// one that only looks like it, whoever moves at all is wrong.
//
// How a slow connection stays fair
//
// A command is shown in the step that a page has seen of the others, and every
// input says which one that was when the key went down, with fractions. So what
// counts is what was on the own screen, and how long it was already there. An
// order is only decided once everybody has seen the end of it.
//
// What a page can learn: the word and the command are only sent when they appear,
// both at once. Until then, every order looks like all the others, so nobody can
// make up their mind before.

import {
  createPawn,
  type Input,
  type MovePawns,
  type Pawn,
  round as roundNumber,
  stepsPerSecond,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Sight } from "./sight.ts";

/** Every number of the rules. Times are in steps, from the first to the last. */
export const kresseSays = {
  /** How many orders of each kind there are. */
  zackCount: 10,
  /** Without any word */
  plainCount: 3,
  /** With a word that is almost the right one */
  fakeCount: 6,
  /** Until she opens her mouth for the first time. */
  opening: 36,
  /** From an answer to the next order, with everything that falls on heads. */
  pause: { first: 32, last: 16 },
  /** From the moment she raises the sign until something is on it. */
  lead: { first: 22, last: 13 },
  /** By up to this share, it takes longer or shorter, so nobody can count. */
  leadSpread: 0.4,
  /** So long, everybody has time to obey. */
  window: { first: 38, last: 23 },
  /** Whoever moves this soon after she began meant something else. */
  grace: 5,
  /** For the last answer, before it is over. */
  farewell: 45,
  /** For whoever was right. */
  worth: 1,
  /** On top of that for whoever was the first one. */
  bonus: 1,
  /** For whoever was wrong or too late. Nobody has less than nothing. */
  penalty: 1,
  /** Between two figures, in meters. */
  distance: 1.42,
  /** Every other one stands so much closer to the audience. */
  stagger: 1.15,
} as const;

export const commands = ["LEFT", "RIGHT", "JUMP", "DUCK"] as const;
export type Command = (typeof commands)[number];

/** Only the first one counts. The others are there for whoever does not read. */
export const words = ["ZACK", "ZICK", "SACK", "ZANK", "HACK"] as const;
export type Word = (typeof words)[number];

/** One time that she opens her mouth. */
export interface Order {
  /** When she begins. */
  readonly from: number;
  /** What she shouts. Missing until it appears, and forever if she says none. */
  readonly word?: Word;
  /** Appears together with the word. */
  readonly command?: Command;
  /** When both appeared, */
  readonly shownAt?: number;
  /** and when everybody learned how it went. */
  readonly endsAt?: number;
}

export type Verdict =
  /** Has obeyed, and was the first one of all, or not. */
  | "FIRST"
  | "RIGHT"
  /** Has not moved, and that was right. */
  | "CALM"
  /** Has done something else, */
  | "WRONG"
  /** or nothing in time, */
  | "LATE"
  /** or has moved without having to. */
  | "FOOLED";

export interface KresseResult {
  readonly verdicts: readonly Verdict[];
  /** What everybody has from now on. */
  readonly scores: readonly number[];
}

export interface KresseSaysDetails {
  readonly figureCount: number;
  /** All of them so far, never the next one. */
  readonly orders: readonly Order[];
  /** Of all orders that are over, in the same sequence. */
  readonly results: readonly KresseResult[];
}

export const orderCount =
  kresseSays.zackCount + kresseSays.plainCount + kresseSays.fakeCount;

/** Only then, somebody has to obey. */
export function isMeant({ word }: { readonly word?: Word }): boolean {
  return word === "ZACK";
}

export function isMistake(verdict: Verdict | undefined): boolean {
  return verdict === "WRONG" || verdict === "LATE" || verdict === "FOOLED";
}

/** In two rows, so that six of them do not hide each other. */
export function createKressePawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) => {
    const { x, z } = findSpot(position, figureCount);
    return createPawn(x, z);
  });
}

export function findSpot(
  position: number,
  figureCount: number,
): { x: number; z: number } {
  const { distance, stagger } = kresseSays;
  return {
    x: roundNumber((position - (figureCount - 1) / 2) * distance),
    z: figureCount > 2 && position % 2 ? stagger : 0,
  };
}

/** The order that everybody sees in this step, until the next one begins. */
export function findOrder(
  orders: readonly Order[],
  step: number,
): Order | undefined {
  return orders.findLast(({ from }) => from <= step);
}

/** How long something takes at this order, because she gets faster. */
export function findPace(
  { first, last }: { readonly first: number; readonly last: number },
  number: number,
): number {
  const share = Math.min(1, number / (orderCount - 1));
  return Math.round(first + (last - first) * share);
}

// What somebody does follows from their pawn alone, so pages can run ahead of
// the server as in every other game. `hand.slot` is what they do, beginning with
// 1, and `pullSteps` for how long already.

/** So long, somebody is on the way and back. */
export const actionSteps = 13;
const reach = 0.62;
const height = 0.95;

const keyBits: Readonly<Record<Command, number>> = {
  LEFT: 1,
  RIGHT: 2,
  JUMP: 4,
  DUCK: 8,
};
/** Halfway down, a stick means it. */
const pressed = 0.5;

function readKeys({ x, z, jump, shove }: Input): number {
  // Whatever is pressed more counts, and both only if nobody can tell.
  const isAcross = Math.abs(x) >= pressed && Math.abs(x) >= Math.abs(z);
  const isAlong = Math.abs(z) >= pressed && Math.abs(z) >= Math.abs(x);
  let keys = 0;
  if (isAcross) keys |= x < 0 ? keyBits.LEFT : keyBits.RIGHT;
  if (isAlong) keys |= z < 0 ? keyBits.JUMP : keyBits.DUCK;
  // Shoving means nothing here, but whoever does it has not stood still.
  if (jump || shove) keys |= keyBits.JUMP;
  return keys;
}

/** What somebody does right now, and for how long already, from 1 on. */
export function readAction({
  hand,
  pullSteps = 0,
}: Pawn): { command: Command; steps: number } | undefined {
  const command = commands[(hand?.slot ?? 0) - 1];
  return command && pullSteps > 0 ? { command, steps: pullSteps } : undefined;
}

/** Everybody has their own spot and can only hop away from it for a moment. */
export function createKresseMove(figureCount: number): MovePawns {
  return (pawns, inputs) =>
    pawns.map((pawn, position) => {
      const input = inputs[position];
      const before = readAction(pawn);
      let held = pawn.hand?.heldKeys ?? 0;
      let next: Command | undefined;
      for (const one of input ? [...(input.missed ?? []), input] : []) {
        const keys = readKeys(one);
        const fresh = keys & ~held;
        // Only a new press counts, so holding a key is no answer to anything.
        next ??= commands.find((command) => fresh & keyBits[command]);
        held = keys;
      }
      const steps = before ? before.steps + 1 : 0;
      const isBusy = before !== undefined && steps <= actionSteps;
      const action = isBusy
        ? { command: before.command, steps }
        : next && { command: next, steps: 1 };
      return placePawn(pawn, findSpot(position, figureCount), action, held);
    });
}

function placePawn(
  pawn: Pawn,
  spot: { x: number; z: number },
  action: { command: Command; steps: number } | undefined,
  heldKeys: number,
): Pawn {
  const { command, steps = 0 } = action ?? {};
  const side = command === "LEFT" ? -1 : command === "RIGHT" ? 1 : 0;
  const x = roundNumber(spot.x + side * reach * findShare(steps));
  const y = command === "JUMP" ? roundNumber(height * findShare(steps)) : 0;
  const rest = steps >= actionSteps;
  return {
    ...createPawn(x, spot.z),
    y,
    velocityX: roundNumber((x - pawn.x) * stepsPerSecond),
    velocityY: rest ? 0 : roundNumber((y - pawn.y) * stepsPerSecond),
    ...(command === "DUCK" && !rest && { isDucking: true as const }),
    ...(command && { pullSteps: steps }),
    ...((command || heldKeys > 0) && {
      hand: { slot: command ? commands.indexOf(command) + 1 : 0, heldKeys },
    }),
  };
}

/** Away from the own spot quickly, and back again, from 0 over 1 to 0. */
function findShare(steps: number): number {
  const share = Math.min(1, steps / actionSteps);
  return 4 * share * (1 - share);
}

type Kind = "ZACK" | "PLAIN" | "FAKE";

/**
 * The first one means it and the second one has a wrong word, then everybody
 * knows both. After that, nobody can count on anything, but she never does the
 * same more than three times.
 */
function shuffleKinds(random: Random): Kind[] {
  const { zackCount, plainCount, fakeCount } = kresseSays;
  const rest: Kind[] = [
    ...Array<Kind>(zackCount - 1).fill("ZACK"),
    ...Array<Kind>(plainCount).fill("PLAIN"),
    ...Array<Kind>(fakeCount - 1).fill("FAKE"),
  ];
  for (;;) {
    for (let last = rest.length - 1; last > 0; last--) {
      const other = drawInteger(random, 0, last);
      [rest[last], rest[other]] = [rest[other] as Kind, rest[last] as Kind];
    }
    const all: Kind[] = ["ZACK", "FAKE", ...rest];
    const isBoring = all.some((kind, index) =>
      [1, 2, 3].every((more) => all[index + more] === kind),
    );
    if (!isBoring) return all;
  }
}

function findWord(kind: Kind | undefined, random: Random): Word | undefined {
  const [right, ...others] = words;
  if (kind === "PLAIN") return undefined;
  return kind === "ZACK" ? right : drawFrom(random, others);
}

/** What somebody has done first in this order, and when they saw it. */
interface Answer {
  readonly command: Command;
  readonly seenAt: number;
}

export function createKresseSaysRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: KresseSaysDetails } {
  const kinds = shuffleKinds(random);
  const sight = new Sight(figureCount);
  const move = createKresseMove(figureCount);
  const everybody = Array.from({ length: figureCount }, (_, at) => at);
  let orders: readonly Order[] = [];
  let results: readonly KresseResult[] = [];
  let answers = new Map<number, Answer>();
  /** Nobody but the server knows these before they are over. */
  let beginsAt: number = kresseSays.opening;
  let showsAt = Infinity;
  let closesAt = Infinity;
  let isOver = false;

  function begin(step: number): void {
    const number = orders.length;
    const lead = findPace(kresseSays.lead, number);
    const spread = Math.round(lead * kresseSays.leadSpread);
    showsAt = step + lead + drawInteger(random, -spread, spread);
    closesAt = showsAt + findPace(kresseSays.window, number);
    orders = [...orders, { from: step }];
    answers = new Map();
  }

  function finish(order: Order, step: number): void {
    const { command } = order;
    const isRight = (answer: Answer | undefined) =>
      answer?.command === command && (answer?.seenAt ?? 0) >= showsAt;
    const right = [...answers.values()].filter(isRight);
    const first = Math.min(...right.map(({ seenAt }) => seenAt));
    const verdicts = everybody.map((position): Verdict => {
      const answer = answers.get(position);
      if (!isMeant(order)) return answer ? "FOOLED" : "CALM";
      if (!answer) return "LATE";
      if (!isRight(answer)) return "WRONG";
      return answer.seenAt === first ? "FIRST" : "RIGHT";
    });
    const { worth, bonus, penalty } = kresseSays;
    const before = results.at(-1)?.scores;
    const scores = verdicts.map((verdict, position) => {
      const score = before?.[position] ?? 0;
      if (isMistake(verdict)) return Math.max(0, score - penalty);
      if (verdict === "CALM") return score;
      return score + worth + (verdict === "FIRST" ? bonus : 0);
    });
    results = [...results, { verdicts, scores }];
    orders = [...orders.slice(0, -1), { ...order, endsAt: step }];
    beginsAt =
      orders.length === orderCount
        ? Infinity
        : step + findPace(kresseSays.pause, orders.length);
  }

  return {
    pawns: createKressePawns(figureCount),
    get details() {
      return { figureCount, orders, results };
    },
    step(pawns, inputs, step) {
      const moved = move(pawns, inputs, step);
      sight.update(inputs, step);
      const latest = orders.at(-1);
      if (step >= beginsAt && (!latest || latest.endsAt !== undefined)) {
        begin(step);
        return moved;
      }
      if (!latest) return moved;
      if (latest.endsAt !== undefined) {
        const isLast = orders.length === orderCount;
        if (isLast && step >= latest.endsAt + kresseSays.farewell) {
          isOver = true;
        }
        return moved;
      }
      if (step === showsAt) {
        const command = drawFrom(random, commands);
        const word = findWord(kinds[orders.length - 1], random);
        const shown = { ...latest, ...(word && { word }), command };
        orders = [...orders.slice(0, -1), { ...shown, shownAt: step }];
      }
      moved.forEach((pawn, position) => {
        const action = readAction(pawn);
        if (action?.steps !== 1 || answers.has(position)) return;
        const seenAt = sight.of(position);
        const isAnswer =
          seenAt >= latest.from + kresseSays.grace && seenAt < closesAt;
        if (isAnswer)
          answers.set(position, { command: action.command, seenAt });
      });
      // Nobody has to wait if everybody has already done something.
      const isAnswered = answers.size === figureCount && step > showsAt + 3;
      const order = orders.at(-1);
      if (order && (isAnswered || sight.latest >= closesAt)) {
        finish(order, step);
      }
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank() {
      const scores = everybody.map((at) => results.at(-1)?.scores[at] ?? 0);
      return [...new Set(scores)]
        .toSorted((one, other) => other - one)
        .map((score) =>
          everybody.filter((position) => scores[position] === score),
        );
    },
  };
}
