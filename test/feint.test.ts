import { describe, expect, test } from "vitest";
import { feint as game } from "../src/server/minigames/feint.ts";
import { rehearse } from "../src/server/minigames/feint-bot.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  beats,
  createFeintRules,
  feint,
  type FeintDetails,
  type FeintMove,
  feintMoves,
  findChoosingSteps,
  pressMove,
  readMove,
  readStandings,
} from "../src/shared/minigames/feint.ts";
import { idle, stepsPerSecond, type Input } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

type Choice = FeintMove | "NOTHING";

const keyFor = (choice: Choice, position: number): Input =>
  choice === "NOTHING" ? idle : pressMove(choice, position);

function startRound(seed = 1) {
  const rules = createFeintRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  let step = 0;
  const pass = (count: number, first: Choice, second: Choice) => {
    for (; count > 0; count--) {
      rules.step(rules.pawns, [keyFor(first, 0), keyFor(second, 1)], ++step);
    }
  };
  return {
    rules,
    pass,
    get step() {
      return step;
    },
    /** Lets both choose at once and waits for the next chance. */
    exchange(first: Choice, second: Choice) {
      const { length } = rules.details.log;
      while (step < rules.details.opensAt) pass(1, "NOTHING", "NOTHING");
      pass(3, first, second);
      while (rules.details.log.length === length) pass(1, "NOTHING", "NOTHING");
      return rules.details.log.at(-1);
    },
  };
}

test("only two can fight", () => {
  const random = createRandom(1);
  expect(() => createFeintRules({ figureCount: 3, random })).toThrow();
  expect(createFeintRules({ figureCount: 2, random }).pawns).toMatchObject([
    { x: -feint.homeX, facingX: 1 },
    { x: feint.homeX, facingX: -1 },
  ]);
});

test("the key towards the other one strikes, the one away from them blocks", () => {
  const [left, right] = [
    { ...idle, x: -1 },
    { ...idle, x: 1 },
  ];
  expect(readMove(right, 0)).toBe("STRIKE");
  expect(readMove(left, 0)).toBe("BLOCK");
  expect(readMove(left, 1)).toBe("STRIKE");
  expect(readMove(right, 1)).toBe("BLOCK");
  for (const position of [0, 1]) {
    expect(readMove(idle, position)).toBeUndefined();
    expect(readMove({ ...idle, z: 1 }, position)).toBe("FEINT");
    // The other keys mean nothing here.
    const others = { ...idle, z: -1, jump: true, shove: true };
    expect(readMove(others, position)).toBeUndefined();
    for (const move of feintMoves) {
      expect(readMove(pressMove(move, position), position)).toBe(move);
    }
  }
});

