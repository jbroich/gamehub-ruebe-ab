import { describe, expect, test } from "vitest";
import {
  findStrain,
  layerOf,
  slotCount,
} from "../src/shared/minigames/barrel-stack.ts";
import {
  Course,
  createDuelists,
  createWobblyStackRules,
  findRisk,
  findTurnSteps,
  handOf,
  moveHand,
  wobblyStack,
  type WobblyStackDetails,
} from "../src/shared/minigames/wobbly-stack.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./duel.ts";
import { badConnection, World } from "./network.ts";

const pull: Input = { ...idle, jump: true };
const keys = {
  left: { ...idle, x: -1 },
  right: { ...idle, x: 1 },
  up: { ...idle, z: -1 },
  down: { ...idle, z: 1 },
} satisfies Record<string, Input>;

/** Plays by the hands of the test. */
class Duel {
  readonly rules: ReturnType<typeof createWobblyStackRules>;
  pawns: readonly Pawn[];
  step = 0;

  constructor(seed = 1) {
    const random = createRandom(seed);
    this.rules = createWobblyStackRules({ figureCount: 2, random });
    this.pawns = this.rules.pawns;
  }

  get situation() {
    return this.rules.course.at(this.step);
  }

  pass(count: number, input: Record<number, Input> = {}): void {
    for (; count > 0; count--) {
      this.step++;
      const inputs = [0, 1].map((position) => input[position] ?? idle);
      this.pawns = this.rules.step(this.pawns, inputs, this.step);
    }
  }

  /** Presses a key and releases it. */
  press(position: number, input: Input): void {
    this.pass(1, { [position]: input });
    this.pass(1);
  }

  slotOf(position: number): number {
    const pawn = this.pawns[position];
    if (!pawn) throw new Error(`There is no figure ${position}`);
    return handOf(pawn, position).slot;
  }

  /** Until the stack falls, because nobody touches anything. */
  waitForFall(): void {
    while (this.situation.phase !== "FALLEN") this.pass(1);
  }

  /** Until somebody else has the turn, or until it has fallen. */
  waitForTurn(): void {
    const { turn } = this.situation;
    while (this.situation.phase !== "FALLEN") {
      this.pass(1);
      const { phase, turn: next } = this.situation;
      if (phase === "CHOOSING" && next !== turn) return;
    }
  }
}

describe("a turn", () => {
  test("whoever has it pulls, and then it is the other one's", () => {
    const duel = new Duel();
    const { turn } = duel.situation;
    const slot = duel.slotOf(turn);
    duel.press(1 - turn, pull);
    expect(duel.situation.phase).toBe("CHOOSING");
    duel.press(turn, pull);
    expect(duel.situation).toMatchObject({
      phase: "PULLING",
      pulled: { by: turn, slot },
    });
    duel.waitForTurn();
    expect(duel.situation.turn).toBe(1 - turn);
    expect(duel.situation.stack.barrels[slot]).toBe(false);
    // After a second, so that nobody falls asleep.
    expect(duel.step).toBeLessThan(35);
  });

  test("whoever does nothing pulls what they point at", () => {
    for (const seed of range(5)) {
      const duel = new Duel(seed);
      const { turn } = duel.situation;
      duel.press(turn, keys.down);
      const slot = duel.slotOf(turn);
      duel.pass(findTurnSteps(duel.situation) - 3);
      expect(duel.situation.phase).toBe("CHOOSING");
      duel.pass(1);
      expect(duel.situation.phase).toBe("PULLING");
      expect(duel.rules.course.pulls).toMatchObject([{ slot, isForced: true }]);
    }
  });

  test("lasts six seconds, and later less", () => {
    const limits = [0, 1, 4, 30].map((pullCount) =>
      findTurnSteps({ round: 0, pullCount }),
    );
    expect(limits[0]).toBe(6 * stepsPerSecond);
    expect(limits).toEqual(limits.toSorted((one, other) => other - one));
    // Whoever hesitates still finds another barrel.
    expect(limits.at(-1)).toBeGreaterThanOrEqual(3 * stepsPerSecond);
    const later = findTurnSteps({ round: 1, pullCount: 0 });
    expect(later).toBeLessThan(limits[0] ?? 0);
  });

  test("a key that was held down before does not count", () => {
    const duel = new Duel();
    const { turn } = duel.situation;
    duel.press(turn, pull);
    while (duel.situation.phase !== "CHOOSING") {
      duel.pass(1, { [1 - turn]: pull });
    }
    duel.pass(20, { [1 - turn]: pull });
    expect(duel.situation.phase).toBe("CHOOSING");
    duel.pass(1);
    duel.pass(1, { [1 - turn]: pull });
    expect(duel.situation.phase).toBe("PULLING");
  });
});

