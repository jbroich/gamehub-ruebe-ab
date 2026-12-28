import {
  createLastOrderRules,
  type Deed,
  findCrate,
  lastOrder,
  type LastOrderDetails,
  listMissing,
  type Place,
  planKitchen,
} from "../../../shared/minigames/last-order.ts";
import type { MinigameRules } from "../../../shared/minigames/rules.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

type Steer = (pawns: readonly Pawn[], step: number) => Input[];

/** Close enough to hit, and far enough away to see it. */
const shoveRange = 1.5;
/** Whoever has finished an order may enjoy it for so long. */
const epilogueSteps = 50;
const longestDemo = 430;
/** One caption for each of them, and enough time to read it. */
const scenes = ["TAKE", "STEAL", "DROP", "FINISH"] as const;
const shortestScene = 43;
const mostSeeds = 200;
/** So long, everybody can look at the slips first. */
const overtureSteps = 30;

/**
 * The star fetches the first thing from a crate and steals the second one from
 * the counter next to them. With the third one, somebody shoves them.
 */
export const lastOrderDemo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const key = `${figureCount}/${star}`;
    const story = known.get(key) ?? findStory(figureCount, star);
    known.set(key, story);
    const { seed, deeds } = story;
    const stepOf = (what: Deed["what"]) => findStep(deeds, what);
    const rules = openKitchen(figureCount, seed);
    return {
      rules,
      star,
      steer: createScript(rules, star),
      length: Math.min(longestDemo, stepOf("FINISH") + epilogueSteps),
      captions: [
        { from: 0, text: "Dein Zettel liegt auf deinem Tresen" },
        { from: stepOf("TAKE"), text: "Eine Zutat holen, eine abliefern" },
        {
          // It takes a while, and that is what everybody has to know.
          from: Math.max(0, stepOf("STEAL") - lastOrder.stealSteps),
          text: "Oder nebenan klauen, das dauert kurz",
        },
        { from: stepOf("DROP"), text: "Geschubst! Schnell wieder aufheben" },
        {
          from: stepOf("FINISH"),
          text: "Alles da: ein Punkt, und der nächste Zettel",
        },
      ].filter(({ from }) => from < longestDemo),
    };
  },
};

interface Story {
  readonly seed: number;
  readonly deeds: readonly Deed[];
}

/** It begins again and again, and searching once is enough. */
const known = new Map<string, Story>();

function openKitchen(figureCount: number, seed: number) {
  return createLastOrderRules({ figureCount, random: createRandom(seed) });
}

function findStep(deeds: readonly Deed[], what: Deed["what"]): number {
  return deeds.find((deed) => deed.what === what)?.step ?? longestDemo;
}

/**
 * Orders are random, so not everything works out in every kitchen. This tries
 * them until there is one in which every caption has its scene.
 */
function findStory(figureCount: number, star: number): Story {
  for (let seed = 1; ; seed++) {
    const rules = openKitchen(figureCount, seed);
    const isPossible = countShared(rules.details, star) === 1;
    if (!isPossible && seed < mostSeeds) continue;
    const { deeds, hasShoved } = rehearse(rules, star);
    const steps = scenes.map((what) => findStep(deeds, what));
    const isClear = steps.every(
      (step, scene) => step - (steps[scene - 1] ?? 0) >= shortestScene,
    );
    const isDone = findStep(deeds, "FINISH") + epilogueSteps < longestDemo;
    if ((isClear && isDone && hasShoved) || seed >= mostSeeds)
      return { seed, deeds };
  }
}

/** What the star is going to do, and when. */
function rehearse(
  rules: MinigameRules & { readonly details: LastOrderDetails },
  star: number,
): { deeds: readonly Deed[]; hasShoved: boolean } {
  const steer = createScript(rules, star);
  const deeds: Deed[] = [];
  let hasShoved = false;
  let { pawns } = rules;
  for (let step = 1; step <= longestDemo; step++) {
    const inputs = steer(pawns, step);
    hasShoved ||= inputs[star]?.shove === true;
    pawns = rules.step(pawns, inputs, step);
    const news = rules.details.deeds.filter(
      (deed) => deed.by === star && deed.step === step,
    );
    deeds.push(...news);
    if (news.some(({ what }) => what === "FINISH")) break;
  }
  return { deeds, hasShoved };
}

