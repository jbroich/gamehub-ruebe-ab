import { describe, expect, test, vi } from "vitest";
import { mole as game } from "../src/server/minigames/mole.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  countCrashes,
  countHits,
  countNeededFingers,
  countViewers,
  countWalkedSteps,
  createMoleMove,
  createMolePawns,
  createMoleRules,
  findGateStep,
  findNextGate,
  findPlace,
  findSpeed,
  isHalting,
  isOnRotten,
  mole,
  type MoleDetails,
  type MoleRules,
  readAccused,
  readPull,
  readSafe,
  type Side,
} from "../src/shared/minigames/mole.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom, type Random } from "../src/shared/random.ts";
import { playWithBots } from "./play-with-bots.ts";

const range = (count: number) => Array.from({ length: count }, (_, at) => at);
const left: Input = { ...idle, x: -1 };
const right: Input = { ...idle, x: 1 };

type Steer = (position: number, step: number, rules: MoleRules) => Input;

function play(figureCount: number, random: Random, steer: Steer) {
  const rules = createMoleRules({ figureCount, random });
  const seen: { details: MoleDetails; pawns: readonly Pawn[] }[] = [];
  let pawns = rules.pawns;
  for (let step = 1; !rules.isOver && step < 1500; step++) {
    const inputs = range(figureCount).map((at) => steer(at, step, rules));
    pawns = rules.step(pawns, inputs, step);
    seen.push({ details: rules.details, pawns });
  }
  return { rules, pawns, seen };
}

function findMoles(rules: MoleRules, figureCount: number): number[] {
  return range(figureCount).filter((at) => rules.privateDetailsFor(at).isMole);
}

/** Pulls everybody to the good side, or everybody to the rotten one. */
function pullTogether(seed: number, isGood: boolean): Steer {
  let rotten: readonly number[] = [];
  const steer: Steer = (_, step) =>
    (rotten[findNextGate(step - 1)] ?? 1) > 0 === isGood ? left : right;
  // Every round before tells a bit more about where the floor is rotten.
  for (let known = -1; known < rotten.length;) {
    known = rotten.length;
    const { rules } = play(4, createRandom(seed), steer);
    rotten = rules.details.gates.map((gate) => gate.rotten);
  }
  return steer;
}