test("every pull is news for whoever compares the details", () => {
  const duel = new Duel();
  const before = duel.rules.details as WobblyStackDetails;
  duel.press(duel.situation.turn, pull);
  expect(before.pulls).toHaveLength(0);
  expect((duel.rules.details as WobblyStackDetails).pulls).toHaveLength(1);
});

describe("choosing", () => {
  test("goes from barrel to barrel, and never to one that is gone", () => {
    for (const seed of range(20)) {
      const duel = new Duel(seed);
      const random = createRandom(seed);
      const seen = new Set<number>();
      for (const _ of range(30)) {
        const direction = Object.values(keys)[Math.floor(4 * random())];
        duel.press(duel.situation.turn, direction ?? idle);
        const slot = duel.slotOf(duel.situation.turn);
        if (duel.situation.phase !== "CHOOSING") break;
        expect(duel.situation.stack.barrels[slot]).toBe(true);
        seen.add(slot);
      }
      expect(seen.size).toBeGreaterThan(3);
    }
  });

  test("one press is one barrel, however long the key is down", () => {
    const duel = new Duel(2);
    const { turn } = duel.situation;
    const before = duel.slotOf(turn);
    duel.pass(20, { [turn]: keys.down });
    const after = duel.slotOf(turn);
    expect(before - after).toBeGreaterThanOrEqual(2);
    expect(before - after).toBeLessThanOrEqual(4);
  });
});

describe("the end", () => {
  /** Both always pull what they point at, from the top to the bottom. */
  function playToTheEnd(seed: number): Duel {
    const duel = new Duel(seed);
    while (!duel.rules.isOver) {
      const { turn, phase } = duel.situation;
      if (phase === "CHOOSING") duel.press(turn, pull);
      else duel.pass(1);
    }
    return duel;
  }

  test("comes with the second stack that falls because of the same one", () => {
    const lengths = new Set<number>();
    for (const seed of range(10)) {
      const duel = playToTheEnd(seed);
      const { pulled, collapse, score, round } = duel.situation;
      const loser = pulled?.by ?? -1;
      expect(duel.rules.rank()).toEqual([[1 - loser], [loser]]);
      expect(score[1 - loser]).toBe(wobblyStack.pointsToWin);
      expect(score[0] + score[1]).toBe(round + 1);
      expect(collapse?.boards.length).toBeGreaterThan(0);
      // There is some time to enjoy it.
      expect(duel.step - (collapse?.step ?? 0)).toBe(wobblyStack.finaleSteps);
      lengths.add(round + 1);
    }
    expect(Math.max(...lengths)).toBeLessThanOrEqual(3);
  });

  test("a new stack is pushed in after every fall, and it is a bit worse", () => {
    const duel = new Duel(2);
    const { stacks } = duel.rules.details as WobblyStackDetails;
    const { restlessness } = duel.situation.stack;
    duel.waitForFall();
    const { score, pulled } = duel.situation;
    expect(score[1 - (pulled?.by ?? 0)]).toBe(1);
    expect(duel.rules.isOver).toBe(false);
    duel.pass(wobblyStack.fallSteps);
    expect(duel.situation).toMatchObject({
      phase: "REFILLING",
      round: 1,
      pullCount: 0,
      score,
      turn: stacks[1]?.beginner,
    });
    const missing = stacks[1]?.missing ?? [];
    expect(duel.situation.stack.barrels.filter(Boolean)).toHaveLength(
      slotCount - missing.length,
    );
    expect(duel.situation.stack.restlessness).toBeGreaterThan(restlessness);
    // Both point at the top again, and nobody can pull before it stands there.
    const begin = duel.situation.turn;
    duel.press(begin, pull);
    expect(duel.situation.phase).toBe("REFILLING");
    expect(layerOf(duel.slotOf(begin))).toBe(3);
    duel.pass(wobblyStack.refillSteps);
    expect(duel.situation.phase).toBe("CHOOSING");
  });

  test("both begin with one of the first two stacks", () => {
    for (const seed of range(20)) {
      const { stacks } = new Duel(seed).rules.details as WobblyStackDetails;
      expect(stacks).toHaveLength(3);
      expect(stacks[1]?.beginner).toBe(1 - (stacks[0]?.beginner ?? 0));
    }
  });

  test("is no draw, not even if time is up in the middle of a tie", () => {
    const duel = new Duel(1);
    const { turn } = duel.situation;
    expect(duel.rules.isOver).toBe(false);
    expect(duel.rules.rank()).toEqual([[1 - turn], [turn]]);
  });

  test("nothing changes afterwards", () => {
    const duel = playToTheEnd(3);
    const { situation } = duel;
    duel.pass(200, { 0: pull, 1: pull });
    expect(duel.situation).toBe(situation);
  });

  test("comes at some point, even if both of them sleep", () => {
    for (const seed of range(10)) {
      const duel = new Duel(seed);
      while (!duel.rules.isOver) duel.pass(1);
      expect(duel.step).toBeLessThan(60 * stepsPerSecond);
    }
  });
});

