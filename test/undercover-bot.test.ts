import { expect, test } from "vitest";
import { observeFrom } from "../src/server/minigames/observation.ts";
import { createUndercoverBot } from "../src/server/minigames/undercover-bot.ts";
import { undercover } from "../src/server/minigames/undercover.ts";
import { findDirection, Stroller } from "../src/shared/minigames/stroller.ts";
import {
  createGround,
  createUndercoverRules,
  findBusyBodies,
  findPrey,
  type UndercoverRules,
} from "../src/shared/minigames/undercover.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  playCrowd,
} from "./crowd.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

const average = (count: number) =>
  Array.from({ length: count }, () => "AVERAGE" as const);

/** Somebody sees what happens so many steps later. That is 0.3 seconds. */
const reaction = 9;

/**
 * Walks around like the others, stops when they do, but sometimes forgets it, and
 * goes after somebody who has walked while everybody stood still, or who was the
 * only one close to a victim. Only knows what the page shows.
 */
function createPerson(position: number, seed: number): Trick {
  return (rules) => {
    const observe = observeFrom(rules as UndercoverRules, position);
    const random = createRandom(31 * seed + position);
    const { figureCount } = observe().details;
    const cover = new Stroller(random, createGround(figureCount));
    const memory: (readonly Pawn[])[] = [];
    let [since, lookFrom, stopsAt, strikesAt] = [0, -1, 0, Infinity];
    let target: number | undefined;
    let blowCount = 0;
    return (pawns, step) => {
      const { details, privateDetails: secret } = observe();
      const crowd = pawns.slice(figureCount);
      memory.push(crowd);
      if (memory.length > reaction) memory.shift();
      const { body } = secret;
      const busy = findBusyBodies(details, step);
      const isNew = secret.since !== since;
      if (isNew || (target !== undefined && busy.has(target))) {
        since = secret.since;
        target = undefined;
      }
      const look = details.looks.at(-1);
      if (look && look.from !== lookFrom) {
        lookFrom = look.from;
        stopsAt = look.from + reaction + 8 * random();
        if (random() < 0.2) stopsAt += 24;
      }
      const isLookedAt = look !== undefined && step < look.until + 4;
      const isTelling = look !== undefined && step > look.from + 27 + reaction;
      if (isLookedAt && isTelling && target === undefined && random() < 0.1) {
        const walkers = (memory[0] ?? []).flatMap((pawn, index) => {
          const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
          return speed > 1.2 && index !== body ? [index] : [];
        });
        target = walkers[Math.floor(random() * walkers.length)];
      }
      const blow = details.blows.at(-1);
      if (blow && details.blows.length > blowCount) {
        blowCount = details.blows.length;
        const found = crowd[blow.body];
        const close = crowd.flatMap((pawn, index) => {
          const isOther = index !== body && index !== blow.body;
          if (!found || !isOther) return [];
          const far = Math.hypot(pawn.x - found.x, pawn.z - found.z);
          return far < 1.9 ? [index] : [];
        });
        const isClear = blow.victim !== undefined && close.length === 1;
        if (isClear && blow.by !== position) target ??= close[0];
      }
      const [me, place] = [crowd[body], crowd[target ?? -1]];
      const isStanding = isLookedAt && step >= stopsAt;
      const way =
        me && place
          ? findDirection(me, {
              x: place.x + (me.x < place.x ? -1 : 1),
              z: place.z,
            })
          : cover.steer(crowd, body, step, undefined);
      const isClose = findPrey(crowd, body, busy) === target;
      strikesAt =
        isClose && target !== undefined
          ? Math.min(strikesAt, step + reaction)
          : Infinity;
      const jump = step >= strikesAt;
      if (jump) target = undefined;
      return { ...idle, ...(!isStanding && way), jump };
    };
  };
}

test.each([
  [4, 0.1, 0.45],
  [6, 0.055, 0.32],
])(
  "a person wins about as often as a bot (%i)",
  (count, least, most) => {
    let wins = 0;
    const rounds = 100;
    for (let seed = 1; seed <= rounds; seed++) {
      const { rules } = playWithBots(undercover, seed, average(count), {
        0: createPerson(0, seed),
      });
      const [best = []] = rules.rank();
      if (best.includes(0)) wins += 1 / best.length;
    }
    expect(wins / rounds).toBeGreaterThan(least);
    expect(wins / rounds).toBeLessThan(most);
  },
  60_000,
);

test("whoever hits everybody in reach loses", () => {
  const hammers: Trick = () => (_, step) => ({
    ...idle,
    x: step % 60 < 30 ? 1 : -1,
    jump: step % 4 < 2,
  });
  let wins = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const bots = average(4);
    const { rules } = playWithBots(undercover, seed, bots, { 0: hammers });
    if (rules.rank()[0]?.includes(0)) wins++;
  }
  expect(wins).toBeLessThan(3);
}, 90_000);

test("somebody is found all the time, and more rarely by accident", () => {
  for (const count of [4, 6]) {
    const games = Array.from({ length: 24 }, (_, seed) =>
      playCrowd(undercover, seed + 1, average(count)),
    );
    const all = games.map(({ rules }) => (rules as UndercoverRules).details);
    const countOf = (isHit: boolean) =>
      findAverage(
        all.map(
          ({ blows }) =>
            blows.filter(({ victim }) => (victim !== undefined) === isHit)
              .length,
        ),
      );
    expect(countOf(true)).toBeGreaterThan(count * 0.6);
    expect(countOf(true)).toBeGreaterThan(countOf(false));
    // Whoever only walks around must not be the winner most of the time.
    const isBlank = ({ scores }: { scores: readonly number[] }) =>
      Math.max(...scores) <= 0;
    expect(all.filter(isBlank).length).toBeLessThan(4);
  }
}, 90_000);

test.each([2, 6])(
  "no place at the start decides who wins (%i)",
  (count) => {
    expectFairPlaces(undercover, count);
  },
  90_000,
);

test("a stronger bot wins more often", () => {
  expectStrengthToCount(undercover, 120);
}, 90_000);

test("a bot does the same, whoever the others are", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const play = (bodies: readonly number[]) => {
      const rules = createUndercoverRules(
        { figureCount: 4, random: createRandom(seed) },
        { bodies },
      );
      const steer = createUndercoverBot(observeFrom(rules, 0), {
        position: 0,
        strength: "WEAK",
        random: createRandom(seed + 77),
      });
      const wishes: string[] = [];
      let { pawns } = rules;
      // After the first blow, everybody knows more, and not the same.
      for (let step = 1; rules.details.blows.length === 0; step++) {
        if (step > 900) break;
        const wish = steer(pawns, step);
        wishes.push(JSON.stringify(wish));
        pawns = rules.step(pawns, [wish, idle, idle, idle], step);
      }
      return wishes;
    };
    const [one, other] = [play([2, 4, 6, 8]), play([2, 9, 13, 5])];
    expect(one.length).toBeGreaterThan(100);
    expect(other).toEqual(one);
  }
});