describe("the safe", () => {
  /** How far everybody gets who always does the same, in seconds. */
  function timeCrossing(keys: readonly number[]): number {
    const move = createMoleMove(() => ({}));
    const start = findGateStep(1) + mole.haltSteps;
    let pawns = createMolePawns(keys.length).map((pawn) => ({
      ...pawn,
      x: pawn.x - mole.reach,
    }));
    const inputs = keys.map((x) => ({ ...idle, x }));
    for (let step = start; step < findGateStep(2); step++) {
      pawns = [...move(pawns, inputs, step)];
      if (readSafe(pawns).x > mole.margin) {
        return (step - start) / stepsPerSecond;
      }
    }
    return Infinity;
  }

  test("follows whoever pulls alone at once, and all the way", () => {
    expect(timeCrossing([0, 1, 0, 0])).toBeLessThan(0.9);
    expect(timeCrossing([0, 0, 0, 0, 0, 1])).toBeLessThan(0.9);
    // Whoever only walks along makes it neither faster nor slower.
    expect(timeCrossing([1, 1, 1, 1])).toBe(timeCrossing([0, 1, 0, 0]));
    const { seen } = play(4, createRandom(1), (at) =>
      at === 1 ? right : idle,
    );
    expect(readSafe(seen[9]?.pawns ?? []).x).toBeGreaterThan(0.4);
  });

  test("gets across against one, but is a tug of war for two and two", () => {
    const time = (mole.gateSteps - mole.haltSteps) / stepsPerSecond;
    expect(timeCrossing([1, 1, 1, -1])).toBeLessThan(time * 0.6);
    expect(timeCrossing([1, 1, 1, 1, -1, -1])).toBeLessThan(time * 0.8);
    expect(timeCrossing([1, 1, -1, -1])).toBe(Infinity);
    expect(findSpeed([1, 1, -1, -1])).toBe(0);
    expect(findSpeed([0, -1, 0, 0])).toBe(-mole.speed);
  });

  test("goes where most of them pull, and nobody ever lets go of it", () => {
    const { seen } = play(4, createRandom(1), (at) => (at < 3 ? right : left));
    const speeds = seen.slice(0, 40).map(({ pawns }) => readSafe(pawns).x);
    expect(speeds.at(-1)).toBeGreaterThan(0.2);
    for (const { pawns } of seen.slice(0, 120)) {
      const { x } = readSafe(pawns);
      expect(Math.abs(x)).toBeLessThanOrEqual(mole.reach);
      for (const [position, pawn] of pawns.entries()) {
        expect(pawn.x - x).toBeCloseTo(findPlace(position, 4), 3);
      }
    }
  });

  test("stays where it is if they cannot agree", () => {
    const { seen } = play(4, createRandom(1), (at) => (at < 2 ? right : left));
    expect(readSafe(seen[100]?.pawns ?? []).x).toBe(0);
  });

  test("needs to be clearly on the good side", () => {
    expect(isOnRotten(0.5, 1)).toBe(true);
    expect(isOnRotten(0, 1)).toBe(true);
    expect(isOnRotten(-0.1, 1)).toBe(true);
    expect(isOnRotten(-0.5, 1)).toBe(false);
    expect(isOnRotten(0.5, -1)).toBe(false);
  });

  test("can always be saved if all of them know better", () => {
    for (const seed of range(30)) {
      const good = play(4, createRandom(seed), pullTogether(seed, true));
      const { gates, verdict } = good.rules.details;
      expect(countCrashes(gates)).toBeLessThanOrEqual(1);
      expect(gates).toHaveLength(mole.gateCount);
      expect(verdict?.hasCrewWon).toBe(true);
      expect(good.rules.rank()[0]).toHaveLength(3);
    }
  });

  test("is gone after three crashes, and says who pulled there", () => {
    const { rules } = play(4, createRandom(3), pullTogether(3, false));
    const { gates, accusingAt = 0 } = rules.details;
    expect(countCrashes(gates)).toBe(mole.mostCrashes);
    expect(accusingAt).toBeGreaterThan(gates.at(-1)?.step ?? Infinity);
    for (const { rotten, isCrash, pulls } of gates) {
      if (isCrash) expect(pulls).toEqual(range(4).map(() => rotten));
    }
  });
});

describe("the safe on the planks", () => {
  test("stands still for a second, and nobody can pull it away", () => {
    const { seen } = play(4, createRandom(1), () => right);
    const stop = findGateStep(1);
    const xAt = (step: number) => readSafe(seen[step - 1]?.pawns ?? []).x;
    const pulled = play(4, createRandom(1), (_, step) =>
      step < stop ? right : left,
    ).seen.map(({ pawns }) => readSafe(pawns).x);
    expect(pulled[stop + mole.haltSteps - 2]).toBe(xAt(stop));
    expect(pulled[stop + mole.haltSteps + 10]).toBeLessThan(xAt(stop));
  });

  test("everybody walks on afterwards as if nothing had happened", () => {
    const first = findGateStep(0);
    expect(countWalkedSteps(first)).toBe(first);
    expect(countWalkedSteps(first + 10)).toBe(first);
    expect(countWalkedSteps(first + mole.haltSteps)).toBe(first);
    expect(countWalkedSteps(first + mole.haltSteps + 5)).toBe(first + 5);
    for (let step = 1; step < 800; step++) {
      const way = countWalkedSteps(step) - countWalkedSteps(step - 1);
      expect(way).toBe(isHalting(step - 1) ? 0 : 1);
    }
  });
});