test("nobody begins with a stack that is about to fall", () => {
  const beginners = new Set<number>();
  const layouts = new Set<string>();
  for (const seed of range(80)) {
    const { rules, situation } = new Duel(seed);
    const { stacks } = rules.details as WobblyStackDetails;
    const { missing = [], beginner = -1 } = stacks[0] ?? {};
    beginners.add(beginner);
    layouts.add(missing.toSorted().join());
    expect(missing.length).toBeGreaterThan(0);
    expect(situation.stack.barrels.filter(Boolean)).toHaveLength(
      slotCount - missing.length,
    );
    expect(findStrain(rules.course.at(60).stack)).toBeLessThan(0.8);
  }
  expect(beginners.size).toBe(2);
  expect(layouts.size).toBeGreaterThan(8);
});

describe("nobody loses without a mistake", () => {
  /** Whoever has the turn pulls something that holds, and once something bad. */
  function playWell(seed: number, mostPulls: number) {
    const duel = new Duel(seed);
    const random = createRandom(seed);
    while (duel.situation.pullCount < mostPulls) {
      const { phase, since, turn, stack } = duel.situation;
      if (phase === "FALLEN") throw new Error(`Seed ${seed} fell`);
      if (phase !== "CHOOSING" || since !== duel.step) {
        if (duel.step > 0) {
          duel.pass(1);
          continue;
        }
      }
      // How long every barrel would hold, if somebody waited for the moment.
      const { step } = duel;
      const { course } = duel.rules;
      const chances = [...stack.barrels.keys()]
        .filter((slot) => stack.barrels[slot])
        .map((slot) => {
          const moments = range(14)
            .map((index) => step + 6 + 3 * index)
            .filter((at) => findRisk(course.at(at), slot) < 0.97);
          return { slot, moments };
        })
        .filter(({ moments }) => moments.length > 0);
      const best = Math.max(0, ...chances.map((one) => one.moments.length));
      expect(best, `seed ${seed}, step ${step}`).toBeGreaterThan(2);
      const chance = chances[Math.floor(random() * chances.length)];
      const at = chance?.moments[0] ?? 0;
      course.pull({ step: at + 1, slot: chance?.slot ?? 0 });
      expect(course.at(at).turn).toBe(turn);
      duel.pass(at + 1 - step);
    }
  }

  test("there is a barrel that holds for longer than most of them play", () => {
    for (const seed of range(8)) playWell(seed + 1, 4);
  });

  test("the sign tells exactly who falls, and whose fault it is", () => {
    for (const seed of range(12)) {
      const duel = new Duel(seed + 1);
      while (duel.situation.phase !== "FALLEN") {
        const { situation } = duel;
        if (situation.phase !== "CHOOSING") {
          duel.pass(1);
          continue;
        }
        const { turn } = situation;
        const willFall = findRisk(situation, duel.slotOf(turn)) >= 1;
        duel.press(turn, pull);
        while (["PULLING", "BREATHING"].includes(duel.situation.phase)) {
          duel.pass(1);
        }
        expect(duel.situation.collapse !== undefined).toBe(willFall);
        if (willFall) expect(duel.situation.pulled?.by).toBe(turn);
      }
    }
  });

  test("the first press never makes it fall", () => {
    for (const seed of range(60)) {
      const duel = new Duel(seed);
      duel.pass(10);
      const slot = duel.slotOf(duel.situation.turn);
      expect(findRisk(duel.situation, slot), `seed ${seed}`).toBeLessThan(1);
    }
  });
});

