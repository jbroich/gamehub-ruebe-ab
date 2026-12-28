import {
  createCrateChainRules,
  crateChain as numbers,
} from "../../../shared/minigames/crate-chain.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";

/** Which thing the star grabs too early, counted from the first one. */
const spoiledId = 2;
/** So much too early that nobody takes it for bad luck. */
const tooEarly = 11;
/** So long, everybody holds on to things. Not all of them are equally quick. */
const holdSteps = [8, 11, 9, 7, 10, 8] as const;
const length = 330;
/** So long, a caption stays at least. */
const readingSteps = 45;

/**
 * A chain that works: caught exactly, thrown on, and onto the truck. Then the
 * star presses too early once, and everybody sees what comes of it.
 */
export const crateChainDemo: Demo = {
  start(figureCount, own): DemoRound {
    const star = Math.max(0, own);
    return {
      ...createRound(figureCount, star),
      star,
      length,
      captions: findCaptions(figureCount, star),
    };
  },
};

function createRound(
  figureCount: number,
  star: number,
): Pick<DemoRound, "rules" | "steer"> & {
  readonly chains: ReturnType<typeof createCrateChainRules>["chains"];
} {
  // The rules draw nothing but the seed.
  const rules = createCrateChainRules({ figureCount, random: () => 0.62 });
  const { chains } = rules;

  function steer(position: number, step: number): Input {
    const { team, place } = chains.findPlace(position);
    const { hands, flights } = chains.stateAt(step - 1)[team];
    const holds = hands[place]?.holds;
    if (holds) {
      const { longestHold } = numbers.goods[holds.kind];
      const wait = Math.min(longestHold - 4, holdSteps[position] ?? 8);
      return { ...idle, jump: step >= Math.max(holds.since + wait, 0) };
    }
    const coming = flights.find(
      ({ to, caughtAt, lostAt }) =>
        to === place && caughtAt === undefined && lostAt === undefined,
    );
    if (!coming) return idle;
    const isSpoiled = position === star && coming.id === spoiledId;
    const at = coming.arrivesAt - (isSpoiled ? tooEarly : 0);
    return { ...idle, jump: step === at };
  }

  return {
    rules,
    chains,
    steer: (pawns: readonly Pawn[], step) =>
      pawns.map((_, position) => steer(position, step)),
  };
}

/** Plays it once in advance, because every place in the chain is different. */
function findCaptions(figureCount: number, star: number): DemoCaption[] {
  const { rules, chains, steer } = createRound(figureCount, star);
  const { team, place } = chains.findPlace(star);
  let { pawns } = rules;
  const seen = { catch: 0, truck: 0, miss: 0 };
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const { hands, loaded } = chains.stateAt(step)[team];
    const what = hands[place]?.latest?.what;
    if (what === "PERFECT") seen.catch ||= step;
    if (what === "MISS") seen.miss ||= step;
    if (loaded.length > 0) seen.truck ||= step;
  }
  const captions: DemoCaption[] = [
    { from: 0, text: "Drücken, genau wenn es ankommt" },
  ];
  const add = (from: number, text: string) => {
    const earliest = (captions.at(-1)?.from ?? 0) + readingSteps;
    captions.push({ from: Math.max(from, earliest), text });
  };
  add(seen.catch, "Noch mal drücken: weiterwerfen");
  add(seen.truck, "Alle exakt gefangen: zählt doppelt");
  add(seen.miss, "Zu früh gedrückt: Matsch!");
  return captions;
}