describe("cracks", () => {
  test("in practice, everybody sees it, and it does not count", () => {
    for (const seed of range(20)) {
      const rules = createMoleRules({
        figureCount: 4,
        random: createRandom(seed),
      });
      const { practiceSide } = rules.details;
      for (const at of range(4)) {
        const { crack } = rules.privateDetailsFor(at);
        expect(crack).toEqual({ gate: 0, side: practiceSide });
      }
    }
    const { rules } = play(4, createRandom(3), pullTogether(3, false));
    const [practice, ...others] = rules.details.gates;
    expect(practice?.isCrash).toBe(true);
    expect(others).toHaveLength(mole.mostCrashes);
  });

  test("after that, few see it, and what they see is never wrong", () => {
    for (const seed of range(40)) {
      const rules = createMoleRules({
        figureCount: 6,
        random: createRandom(seed),
      });
      let { pawns } = rules;
      for (let step = 1; rules.details.gates.length < 1; step++) {
        pawns = rules.step(
          pawns,
          range(6).map(() => idle),
          step,
        );
      }
      const sides = range(6).map(
        (at) => rules.privateDetailsFor(at).crack.side,
      );
      expect(sides.filter((side) => side !== 0)).toHaveLength(2);
    }
    expect([countViewers(4), countViewers(6)]).toEqual([1, 2]);
  });

  test("a mole always knows, and nobody else is told that somebody does", () => {
    for (const seed of range(20)) {
      const { rules } = play(4, createRandom(seed), (at, _, all) => {
        const { isMole, insight, ...others } = all.privateDetailsFor(at);
        const { gate } = others.crack;
        expect(isMole ? Math.abs(insight ?? 0) : insight).toBe(
          isMole ? 1 : undefined,
        );
        if (isMole) insights.set(`${seed} ${gate}`, insight ?? 0);
        return idle;
      });
      rules.details.gates.forEach(({ rotten }, gate) => {
        expect(insights.get(`${seed} ${gate}`)).toBe(rotten);
      });
    }
  });
  const insights = new Map<string, Side>();

  test("with four of them, exactly one sees it", () => {
    const counts = { crew: 0, mole: 0 };
    for (const seed of range(150)) {
      const cracks = new Map<number, Side[]>();
      const { rules } = play(4, createRandom(seed), (at, _, all) => {
        const { gate, side } = all.privateDetailsFor(at).crack;
        const known = cracks.get(gate) ?? [];
        known[at] = side;
        cracks.set(gate, known);
        return idle;
      });
      const moles = findMoles(rules, 4);
      rules.details.gates.forEach(({ rotten }, gate) => {
        if (gate === 0) return;
        const sides = cracks.get(gate) ?? [];
        const viewers = range(4).filter((at) => sides[at] !== 0);
        expect(viewers).toHaveLength(1);
        expect(sides[viewers[0] ?? -1]).toBe(rotten);
        counts[moles.includes(viewers[0] ?? -1) ? "mole" : "crew"]++;
      });
    }
    // The mole is one of four, and gets to see one of four.
    const share = counts.mole / (counts.mole + counts.crew);
    expect(Math.abs(share - 0.25)).toBeLessThan(0.07);
  });
});

describe("pointing", () => {
  function pointWith(presses: readonly number[]) {
    const { rules, pawns } = play(
      4,
      createRandom(3),
      (at, step, { details }) => {
        const { accusingAt } = details;
        if (accusingAt === undefined) return pullTogether3(at, step, details);
        const [press, count] = [
          (step - accusingAt) % 6,
          (step - accusingAt) / 6,
        ];
        const isDue = press < 2 && count >= 0;
        return isDue ? { ...idle, x: presses[Math.floor(count)] ?? 0 } : idle;
      },
    );
    return { rules, accused: pawns.map(readAccused) };
  }
  const steer = pullTogether(3, false);
  const pullTogether3 = (at: number, step: number, _: MoleDetails) =>
    steer(at, step, undefined as never);

  test("goes from card to card and leaves out the own one", () => {
    expect(pointWith([]).accused).toEqual([-1, -1, -1, -1]);
    expect(pointWith([1]).accused).toEqual([1, 2, 3, 0]);
    expect(pointWith([-1]).accused).toEqual([3, 0, 1, 2]);
    expect(pointWith([1, 1, 1]).accused).toEqual([3, 0, 1, 2]);
    expect(pointWith([1, 1, 1, 1]).accused).toEqual([1, 2, 3, 0]);
  });

  test("needs most of the crew, whomever the mole points at", () => {
    expect(countNeededFingers(4)).toBe(2);
    expect(countNeededFingers(6)).toBe(3);
    expect(countHits([2, 2, 0, 1], [2])).toBe(2);
    expect(countHits([1, 0, 0, 0], [2])).toBe(0);
    // Two moles who point at each other help nobody.
    expect(countHits([4, 0, 0, 0, 5, 4], [4, 5])).toBe(1);
  });

  test("at whoever is next to them never helps the crew", () => {
    const { rules } = pointWith([1]);
    expect(rules.details.verdict?.hasCrewWon).toBe(false);
    expect(rules.rank()[0]).toEqual(rules.details.verdict?.moles);
  });
});