/** After some harmless ones, the lowest board has to snap or tip over. */
const plan = [10, 7, 4, 0, 2, 1, 9, 6, 3, 11, 8, 5];

/** Presses one key after another until the hand is where it should be. */
function playByPlan(
  course: Course,
  pawn: Pawn,
  position: number,
  step: number,
): Input {
  const { phase, turn, since, stack } = course.at(step - 1);
  const goal = plan.find((slot) => stack.barrels[slot]) ?? 0;
  if (phase !== "CHOOSING" || turn !== position || step % 6 > 2) return idle;
  const { slot } = handOf(pawn, position);
  const rows = layerOf(goal) - layerOf(slot);
  if (rows !== 0) return rows > 0 ? keys.up : keys.down;
  if (goal !== slot) return goal > slot ? keys.right : keys.left;
  return step - since > 24 ? pull : idle;
}

test("a page comes to the same stack from the pulls alone", () => {
  for (const seed of range(12)) {
    const { rules, pawns } = new Duel(seed);
    const news = () =>
      JSON.parse(JSON.stringify(rules.details)) as WobblyStackDetails;
    const page = new Course(news());
    let here = pawns;
    let there: readonly Pawn[] = createDuelists();
    let step = 0;
    while (!rules.isOver) {
      step++;
      const inputs = here.map((pawn, position) =>
        playByPlan(rules.course, pawn, position, step),
      );
      here = rules.step(here, inputs, step);
      page.learn(news().pulls);
      there = there
        .map((pawn, position) =>
          moveHand(page, position, pawn, inputs[position] ?? idle, step),
        )
        .map((pawn) => unpackPawn(packPawn(pawn)));
      expect(there).toEqual(here);
      expect(page.at(step)).toEqual(rules.course.at(step));
    }
    // Whoever opens the page now sees the same.
    expect(new Course(news()).at(step)).toEqual(rules.course.at(step));
  }
});

/** Returns what was pulled, and what everybody wanted to pull. */
function playOverTheNetwork(seed: number) {
  const random = createRandom(seed);
  const rules = createWobblyStackRules({ figureCount: 2, random });
  const news = () =>
    JSON.parse(JSON.stringify(rules.details)) as WobblyStackDetails;
  const courses = [new Course(news()), new Course(news())];
  const world = new World({
    starts: createDuelists(),
    arena: {
      server: rules.step,
      page: (player) => (pawns, inputs, step) =>
        pawns.map((pawn, position) =>
          moveHand(
            courses[player] as Course,
            position,
            pawn,
            inputs[position] ?? idle,
            step,
          ),
        ),
    },
    conditions: badConnection,
  });
  /** What everybody had in their hand when they pressed the key. */
  const wanted: number[] = [];
  let pressed = -1;
  world.readInput = (player) => {
    const step = Math.round(world.pages[player]?.mirror.visibleSteps.own ?? 0);
    const pawn = world.shownBy(player)[player];
    const course = courses[player];
    if (!pawn || !course) return idle;
    const input = playByPlan(course, pawn, player, step + 1);
    const { since, turn } = course.at(step);
    if (input.jump && since !== pressed && turn === player) {
      pressed = since;
      wanted.push(handOf(pawn, player).slot);
    }
    return input;
  };
  const underway: { at: number; pulls: WobblyStackDetails["pulls"] }[] = [];
  while (!rules.isOver && world.now < 90_000) {
    const known = rules.course.pulls.length;
    world.run(10);
    if (rules.course.pulls.length > known) {
      const at = world.now + badConnection.delayMs;
      underway.push({ at, pulls: news().pulls });
    }
    while (underway[0] && underway[0].at <= world.now) {
      for (const course of courses) course.learn(underway[0].pulls);
      underway.shift();
    }
  }
  expect(rules.isOver).toBe(true);
  const pulls = rules.course.pulls.filter(({ isForced }) => !isForced);
  return { pulled: pulls.map(({ slot }) => slot), wanted };
}

test("with 100 ms delay, everybody pulls what they point at", () => {
  const duels = range(6).map(playOverTheNetwork);
  for (const { pulled, wanted } of duels) {
    expect(pulled).toEqual(wanted.slice(0, pulled.length));
  }
  expect(duels.flatMap(({ pulled }) => pulled).length).toBeGreaterThan(12);
});
