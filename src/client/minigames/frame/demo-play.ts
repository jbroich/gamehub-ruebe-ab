import type { MinigameRules } from "../../../shared/minigames/rules.ts";
import {
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { blendPawns } from "../../playback.ts";
import type { Demo, DemoRound, Minigame, MinigameRound } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { Feedback } from "./feedback.ts";
import { Glance, type Play } from "./play.ts";

/** What somebody can press, whichever key they use for it. */
export type Press = "UP" | "DOWN" | "LEFT" | "RIGHT" | "JUMP" | "SHOVE";

/**
 * A press of a single step is over before anybody has looked down at the key. A
 * direction is usually held, and must not seem to go on after the figure stops.
 */
const lingeringSteps = { direction: 3, action: 9 } as const;
/** If the page was busy for longer, the example goes on where it was. */
const longestFrameSeconds = 0.1;

/**
 * An example of a minigame that plays on its own, from its beginning to its end.
 * Has nothing to do with the server or with the round that follows.
 */
export class DemoPlay implements Play {
  readonly round: MinigameRound;
  /** Whoever shows how it is done, so everything follows them. */
  readonly own: number;
  readonly feedback: Feedback;
  readonly #example: DemoRound;
  readonly #listeners = new Set<() => void>();
  readonly #glance: Glance;
  /** Before and after the latest step. */
  #before: readonly Pawn[];
  #after: readonly Pawn[];
  #played = 0;
  /** In steps, with fractions. */
  #time = 0;
  /** In which step somebody won, if it goes that far. */
  #wonAt = Infinity;
  #moment: Moment;
  /** Until which step each of them is shown as pressed. */
  readonly #pressedUntil = new Map<Press, number>();

  /** @param own The position of the player who watches this, or -1. */
  constructor(
    { start }: Pick<Minigame, "start">,
    demo: Demo,
    figureCount: number,
    own: number,
  ) {
    this.#example = demo.start(figureCount, own);
    const { rules, star } = this.#example;
    this.own = star;
    this.round = start(
      rules.details,
      figureCount,
      rules.privateDetailsFor?.(star),
    );
    this.round.join?.(star);
    this.feedback = new Feedback({ round: this.round, own: star, figureCount });
    this.#before = this.#after = rules.pawns;
    this.#moment = this.#findMoment();
    this.#glance = new Glance(this.#moment);
  }

  get moment(): Moment {
    return this.#moment;
  }

  get glance(): Moment {
    return this.#glance.moment;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Whether it is time to begin again. */
  get isOver(): boolean {
    return this.#time >= this.#example.length;
  }

  /** What has to be read right now. */
  get caption(): string {
    const { captions } = this.#example;
    return captions.findLast(({ from }) => from <= this.#time)?.text ?? "";
  }

  /** Whether the star holds this key, or has done so a moment ago. */
  isPressed(press: Press): boolean {
    return this.#time < (this.#pressedUntil.get(press) ?? 0);
  }

  /** Lets time pass. Has to be called for every frame. */
  advance(seconds: number): void {
    const passed = Math.min(seconds, longestFrameSeconds) * stepsPerSecond;
    this.#time = Math.min(this.#example.length, this.#time + passed);
    while (this.#played < this.#time) this.#playStep();
    this.#moment = this.#findMoment();
    // Its clock stands still during a break, like everything else in it.
    const now = (this.#time * 1000) / stepsPerSecond;
    this.#glance.follow(this.#moment, now);
    this.feedback.update(this.#moment, now);
    for (const listener of this.#listeners) listener();
  }

  #playStep(): void {
    const { rules, steer } = this.#example;
    const step = ++this.#played;
    // Like in the game, everybody only stands around once it is over.
    const inputs = rules.isOver ? [] : steer(this.#after, step);
    this.#before = this.#after;
    this.#after = rules.step(this.#after, inputs, step);
    this.round.update(rules.details, rules.privateDetailsFor?.(this.own));
    if (rules.isOver) this.#wonAt = Math.min(this.#wonAt, step);
    for (const press of listPresses(inputs[this.own])) {
      const isAction = press === "JUMP" || press === "SHOVE";
      const lingering = lingeringSteps[isAction ? "action" : "direction"];
      this.#pressedUntil.set(press, step + lingering);
    }
  }

  #findMoment(): Moment {
    const time = this.#time;
    const progress = 1 - (this.#played - time);
    const blended = this.#after.map((pawn, position) =>
      blendPawns(this.#before[position] ?? pawn, pawn, progress),
    );
    const isWon = time >= this.#wonAt;
    return {
      phase: isWon ? "RANKING" : "PLAYING",
      startsIn: 0,
      step: time,
      seenStep: time,
      pawns: this.round.arrange?.(blended) ?? blended,
      winners: isWon ? findWinners(this.#example.rules) : [],
    };
  }
}

function findWinners(rules: MinigameRules): readonly number[] {
  return rules.rank()[0] ?? [];
}

/** Which keys lead to this input. */
export function listPresses(input: Input | undefined): Press[] {
  if (!input) return [];
  const { x, z, jump, shove } = input;
  const presses: [Press, boolean][] = [
    ["UP", z < 0],
    ["DOWN", z > 0],
    ["LEFT", x < 0],
    ["RIGHT", x > 0],
    ["JUMP", jump],
    ["SHOVE", shove],
  ];
  return presses.flatMap(([press, isDown]) => (isDown ? [press] : []));
}
