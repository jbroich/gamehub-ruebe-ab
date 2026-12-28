import {
  packPawn,
  type InputMessage,
  type Snapshot,
} from "../shared/messages.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../shared/movement.ts";
import { Eyesight } from "./eyesight.ts";

/** Every second step, so 15 times per second. */
const stepsPerSnapshot = 2;
/** Pages have no reason to be further ahead, not even on a slow connection. */
const furthestAhead = 30;
/**
 * A late input is most likely the same as the one before. After a third of a
 * second without any, the pawn stands still.
 */
const longestRepeat = 10;
/**
 * How far back a page may have seen the others. More would help players with a
 * slow connection, but shove others long after they got away.
 */
const longestLookBack = 15;
/** If the whole process was stopped, the room does not make up for all of it. */
const longestCatchUp = 30;

/** Decides what a pawn does in the next step, instead of its player. */
export type Autopilot = (pawns: readonly Pawn[], step: number) => Input;

/**
 * Moves the pawns of a minigame in fixed steps, by nothing but the inputs of the
 * players. Knows neither the rules of the game nor the network.
 */
export class Room {
  readonly #move: MovePawns;
  /** For every player, the page that was opened last comes last. */
  readonly #controls: Map<string, Controls[]>;
  /** By the position of the pawn. */
  readonly #autopilots = new Map<number, Autopilot>();
  /** The latest steps, the current one comes last. */
  #history: (readonly Pawn[])[];
  #step = 0;
  /** When step 0 was over. */
  #startedAt: number;

  constructor(options: {
    /** In the order of the pawns. */
    playerIds: readonly string[];
    pawns: readonly Pawn[];
    move: MovePawns;
    now: number;
  }) {
    this.#controls = new Map(options.playerIds.map((id) => [id, []]));
    this.#history = [options.pawns];
    this.#move = options.move;
    this.#startedAt = options.now;
  }

  get pawns(): readonly Pawn[] {
    return this.#history.at(-1) ?? [];
  }

  /** The number of the last step that is over. */
  get step(): number {
    return this.#step;
  }

  /**
   * Gives a page control over the pawn of its player. The page opened last has
   * it, because the one before a reload may still look open.
   */
  open(playerId: string): Controls {
    const pages = this.#controls.get(playerId);
    if (!pages) throw new Error(`${playerId} does not take part`);
    const controls = new Controls(this, () => {
      const position = pages.indexOf(controls);
      if (position >= 0) pages.splice(position, 1);
    });
    pages.push(controls);
    return controls;
  }

  /** Lets a bot steer a pawn. Without one, its player has control again. */
  setAutopilot(pawn: number, autopilot: Autopilot | undefined): void {
    if (autopilot) this.#autopilots.set(pawn, autopilot);
    else this.#autopilots.delete(pawn);
  }

  /** Runs all steps that are due. Has to be called more often than they are. */
  advance(now: number): void {
    const seconds = (now - this.#startedAt) / 1000;
    const due = Math.floor(seconds * stepsPerSecond) - this.#step;
    const skipped = Math.max(0, due - longestCatchUp);
    this.#startedAt += (skipped * 1000) / stepsPerSecond;
    for (let count = skipped; count < due; count++) this.#runStep();
  }

  #runStep(): void {
    const step = this.#step + 1;
    const inputs = [...this.#controls.values()].map((pages, pawn) => {
      // The others keep up, too, in case the newest page is closed again. The
      // same goes for all of them while a bot steers.
      const wishes = pages.map((page) => page.takeInput(step));
      const autopilot = this.#autopilots.get(pawn);
      if (autopilot) return autopilot(this.pawns, step);
      const wish = wishes.at(-1);
      if (!wish) return idle;
      return { ...wish, seenPawns: this.#pawnsAt(wish.seenStep) };
    });
    const pawns = this.#move(this.pawns, inputs, step);
    this.#history = [...this.#history, pawns].slice(-longestLookBack);
    this.#step = step;
  }

  #pawnsAt(step: number): readonly Pawn[] {
    const oldest = this.#step - this.#history.length + 1;
    const position = Math.max(0, Math.round(step) - oldest);
    return this.#history[position] ?? this.pawns;
  }
}

type Wish = Omit<InputMessage, "type">;

/** What one page does in a room. */
export class Controls {
  readonly room: Room;
  readonly close: () => void;
  readonly #eyesight = new Eyesight();
  /** Inputs that were not used yet, in the order of their steps. */
  #waiting: Wish[] = [];
  /** The one that is repeated while the next one is late. */
  #latest: Wish = { step: 0, seenStep: 0, ...idle };
  /** Up to which step the page already decided. */
  #newestStep = 0;
  #arrival: Snapshot["arrival"];
  #sentStep = -stepsPerSnapshot;

  constructor(room: Room, close: () => void) {
    this.room = room;
    this.close = close;
  }

  /** @param roundTrip See `Eyesight`. */
  receive(wish: Wish, roundTrip?: number): void {
    const { step } = wish;
    // Whoever changes their mind about a step is too late.
    if (step <= this.#newestStep) return;
    const spare = step - this.room.step;
    if (!this.#arrival || spare < this.#arrival.input - this.#arrival.step) {
      this.#arrival = { input: step, step: this.room.step };
    }
    if (spare > furthestAhead) return;
    this.#newestStep = step;
    const { step: present } = this.room;
    const seenStep = this.#eyesight.judge(wish.seenStep, present, roundTrip);
    this.#waiting.push({ ...wish, seenStep });
  }

  /** Every input counts for one step, no matter how fast the page sends them. */
  takeInput(step: number): (Wish & Pick<Input, "missed">) | undefined {
    const due = this.#waiting.filter((wish) => wish.step <= step);
    this.#waiting = this.#waiting.slice(due.length);
    const before = this.#latest;
    this.#latest = due.at(-1) ?? before;
    const isRecent = (wish: Wish) => step - wish.step <= longestRepeat;
    if (!isRecent(this.#latest)) return undefined;
    // More than one is due if some are late. Then only the last one counts, but
    // a short press must not be lost.
    const recent = due.length > 0 ? due.filter(isRecent) : [this.#latest];
    // What was visible when the key went down, and not only when it was late.
    const press = recent.find((wish) => wish.jump || wish.shove);
    const missed = recent.slice(0, -1);
    // Whoever just let go of the key does not want to shove once more.
    const hasPressedShove = recent.some(
      (wish, index) => wish.shove && !(recent[index - 1] ?? before).shove,
    );
    return {
      ...this.#latest,
      seenStep: press?.seenStep ?? this.#latest.seenStep,
      jump: recent.some((wish) => wish.jump),
      shove: this.#latest.shove || hasPressedShove,
      ...(missed.length > 0 && { missed }),
    };
  }

  /** Returns nothing if the page already knows a recent one. */
  takeSnapshot(): Snapshot | undefined {
    const { step, pawns } = this.room;
    if (step - this.#sentStep < stepsPerSnapshot) return undefined;
    this.#sentStep = step;
    const arrival = this.#arrival;
    this.#arrival = undefined;
    return {
      type: "SNAPSHOT",
      step,
      pawns: pawns.map(packPawn),
      ...(arrival && { arrival }),
    };
  }
}