describe("an exchange", () => {
  test.each<[Choice, Choice, [number, number]]>([
    ["STRIKE", "FEINT", [0, 1]],
    ["BLOCK", "STRIKE", [0, 1]],
    ["FEINT", "BLOCK", [0, 1]],
    ["STRIKE", "STRIKE", [1, 1]],
    ["BLOCK", "BLOCK", [0, 0]],
    ["FEINT", "FEINT", [0, 0]],
    ["STRIKE", "NOTHING", [0, 1]],
    ["FEINT", "NOTHING", [0, 1]],
    ["BLOCK", "NOTHING", [0, 0]],
    ["NOTHING", "NOTHING", [0, 0]],
  ])("%s against %s", (first, second, losses) => {
    expect(startRound().exchange(first, second)).toMatchObject({
      moves: [first, second],
      losses,
    });
    // It makes no difference who stands on which side.
    expect(startRound().exchange(second, first)?.losses).toEqual(
      losses.toReversed(),
    );
  });

  test("no move is better than both others", () => {
    for (const move of feintMoves) {
      const others = feintMoves.filter((other) => other !== move);
      expect(others.filter((other) => beats(move, other))).toHaveLength(1);
      expect(others.filter((other) => beats(other, move))).toHaveLength(1);
    }
  });

  test("whatever rests gets stronger, whatever was used starts over", () => {
    const round = startRound();
    const strengths = () => readStandings(round.rules.details.log)[0].strengths;
    round.exchange("BLOCK", "BLOCK");
    expect(strengths()).toEqual({ STRIKE: 2, BLOCK: 1, FEINT: 2 });
    round.exchange("FEINT", "FEINT");
    expect(strengths()).toEqual({ STRIKE: 3, BLOCK: 2, FEINT: 1 });
    round.exchange("BLOCK", "BLOCK");
    // It does not get any stronger than that.
    expect(strengths()).toEqual({ STRIKE: 3, BLOCK: 1, FEINT: 2 });
    expect(round.exchange("STRIKE", "FEINT")?.losses).toEqual([0, 3]);
  });

  test("whoever dozes off gets no rest", () => {
    const round = startRound();
    round.exchange("NOTHING", "BLOCK");
    const [first, second] = readStandings(round.rules.details.log);
    expect(first.strengths).toEqual({ STRIKE: 1, BLOCK: 1, FEINT: 1 });
    expect(second.strengths).toEqual({ STRIKE: 2, BLOCK: 1, FEINT: 2 });
  });

  test("happens as soon as both have chosen, or when the time is up", () => {
    const quick = startRound();
    quick.pass(1, "STRIKE", "BLOCK");
    expect(quick.rules.details.closesAt).toBe(1 + feint.hushSteps);
    quick.pass(feint.hushSteps, "NOTHING", "NOTHING");
    expect(quick.rules.details.log).toHaveLength(1);

    const slow = startRound();
    slow.pass(findChoosingSteps(0), "STRIKE", "NOTHING");
    expect(slow.rules.details.log).toHaveLength(0);
    slow.pass(1, "NOTHING", "NOTHING");
    expect(slow.rules.details.log).toHaveLength(1);
  });

  test("nobody changes their mind", () => {
    const round = startRound();
    round.pass(2, "STRIKE", "NOTHING");
    round.pass(2, "BLOCK", "NOTHING");
    expect(round.rules.privateDetailsFor(0)).toEqual({ choice: "STRIKE" });
  });

  test("a bit too early still counts, but not for the exchange before", () => {
    const round = startRound();
    round.exchange("BLOCK", "BLOCK");
    const { opensAt } = round.rules.details;
    const wait = opensAt - round.step - feint.headStartSteps - 5;
    round.pass(wait, "NOTHING", "NOTHING");
    round.pass(2, "STRIKE", "STRIKE");
    expect(round.rules.details.hasChosen).toEqual([false, false]);
    round.pass(5, "NOTHING", "NOTHING");
    round.pass(2, "STRIKE", "STRIKE");
    expect(round.rules.details.hasChosen).toEqual([true, true]);
    // But nothing happens before the last one is over.
    expect(round.rules.details.closesAt).toBe(opensAt + feint.hushSteps);
  });
});