describe("the secret", () => {
  /** The first number decides who is the mole, all others are the same. */
  function drawMole(at: number, seed: number): Random {
    const random = createRandom(seed);
    let isFirst = true;
    return () => {
      const value = random();
      if (!isFirst) return value;
      isFirst = false;
      return (at + 0.5) / 4;
    };
  }

  test("changes nothing that anybody else gets before the verdict", () => {
    for (const seed of range(8)) {
      const rounds = range(4).map((at) => {
        const steps = createRandom(seed + 50);
        const keys = range(6000).map(() => Math.floor(steps() * 3) - 1);
        const steer: Steer = (position, step) => ({
          ...idle,
          x: keys[Math.floor(step / 12) * 4 + position] ?? 0,
        });
        const round = play(4, drawMole(at, seed), steer);
        expect(findMoles(round.rules, 4)).toEqual([at]);
        return round.seen.filter(({ details }) => !details.verdict);
      });
      const [first, ...others] = rounds;
      for (const other of others) expect(other).toEqual(first);
      expect(JSON.stringify(first)).not.toMatch(/mole|partner|crack"|insight/i);
    }
  });

  test("reaches nobody but its own page, and never by the seat", () => {
    const figures = [2, 0, 3, 1];
    const counts = new Map<number, number>();
    for (const seed of range(200)) {
      const contest = createContestStarter({ games: [game] })({
        request: { kind: "MINIGAME", figures },
        contestants: figures.map((figure) => ({ figure, playerId: "p" })),
        random: createRandom(seed),
        now: 0,
      });
      // Everybody sees this order, so it must not say anything.
      expect(contest.view.figures).toEqual(figures);
      const { practiceSide, ...others } = contest.view.details as MoleDetails;
      expect(others).toEqual({ figureCount: 4, gates: [] });
      expect(Math.abs(practiceSide ?? 0)).toBe(1);
      expect(contest.privateDetailsFor?.(7)).toBeUndefined();
      const moles = figures.filter(
        (figure) =>
          (contest.privateDetailsFor?.(figure) as { isMole: boolean }).isMole,
      );
      expect(moles).toHaveLength(1);
      for (const figure of moles) {
        counts.set(figure, (counts.get(figure) ?? 0) + 1);
      }
    }
    for (const figure of figures) {
      expect(counts.get(figure)).toBeGreaterThan(30);
    }
  });

  test("two moles know each other, and nobody else does", () => {
    const rules = createMoleRules({ figureCount: 6, random: createRandom(4) });
    const [one = -1, two = -1] = findMoles(rules, 6);
    expect(rules.privateDetailsFor(one).partners).toEqual([two]);
    expect(rules.privateDetailsFor(two).partners).toEqual([one]);
    for (const at of range(6)) {
      if (at === one || at === two) continue;
      expect(rules.privateDetailsFor(at).partners).toEqual([]);
    }
  });
});

describe("bots", () => {
  test("look at nobody's note but their own", () => {
    for (const figureCount of [4, 6]) {
      const { rules, createBot } = game.create({
        figureCount,
        random: createRandom(5),
      });
      const look = vi.spyOn(rules as MoleRules, "privateDetailsFor");
      const bots = range(figureCount).map((position) =>
        createBot({ position, strength: "STRONG", random: createRandom(9) }),
      );
      let { pawns } = rules;
      for (let step = 1; !rules.isOver; step++) {
        const seen = pawns;
        const inputs = bots.map((steer, position) => {
          look.mockClear();
          const input = steer(seen, step);
          const asked = look.mock.calls.flat();
          expect(asked.every((at) => at === position)).toBe(true);
          return input;
        });
        pawns = rules.step(seen, inputs, step);
      }
    }
  });

  function count(
    figureCount: number,
    rounds: number,
    strengthOf: (isMole: boolean) => BotStrength,
  ) {
    let [moleWins, accusations, longest] = [0, 0, 0];
    for (const seed of range(rounds)) {
      const start = { figureCount, random: createRandom(seed) };
      const moles = findMoles(createMoleRules(start), figureCount);
      const strengths = range(figureCount).map((at) =>
        strengthOf(moles.includes(at)),
      );
      const { rules, seconds } = playWithBots(game, seed, strengths);
      const { verdict } = rules.details as MoleDetails;
      expect(verdict?.moles).toEqual(moles);
      if (!verdict?.hasCrewWon) moleWins++;
      if (verdict?.accused.length) accusations++;
      longest = Math.max(longest, seconds);
    }
    return {
      moles: moleWins / rounds,
      accusations: accusations / rounds,
      longest,
    };
  }

  test.each([4, 6])("%i of them are an even match", (figureCount) => {
    const even = count(figureCount, 300, () => "AVERAGE");
    expect(even.moles).toBeGreaterThan(0.4);
    expect(even.moles).toBeLessThan(0.6);
    // Most rounds end with everybody pointing at somebody.
    expect(even.accusations).toBeGreaterThan(0.6);
    expect(even.longest).toBeLessThan(52);
  });

  test("a better mole gets away with more, and a better crew finds out", () => {
    const [cunning, clumsy] = (["STRONG", "WEAK"] as const).map(
      (own) =>
        count(4, 250, (isMole) => {
          const other = own === "STRONG" ? "WEAK" : "STRONG";
          return isMole ? own : other;
        }).moles,
    );
    expect(cunning).toBeGreaterThan((clumsy ?? 1) + 0.08);
  });

  /** One side only ever does the same, and everybody else is a bot. */
  function playTrick(
    figureCount: number,
    isMoleTrick: boolean,
    trick: (pawns: readonly Pawn[], own: number, rules: MoleRules) => Input,
  ): number {
    const rounds = 200;
    const wins = range(rounds).filter((seed) => {
      const { rules: all, createBot } = game.create({
        figureCount,
        random: createRandom(seed),
      });
      const rules = all as MoleRules;
      const moles = findMoles(rules, figureCount);
      const bots = range(figureCount).map((position) => {
        const random = createRandom(700 * seed + position);
        const steer = createBot({ position, strength: "AVERAGE", random });
        const isTrick = moles.includes(position) === isMoleTrick;
        const isDone = () => isMoleTrick && rules.details.accusingAt;
        return (pawns: readonly Pawn[], step: number) =>
          isTrick && !isDone()
            ? trick(pawns, position, rules)
            : steer(pawns, step);
      });
      let { pawns } = rules;
      for (let step = 1; !rules.isOver; step++) {
        const seen = pawns;
        pawns = rules.step(
          seen,
          bots.map((steer) => steer(seen, step)),
          step,
        );
      }
      return !rules.details.verdict?.hasCrewWon;
    });
    return wins.length / rounds;
  }

  test("a mole who does nothing special does not win more often", () => {
    for (const figureCount of [4, 6]) {
      const nothing = playTrick(figureCount, true, () => idle);
      const stubborn = playTrick(figureCount, true, () => left);
      const greedy = playTrick(figureCount, true, (_, own, rules) => ({
        ...idle,
        x: rules.privateDetailsFor(own).crack.side,
      }));
      for (const share of [nothing, stubborn]) {
        expect(share).toBeLessThan(0.45);
      }
      expect(greedy).toBeLessThan(0.58);
    }
  });

  /**
   * Somebody who does what the line on their page says: pulls to the good side if
   * they see it, and otherwise follows whoever was wrong least often.
   */
  function createReader(
    rules: MoleRules,
    own: number,
    random: Random,
  ): (pawns: readonly Pawn[], step: number) => Input {
    let [gate, looksAt, pull] = [-1, 0, 0];
    return (pawns, step) => {
      const { gates } = rules.details;
      if (gates.length !== gate) {
        gate = gates.length;
        pull = 0;
        const begins = gate === 0 ? 80 : step + mole.haltSteps;
        looksAt = begins + 15 + Math.floor(random() * 14);
      }
      if (isHalting(step) || step < looksAt) return idle;
      const { side } = rules.privateDetailsFor(own).crack;
      if (side !== 0) return { ...idle, x: -side };
      const wrongs = (at: number) =>
        gates.slice(1).filter(({ pulls, rotten }) => pulls[at] === rotten)
          .length;
      const [leader] = [...pawns.keys()]
        .filter((at) => at !== own && readPull(pawns[at] as Pawn) !== 0)
        .toSorted((one, other) => wrongs(one) - wrongs(other));
      if (pull === 0 && leader !== undefined) {
        pull = readPull(pawns[leader] as Pawn);
      }
      return { ...idle, x: pull };
    };
  }

  test("one person who does what the page says makes the difference", () => {
    const count = (kind: "READ" | "NOTHING" | "OPPOSITE") => {
      let [wins, crashes, rounds] = [0, 0, 0];
      for (let seed = 0; rounds < 200; seed++) {
        const { rules: all, createBot } = game.create({
          figureCount: 4,
          random: createRandom(seed),
        });
        const rules = all as MoleRules;
        if (rules.privateDetailsFor(0).isMole) continue;
        rounds++;
        const bots = range(4).map((position) =>
          createBot({
            position,
            strength: "AVERAGE",
            random: createRandom(1000 * seed + position),
          }),
        );
        const read = createReader(rules, 0, createRandom(seed + 9));
        let { pawns } = rules;
        for (let step = 1; !rules.isOver; step++) {
          const seen = pawns;
          const isPointing = rules.details.accusingAt !== undefined;
          const inputs = bots.map((steer, position) => {
            const usual = steer(seen, step);
            if (position !== 0 || isPointing) return usual;
            const { x } = read(seen, step);
            return { ...idle, x: { READ: x, NOTHING: 0, OPPOSITE: -x }[kind] };
          });
          pawns = rules.step(seen, inputs, step);
        }
        if (rules.details.verdict?.hasCrewWon) wins++;
        crashes += countCrashes(rules.details.gates);
      }
      return { wins: wins / rounds, crashes: crashes / rounds };
    };
    const [read, nothing, opposite] = [
      count("READ"),
      count("NOTHING"),
      count("OPPOSITE"),
    ];
    expect(read.wins).toBeGreaterThan(nothing.wins + 0.1);
    expect(read.wins).toBeGreaterThan(opposite.wins + 0.15);
    expect(read.crashes).toBeLessThan(nothing.crashes - 0.2);
  });

  test("a mole that never does anything does not win", () => {
    for (const figureCount of [4, 6]) {
      expect(playTrick(figureCount, true, () => idle)).toBeLessThan(0.1);
    }
  });

  test("a crew that never pulls loses its safe", () => {
    expect(playTrick(4, false, () => idle)).toBeGreaterThan(0.6);
  });
});

test("everybody starts next to the safe, with the same way to all sides", () => {
  for (const figureCount of [4, 6]) {
    const pawns = createMolePawns(figureCount);
    const places = pawns.map(({ x }) => x);
    expect(places).toEqual(places.toSorted((one, other) => one - other));
    expect(places.reduce((sum, x) => sum + x, 0)).toBeCloseTo(0);
    expect(pawns.map(readPull)).toEqual(range(figureCount).map(() => 0));
  }
  expect(findNextGate(findGateStep(2) - 1)).toBe(2);
  expect(findNextGate(findGateStep(2))).toBe(3);
  expect(findNextGate(5000)).toBe(mole.gateCount);
});
