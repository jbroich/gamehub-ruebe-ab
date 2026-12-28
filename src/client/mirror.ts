import {
  unpackPawn,
  type ClientMessage,
  type Snapshot,
} from "../shared/messages.ts";
import {
  bodyRadius,
  round,
  stepMs,
  type MovePawns,
  type Pawn,
} from "../shared/movement.ts";
import type { KeyInput } from "./keyboard.ts";
import { Delays, Pace } from "./pace.ts";
import { Playback } from "./playback.ts";
import { Prediction, type GuessInput } from "./prediction.ts";

/** A guess that counts until the server says when the first input arrived. */
const firstLead = 5;
/** Inputs have to arrive before their step begins, with a little to spare. */
const spareSteps = 1.5;
/** After so many steps without news, the server has long stopped the pawn. */
const longestPrediction = 45;
/** After a break, nobody needs the inputs from in between. */
const longestCatchUp = 5;
/** Keys are read once for every step, so no press waits longer than that. */
const longestWait = 2;
/** Longer than any input is underway. */
const rememberedInputs = 100;

/**
 * Shows the pawns of a room in the browser and sends what the player does. Knows
 * neither the page nor its clock, both are passed in.
 */
export class RoomMirror {
  readonly #own: number;
  readonly #send: (message: ClientMessage) => void;
  readonly #prediction: Prediction;
  readonly #playback = new Playback();
  readonly #pace = new Pace();
  /** How many steps lie between this page sending an input and its arrival. */
  readonly #delays = new Delays();
  #sent: { step: number; at: number }[] = [];
  #latest: { step: number; receivedAt: number } | undefined;
  #now = 0;

  constructor(options: {
    /** The position of the own pawn, or -1 for whoever only watches. */
    own: number;
    /** The same function as in the room of the server. */
    move: MovePawns;
    /** For games with vehicles, see `Prediction`. */
    guessInput?: GuessInput;
    send: (message: ClientMessage) => void;
  }) {
    this.#own = options.own;
    this.#send = options.send;
    const { own, move, guessInput } = options;
    this.#prediction = new Prediction(own, move, guessInput);
  }

  /** Returns by how many meters the own pawn was predicted wrongly. */
  receive(snapshot: Snapshot, now: number): number {
    const { step, arrival } = snapshot;
    const pawns = snapshot.pawns.map(unpackPawn);
    this.#latest = { step, receivedAt: now };
    this.#playback.receive(step, pawns, now);
    const sent = this.#sent.find((input) => input.step === arrival?.input);
    if (arrival && sent) {
      const isFirst = this.#delays.longest === undefined;
      this.#delays.add(arrival.step - sent.at / stepMs);
      // At the beginning, nobody notices a jump.
      if (isFirst) this.#pace.jumpTo(this.#goalAt(now, this.#latest));
    }
    return this.#prediction.correct(step, pawns, this.#progress);
  }

  /** Has to be called for every frame. Reads the keys once for every step. */
  advance(now: number, readInput: () => KeyInput): void {
    if (!this.#latest) return;
    this.#playback.advance(now);
    this.#prediction.settle(now - this.#now);
    this.#now = now;
    this.#pace.advance(now, this.#goalAt(now, this.#latest));
    const due = Math.floor(this.#pace.step);
    if (due - this.#latest.step > longestPrediction) return;
    const next = Math.max(this.#prediction.step, due - longestCatchUp) + 1;
    for (let step = next; step <= due; step++) this.#run(step, readInput());
  }

  /** What is visible right now. The pawns are in the order of the room. */
  show(): Pawn[] {
    const everybody = this.#prediction.showAll(this.#progress);
    if (everybody) return everybody;
    const pawns = this.#playback.show();
    const own = this.#prediction.show(this.#progress);
    if (!own) return pawns;
    return pawns.map((pawn, index) =>
      index === this.#own ? own : makeWay(pawn, own),
    );
  }

  /**
   * To which steps the visible pawns belong, with fractions. Whatever follows
   * from the number of the step has to be drawn for the same one.
   */
  get visibleSteps(): { own: number; others: number } {
    const others = this.#playback.step;
    const own = Math.max(0, this.#prediction.step - 1 + this.#progress);
    return { own: this.#own < 0 ? others : own, others };
  }

  #run(step: number, { pressedAt = this.#now, ...input }: KeyInput): void {
    const { x, z, jump, shove } = input;
    const waited = Math.min(longestWait, (this.#now - pressedAt) / stepMs);
    const visible = this.#playback.step - Math.max(0, waited);
    const seenStep = round(Math.max(0, visible));
    this.#send({ type: "INPUT", step, seenStep, x, z, jump, shove });
    this.#sent = [...this.#sent, { step, at: this.#now }];
    this.#sent = this.#sent.slice(-rememberedInputs);
    this.#prediction.predict(step, input);
  }

  /** How much of the last predicted step is visible. */
  get #progress(): number {
    return Math.min(1, Math.max(0, this.#pace.step - this.#prediction.step));
  }

  /** Which step should begin now, so that its input arrives in time. */
  #goalAt(now: number, latest: { step: number; receivedAt: number }): number {
    const delay = this.#delays.longest;
    return delay === undefined
      ? latest.step + (now - latest.receivedAt) / stepMs + firstLead
      : now / stepMs + delay + spareSteps;
  }
}

/**
 * The others are shown in the past, the own pawn is not. Whoever gets pushed
 * would therefore overlap with the own pawn for a moment. Moving them all the
 * way out would let them jump from one side to the other, so this is gradual.
 */
function makeWay(pawn: Pawn, own: Pawn): Pawn {
  // Whoever fell off is in nobody's way.
  if (pawn.y < -bodyRadius || own.y < -bodyRadius) return pawn;
  const x = pawn.x - own.x;
  const z = pawn.z - own.z;
  const distance = Math.hypot(x, z) / (2 * bodyRadius);
  if (distance >= 1) return pawn;
  const scale = 2 - distance;
  return { ...pawn, x: own.x + x * scale, z: own.z + z * scale };
}