describe("a round", () => {
  const readTeeth = (round: ReturnType<typeof startRound>) =>
    readStandings(round.rules.details.log).map(({ teeth }) => teeth);

  test("leaves everybody more time in the beginning", () => {
    expect(findChoosingSteps(0)).toBeGreaterThan(findChoosingSteps(2));
    expect(findChoosingSteps(2)).toBeGreaterThan(findChoosingSteps(50));
    // Even at the end, whoever hesitates finds the key.
    expect(findChoosingSteps(50)).toBeGreaterThanOrEqual(3 * stepsPerSecond);
  });

  test("ends with the last tooth, once everybody has seen it fly", () => {
    const round = startRound();
    for (const _ of [1, 2]) {
      round.exchange("BLOCK", "BLOCK");
      round.exchange("BLOCK", "BLOCK");
      expect(round.rules.details.winner).toBeUndefined();
      round.exchange("STRIKE", "FEINT");
    }
    expect(readTeeth(round)).toEqual([6, 0]);
    expect(round.rules.details.winner).toBe(0);
    expect(round.rules.isOver).toBe(false);
    round.pass(feint.finaleSteps, "NOTHING", "STRIKE");
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.details.log).toHaveLength(6);
    expect(round.rules.rank()).toEqual([[0], [1]]);
  });

  test("goes on after the last exchange until somebody has more teeth", () => {
    const round = startRound();
    for (let count = 0; count < feint.mostExchanges; count++) {
      round.exchange("BLOCK", "BLOCK");
    }
    expect(round.rules.details.winner).toBeUndefined();
    round.exchange("FEINT", "BLOCK");
    expect(round.rules.details.winner).toBe(0);
    round.pass(feint.finaleSteps, "NOTHING", "NOTHING");
    expect(round.rules.rank()).toEqual([[0], [1]]);
  });

  test.each<[Choice, number]>([
    ["BLOCK", feint.lastExchange],
    ["NOTHING", feint.mostNaps],
  ])("leaves it to chance if both only ever choose %s", (choice, length) => {
    const winners = new Set<number | undefined>();
    for (let seed = 1; seed < 12; seed++) {
      const round = startRound(seed);
      while (round.rules.details.winner === undefined) {
        round.exchange(choice, choice);
      }
      expect(round.rules.details.log).toHaveLength(length);
      expect(round.rules.rank()).toHaveLength(2);
      winners.add(round.rules.details.winner);
    }
    expect(winners).toEqual(new Set([0, 1]));
  });

  test("nobody can lose their last tooth together with the other one", () => {
    const round = startRound();
    round.exchange("BLOCK", "BLOCK");
    round.exchange("BLOCK", "BLOCK");
    round.exchange("STRIKE", "STRIKE");
    expect(readTeeth(round)).toEqual([3, 3]);
    round.exchange("BLOCK", "BLOCK");
    round.exchange("BLOCK", "BLOCK");
    round.exchange("STRIKE", "STRIKE");
    expect(readTeeth(round)).toEqual([1, 1]);
    expect(round.rules.details.winner).toBeUndefined();
    round.exchange("STRIKE", "FEINT");
    expect(round.rules.details.winner).toBe(0);
  });
});

describe("nobody finds out", () => {
  /** Everything the second fighter and the audience get, step by step. */
  function listen(choice: FeintMove) {
    const round = startRound();
    const heard: string[] = [];
    round.pass(8, "NOTHING", "NOTHING");
    round.pass(2, choice, "NOTHING");
    while (round.step < round.rules.details.closesAt - 1) {
      const { rules } = round;
      const { details, pawns } = rules;
      const own = rules.privateDetailsFor(1);
      heard.push(JSON.stringify([details, pawns, own, rules.isOver]));
      round.pass(1, "NOTHING", "NOTHING");
    }
    return { heard, secret: round.rules.privateDetailsFor(0) };
  }

  test("what somebody has chosen before it happens", () => {
    const [strike, block, feinted] = feintMoves.map(listen);
    expect(strike?.heard.length).toBeGreaterThan(50);
    expect(strike?.heard.at(-1)).toContain('"hasChosen":[true,false]');
    expect(block?.heard).toEqual(strike?.heard);
    expect(feinted?.heard).toEqual(strike?.heard);
    expect(strike?.secret).toEqual({ choice: "STRIKE" });
    expect(block?.secret).toEqual({ choice: "BLOCK" });
  });
});