/** The one next to the star is the one they steal from. */
function findNeighbor(figureCount: number, star: number): number {
  return star + 1 < figureCount ? star + 1 : star - 1;
}

/** How much both need. Without anything, there would be nothing to steal. */
function countShared({ orders }: LastOrderDetails, star: number): number {
  const neighbor = findNeighbor(orders.length, star);
  return (orders[star] ?? []).filter((kind) => orders[neighbor]?.includes(kind))
    .length;
}

export function createScript(rules: MinigameRules, star: number): Steer {
  const read = () => rules.details as LastOrderDetails;
  const { figureCount, orders } = read();
  const kitchen = planKitchen(figureCount);
  const neighbor = findNeighbor(figureCount, star);
  const shared = (orders[star] ?? []).find((kind) =>
    orders[neighbor]?.includes(kind),
  );
  // Somebody else, if there is anybody else.
  const bully =
    [...kitchen.counters.keys()].find(
      (position) => position !== star && position !== neighbor,
    ) ?? neighbor;
  let hasShoved = false;
  let hasShovedBack = false;

  function findGoal(position: number, me: Pawn): Place {
    const details = read();
    const { halfWidth, halfDepth, counters, crates } = kitchen;
    const front = halfDepth - bodyRadius;
    const home = { x: counters[position]?.x ?? 0, z: front };
    if ((details.carried[position] ?? null) !== null) return home;
    const missing = listMissing(details, position);
    const lost = details.loose.find(({ kind }) => missing.includes(kind));
    if (position === star && lost) return lost;
    const served = details.served[position]?.length ?? 0;
    // Nobody but the star may take what they are about to steal.
    if (position === star && served === 1) {
      return { x: counters[neighbor]?.x ?? 0, z: front };
    }
    const wanted = missing.filter((kind) =>
      position === neighbor && served === 0
        ? kind === shared
        : position !== star || kind !== shared,
    );
    const [best] = (wanted.length > 0 ? wanted : missing)
      .flatMap((kind) => crates[kind] ?? [])
      .map(({ x, z }) => ({
        x: Math.max(
          bodyRadius - halfWidth,
          Math.min(halfWidth - bodyRadius, x),
        ),
        z: Math.max(bodyRadius - halfDepth, z),
      }))
      .toSorted((one, other) => wayTo(me, one) - wayTo(me, other));
    return best ?? home;
  }

  return (pawns, step) =>
    pawns.map((me, position) => {
      const victim = pawns[star];
      const details = read();
      const isLoaded = (details.carried[star] ?? null) !== null;
      const isLast = isLoaded && details.served[star]?.length === 2;
      if (position === bully && victim && isLast && !hasShoved) {
        // Not right at the crate, or nobody would see what falls down.
        const isOnTheWay = findCrate(kitchen, victim) === undefined;
        const isClose = wayTo(me, victim) < shoveRange;
        hasShoved = isOnTheWay && isClose;
        return { ...walkTo(me, victim, 1.1), shove: hasShoved };
      }
      const rival = pawns[bully];
      const isAngry = hasShoved && !hasShovedBack && me.staggerSteps === 0;
      if (position === star && isAngry && rival) {
        // An eye for an eye, and only then the thing on the floor.
        hasShovedBack = wayTo(me, rival) < shoveRange + 0.2;
        return { ...walkTo(me, rival, 0.5), shove: hasShovedBack };
      }
      if (step < overtureSteps + (position === star ? 0 : position * 4)) {
        return idle;
      }
      return walkTo(me, findGoal(position, me), 0.15);
    });
}

function wayTo(from: Place, to: Place): number {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

/** With nothing but the eight directions that keys know. */
function walkTo(from: Pawn, goal: Place, close: number): Input {
  const way = wayTo(from, goal);
  if (way < close) return idle;
  return {
    ...idle,
    x: Math.round((goal.x - from.x) / way) + 0,
    z: Math.round((goal.z - from.z) / way) + 0,
  };
}
