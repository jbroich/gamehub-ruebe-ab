import type { Chains } from "../../shared/minigames/crate-chain.ts";
import { idle } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** It catches up to this much too early or too late. */
  catchError: number;
  /** So long after a catch, it throws the thing on, */
  hesitation: number;
  /** and up to this much longer. */
  mood: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { catchError: 6, hesitation: 9, mood: 10 },
  AVERAGE: { catchError: 5, hesitation: 7, mood: 8 },
  STRONG: { catchError: 3.8, hesitation: 5, mood: 7 },
};

/** Plays Kistenkette with nothing but the one key a player has. */
export function createCrateChainBot(
  chains: Chains,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { catchError, hesitation, mood } = weaknesses[strength];
  const { team, place } = chains.findPlace(position);
  /** What it has made up its mind about, and when it presses the key. */
  let plan = { about: "", at: Infinity };

  function decide(about: string, at: number): void {
    if (plan.about !== about) plan = { about, at };
  }

  return (pawns, step) => {
    const chain = chains.stateAt(step - 1)[team];
    const own = chain.hands[place];
    const me = pawns[position];
    if (!own || !me) return idle;
    if (own.holds) {
      const { id, readyAt } = own.holds;
      // Even a bot knows that a fish does not wait.
      const share = own.holds.kind === "FISH" ? 0.8 : 1;
      const wait = share * (hesitation + mood * random());
      // Whoever comes next still has their hands full.
      const isNextBusy =
        chain.hands[place + 1]?.holds !== undefined &&
        own.holds.kind !== "FISH";
      decide(`throw ${id}`, Math.max(readyAt, step + wait));
      if (isNextBusy) return idle;
    } else {
      const coming = chain.flights.find(
        ({ to, caughtAt, lostAt }) =>
          to === place && caughtAt === undefined && lostAt === undefined,
      );
      if (!coming) return idle;
      const error = catchError * (random() + random() - 1);
      decide(`catch ${coming.id}`, coming.arrivesAt + error);
    }
    const isDue = step >= plan.at && me.shoveCoolDownSteps === 0;
    if (!isDue) return idle;
    plan = { ...plan, at: Infinity };
    return { ...idle, jump: true };
  };
}