describe("a bot", () => {
  function play(seed: number, strengths: readonly BotStrength[]) {
    const { rules, createBot } = game.create({
      figureCount: 2,
      random: createRandom(seed),
    });
    const bots = strengths.map((strength, position) =>
      createBot({
        position,
        strength,
        random: createRandom(1000 * seed + position),
      }),
    );
    let step = 0;
    while (!rules.isOver) {
      step++;
      const inputs = bots.map((steer) => steer(rules.pawns, step));
      rules.step(rules.pawns, inputs, step);
    }
    const { log } = rules.details as FeintDetails;
    return { seconds: step / stepsPerSecond, ranking: rules.rank(), log };
  }
  const seeds = (count: number) => Array.from({ length: count }, (_, i) => i);

  test("does the same whatever the other one has chosen in secret", () => {
    const decide = (rivalMove: FeintMove, seed: number) => {
      const { rules, createBot } = game.create({
        figureCount: 2,
        random: createRandom(seed),
      });
      const steer = createBot({
        position: 1,
        strength: "STRONG",
        random: createRandom(seed),
      });
      const inputs: Input[] = [];
      for (let step = 1; step <= 90; step++) {
        const input = steer(rules.pawns, step);
        inputs.push(input);
        rules.step(rules.pawns, [keyFor(rivalMove, 0), input], step);
        // From here on, everybody knows.
        if ((rules.details as FeintDetails).log.length > 0) break;
      }
      return inputs;
    };
    const moves = new Set<FeintMove | undefined>();
    for (const seed of seeds(30)) {
      const [strike, block, feinted] = feintMoves.map((move) =>
        decide(move, seed),
      );
      expect(block).toEqual(strike);
      expect(feinted).toEqual(strike);
      moves.add(strike?.map((input) => readMove(input, 1)).find(Boolean));
    }
    // It does not always do the same, either.
    expect(moves).toEqual(new Set(feintMoves));
  });

  test("does not give itself away by the time it takes", () => {
    const delays: Record<FeintMove, number[]> = {
      STRIKE: [],
      BLOCK: [],
      FEINT: [],
    };
    for (const seed of seeds(400)) {
      const { rules, createBot } = game.create({
        figureCount: 2,
        random: createRandom(seed),
      });
      const steer = createBot({
        position: 0,
        strength: "AVERAGE",
        random: createRandom(seed),
      });
      for (let step = 1; step <= findChoosingSteps(0); step++) {
        const move = readMove(steer(rules.pawns, step), 0);
        if (!move) continue;
        delays[move].push(step);
        break;
      }
    }
    const averages = Object.values(delays).map(
      (steps) => steps.reduce((sum, step) => sum + step, 0) / steps.length,
    );
    expect(delays.STRIKE.length + delays.BLOCK.length).toBeGreaterThan(200);
    expect(Math.max(...averages) - Math.min(...averages)).toBeLessThan(3);
  });

  test("fights for about half a minute, and neither side is better", () => {
    const wins = [0, 0];
    let seconds = 0;
    let exchanges = 0;
    const count = 400;
    for (const seed of seeds(count)) {
      const round = play(seed, ["AVERAGE", "AVERAGE"]);
      const [best = []] = round.ranking;
      expect(best).toHaveLength(1);
      wins[best[0] ?? 0]!++;
      seconds += round.seconds;
      exchanges += round.log.length;
      // Bots never sleep.
      expect(round.log.flatMap(({ moves }) => moves)).not.toContain("NOTHING");
      expect(round.seconds).toBeLessThan(52);
    }
    expect(seconds / count).toBeGreaterThan(25);
    expect(seconds / count).toBeLessThan(35);
    expect(exchanges / count).toBeGreaterThan(5);
    for (const count of wins) expect(count / 400).toBeGreaterThan(0.42);
  });

  test("a stronger one wins more often", () => {
    const winsOf = (strength: BotStrength, rival: BotStrength) =>
      seeds(300).filter((seed) => {
        const isFirst = seed % 2 === 0;
        const line = isFirst ? [strength, rival] : [rival, strength];
        const { ranking } = play(seed, line);
        return ranking.length === 2 && ranking[0]?.[0] === (isFirst ? 0 : 1);
      }).length;
    expect(winsOf("STRONG", "WEAK")).toBeGreaterThan(
      1.5 * winsOf("WEAK", "STRONG"),
    );
    expect(winsOf("AVERAGE", "WEAK")).toBeGreaterThan(
      winsOf("WEAK", "AVERAGE"),
    );
  });

  test("never falls into a habit that others can use", () => {
    const fresh = { STRIKE: 1, BLOCK: 1, FEINT: 1 };
    const habits = [
      rehearse(fresh, fresh),
      rehearse({ STRIKE: 3, BLOCK: 1, FEINT: 2 }, { ...fresh, BLOCK: 2 }),
      rehearse({ STRIKE: 1, BLOCK: 2, FEINT: 3 }, { ...fresh, STRIKE: 3 }),
    ];
    for (const habit of habits) {
      const shares = Object.values(habit);
      expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
      expect(Math.max(...shares)).toBeLessThan(0.7);
      expect(Math.min(...shares)).toBeGreaterThan(0.05);
    }
  });
});
