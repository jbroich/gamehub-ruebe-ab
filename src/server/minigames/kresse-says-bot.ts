import {
  type Command,
  commands,
  type KresseSaysDetails,
  type Order,
} from "../../shared/minigames/kresse-says.ts";
import { idle, type Input } from "../../shared/movement.ts";
import { drawFrom } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** From the command to the key. There are four of them to choose from. */
  reaction: number;
  /** Nobody is equally awake all the time. */
  spread: number;
  /** How often it presses the wrong key, */
  clumsiness: number;
  /** obeys although nobody has shouted, */
  haste: number;
  /** cannot stand a shout after which nothing comes, */
  nerves: number;
  /** or looks somewhere else and comes far too late. */
  dreams: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 15,
    spread: 6,
    clumsiness: 0.13,
    haste: 0.3,
    nerves: 0.3,
    dreams: 0.08,
  },
  AVERAGE: {
    reaction: 13.2,
    spread: 5,
    clumsiness: 0.08,
    haste: 0.17,
    nerves: 0.17,
    dreams: 0.04,
  },
  STRONG: {
    reaction: 12.2,
    spread: 4.5,
    clumsiness: 0.05,
    haste: 0.1,
    nerves: 0.1,
    dreams: 0.02,
  },
};

const inputs: Readonly<Record<Command, Input>> = {
  LEFT: { ...idle, x: -1 },
  RIGHT: { ...idle, x: 1 },
  JUMP: { ...idle, z: -1 },
  DUCK: { ...idle, z: 1 },
};
/** So long, a key stays down. */
const pressSteps = 4;

/** Plays Kresse sagt. Knows nothing but what every page has been told. */
export function createKresseSaysBot(
  readDetails: () => KresseSaysDetails,
  { strength, random }: BotOptions,
): Autopilot {
  const { reaction, spread, clumsiness, haste, nerves, dreams } =
    weaknesses[strength];
  let known: Order | undefined;
  let press: { command: Command; at: number } | undefined;

  const drawDelay = () => reaction + spread * (random() + random() - 1);

  /** Whenever something new is to be seen, and only once for each. */
  function react(order: Order, before: Order | undefined): void {
    const isNew = order.from !== before?.from;
    if (isNew) {
      press = undefined;
      // A shout is enough for some, whatever comes after it.
      if (order.hasZack && random() < nerves * 0.35) {
        press = { command: drawFrom(random, commands), at: order.from + 26 };
      }
    }
    const { command, shownAt, hasZack } = order;
    if (!command || shownAt === undefined || before?.command) return;
    const isMoving = hasZack ? random() >= dreams : random() < haste;
    const wanted = random() < clumsiness ? drawFrom(random, commands) : command;
    press = isMoving
      ? { command: wanted, at: shownAt + drawDelay() }
      : undefined;
  }

  return (_, step) => {
    const order = readDetails().orders.at(-1);
    if (!order) return idle;
    if (order !== known) {
      const before = known?.from === order.from ? known : undefined;
      known = order;
      if (order.endsAt === undefined) react(order, before);
    }
    if (!press || step < press.at) return idle;
    if (step >= press.at + pressSteps) return idle;
    // Between two steps, like the key of a person.
    return { ...inputs[press.command], seenStep: press.at };
  };
}
