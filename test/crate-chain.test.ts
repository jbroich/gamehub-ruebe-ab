import { describe, expect, test } from "vitest";
import {
  createReporter,
  findArrival,
  findHands,
  listGoods,
  listLoad,
} from "../src/client/minigames/crate-chain/shown-chains.ts";
import {
  Chains,
  crateChain as numbers,
  createCrateChainRules,
  findBow,
  findFlightSteps,
  goodsKinds,
  packPress,
  type CrateChainDetails,
} from "../src/shared/minigames/crate-chain.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const press: Input = { ...idle, jump: true };
/** Whether somebody presses the key in the coming step. */
type Decide = (position: number, step: number) => boolean;

function start(figureCount = 4, seed = 1) {
  const rules = createCrateChainRules({
    figureCount,
    random: createRandom(seed),
  });
  const { chains } = rules;
  let pawns: Pawn[] = [...rules.pawns];
  let step = 0;
  const play = (steps: number, decide: Decide = () => false) => {
    for (let count = 0; count < steps && !rules.isOver; count++) {
      step++;
      const inputs = pawns.map((_, position) =>
        decide(position, step) ? press : idle,
      );
      pawns = rules.step(pawns, inputs, step);
    }
  };
  return {
    rules,
    chains,
    play,
    /** Everybody catches exactly, and throws things on after a moment. */
    perfectly:
      (wait = 6, isPolite = true): Decide =>
      (position, next) => {
        const { team, place } = chains.findPlace(position);
        const { hands, flights } = chains.stateAt(next - 1)[team];
        const holds = hands[place]?.holds;
        // Nobody throws at somebody who still has their hands full.
        const isNextBusy = hands[place + 1]?.holds !== undefined;
        const canWait = isPolite && holds?.kind !== "FISH";
        if (holds && isNextBusy && canWait) return false;
        if (holds) return next >= holds.since + wait;
        return flights.some(
          ({ to, arrivesAt, caughtAt, lostAt }) =>
            to === place &&
            arrivesAt === next &&
            caughtAt === undefined &&
            lostAt === undefined,
        );
      },
    get step() {
      return step;
    },
    get pawns() {
      return pawns;
    },
    get state() {
      return chains.stateAt(step);
    },
  };
}

/** Until the first thing has come down the slides, and where it arrives. */
function startFirst(figureCount = 4, seed = 1) {
  const game = start(figureCount, seed);
  while (game.state[0].flights.length === 0) game.play(1);
  const [flight] = game.state[0].flights;
  if (!flight) throw new Error("Nothing has come");
  return { game, flight };
}

describe.each([4, 6])("with %i figures", (figureCount) => {
  const half = figureCount / 2;

  test("both chains stand in a row, one of them on the ramp", () => {
    const { pawns } = start(figureCount);
    expect(pawns).toHaveLength(figureCount);
    pawns.forEach((pawn, position) => {
      const isOnRamp = position >= half;
      expect(pawn.y).toBe(isOnRamp ? numbers.rows[1].y : 0);
      expect(pawn.x).toBe(pawns[(position + half) % figureCount]?.x);
      // Everybody waits for what comes from the left.
      expect(pawn.facingX).toBe(-1);
    });
  });

  test("the first full truck wins", () => {
    const game = start(figureCount);
    const isQuick = game.perfectly(6);
    const isSlow = game.perfectly(14);
    game.play(numbers.gameSteps, (position, step) =>
      position < half ? isQuick(position, step) : isSlow(position, step),
    );
    expect(game.rules.isOver).toBe(true);
    // The last thing may count twice.
    const { fullTruck } = game.chains;
    expect(game.state[0].loaded.length).toBeGreaterThanOrEqual(fullTruck);
    expect(game.state[1].loaded.length).toBeLessThan(game.chains.fullTruck);
    expect(game.step).toBeLessThan(numbers.gameSteps);
    const everybody = [...game.pawns.keys()];
    expect(game.rules.rank()).toEqual([
      everybody.slice(0, half),
      everybody.slice(half),
    ]);
  });

  test("both teams get the same goods, and nobody wins a draw", () => {
    const game = start(figureCount);
    game.play(numbers.gameSteps, game.perfectly());
    expect(game.state[0].loaded).toEqual(game.state[1].loaded);
    expect(game.rules.rank()).toEqual([[...game.pawns.keys()]]);
    expect(new Set(game.state[0].loaded).size).toBeGreaterThan(1);
  });
});

test("nobody moves, and everything falls down", () => {
  const game = start();
  game.play(numbers.gameSteps + 10);
  expect(game.step).toBe(numbers.gameSteps);
  for (const { loaded, lost, sent } of game.state) {
    expect(loaded).toEqual([]);
    expect(sent - lost).toBeLessThanOrEqual(1);
  }
  expect(game.rules.rank()).toEqual([[0, 1, 2, 3]]);
});

describe("catching", () => {
  test("works a bit too early and a bit too late, but not more", () => {
    const { tolerance } = numbers.goods[startFirst().flight.kind];
    for (const [shift, isCaught] of [
      [-tolerance - 1, false],
      [-tolerance, true],
      [0, true],
      [tolerance, true],
      [tolerance + 1, false],
    ] as const) {
      const { game, flight } = startFirst();
      const at = flight.arrivesAt + shift;
      game.play(flight.arrivesAt + 12 - game.step, (position, step) => {
        return position === 0 && step === at;
      });
      expect(game.state[0].lost).toBe(isCaught ? 0 : 1);
      expect(game.state[0].hands[0]?.holds?.id).toBe(isCaught ? 0 : undefined);
    }
  });

  test("exactly lets somebody throw at once, everybody else has to wait", () => {
    for (const [shift, wait] of [
      [0, 1],
      [4, numbers.usualHold],
    ] as const) {
      const { game, flight } = startFirst();
      const at = flight.arrivesAt + shift;
      game.play(at - game.step, (position, step) => {
        return position === 0 && step === at;
      });
      const holds = game.state[0].hands[0]?.holds;
      expect(holds?.readyAt).toBe(at + wait);
      expect(game.pawns[0]?.facingX).toBe(1);
    }
  });

  test("nothing at all makes the hands useless for a moment", () => {
    const { game, flight } = startFirst();
    const early = flight.arrivesAt - 9;
    game.play(flight.arrivesAt + 10 - game.step, (position, step) => {
      return position === 0 && (step === early || step === flight.arrivesAt);
    });
    expect(game.state[0].lost).toBe(1);
  });

  test("somebody has only one try for everything that comes", () => {
    const { game, flight } = startFirst();
    const early = flight.leavesAt + 3;
    game.play(flight.arrivesAt + 10 - game.step, (position, step) => {
      return position === 0 && (step === early || step === flight.arrivesAt);
    });
    expect(game.state[0].lost).toBe(1);
  });

  test.each([2, 3, 7, 14])(
    "hammering on the key every %i steps does not load a truck",
    (every) => {
      const game = start(4);
      game.play(numbers.gameSteps, (_, step) => step % every === 0);
      for (const { loaded, sent } of game.state) {
        expect(sent).toBeGreaterThan(8);
        expect(loaded.length).toBeLessThan(3);
      }
    },
  );

  test("a second press right after a catch does not count", () => {
    const { game, flight } = startFirst();
    const { arrivesAt } = flight;
    game.play(arrivesAt + 4 - game.step, (position, step) => {
      return position === 0 && (step === arrivesAt || step === arrivesAt + 2);
    });
    // It has already thrown the thing on, and nothing is left to grab at.
    expect(game.state[0].hands[0]?.latest?.what).toBe("THROW");
  });

  test("holding the key is not enough", () => {
    const { game } = startFirst();
    game.play(60, () => true);
    expect(game.rules.details.presses).toHaveLength(4);
  });
});

describe("throwing", () => {
  test("goes from hand to hand and onto the truck", () => {
    const { game, flight } = startFirst(6);
    const places: number[] = [];
    game.play(240, (position, step) => {
      const isNow = game.perfectly()(position, step);
      if (isNow && game.state[0].hands[position]?.holds?.id === flight.id) {
        places.push(position);
      }
      return isNow;
    });
    expect(places).toEqual([0, 1, 2]);
    // Something faster may have been there before.
    expect(game.state[0].loaded).toContain(flight.kind);
  });

  test("to somebody with full hands is a waste", () => {
    const game = start();
    const isPerfect = game.perfectly(6, false);
    // The second one never lets go of the first thing.
    game.play(260, (position, step) => {
      const [chain] = game.chains.stateAt(step - 1);
      const isBlocked = position === 1 && chain.hands[1]?.holds !== undefined;
      return !isBlocked && isPerfect(position, step);
    });
    const { hands, lost, loaded } = game.state[0];
    const isHolding = hands[1]?.holds !== undefined;
    // Unless it was a fish, which does not wait for anybody.
    expect(isHolding).toBe(true);
    expect(lost).toBeGreaterThan(2);
    expect(loaded).toEqual([]);
  });

  test("a fish does not stay in anybody's hands for half a second", () => {
    expect(numbers.goods.FISH.longestHold).toBeLessThan(15);
    const seed = Array.from({ length: 50 }, (_, index) => index).find(
      (index) => startFirst(4, index).flight.kind === "FISH",
    );
    const { game, flight } = startFirst(4, seed);
    expect(flight.kind).toBe("FISH");
    const hold = numbers.goods.FISH.longestHold;
    const decide: Decide = (position, step) =>
      position === 0 && step === flight.arrivesAt;
    game.play(flight.arrivesAt + hold - game.step, decide);
    expect(game.state[0].hands[0]?.holds?.kind).toBe("FISH");
    game.play(2);
    expect(game.state[0].hands[0]?.holds).toBeUndefined();
    expect(game.state[0].lost).toBe(1);
  });

  test("counts twice if all of them have caught it exactly", () => {
    for (const [late, count] of [
      [undefined, 2],
      [0, 1],
      [2, 1],
    ] as const) {
      const { game, flight } = startFirst(6);
      const isPerfect = game.perfectly();
      while (game.state[0].loaded.length === 0) {
        game.play(1, (position, step) => {
          const isNext = game.state[0].flights.some(
            ({ to, id, arrivesAt, caughtAt }) =>
              to === late &&
              id === flight.id &&
              caughtAt === undefined &&
              step === arrivesAt + numbers.perfectCatch + 1,
          );
          // One of them is just a bit late.
          const isWaiting =
            position === late && !game.state[0].hands[position]?.holds;
          return isWaiting ? isNext : isPerfect(position, step);
        });
      }
      expect(game.state[0].loaded).toHaveLength(count);
    }
  });

  test("gets faster with everything that comes, in the same bow", () => {
    const steps = [0, 5, 10, 15, 40].map((id) => findFlightSteps("CRATE", id));
    expect(steps).toEqual(steps.toSorted((one, other) => other - one));
    expect(steps[3]).toBeLessThan((steps[0] ?? 0) * 0.85);
    expect(findFlightSteps("CRATE", 80)).toBe(steps[4]);
    const [slow = [], fast = []] = [steps[0], steps[4]].map((flight = 1) =>
      findBow({ x: 0, y: 1, z: 0 }, { x: 3, y: 1, z: 0 }, "CRATE", flight),
    );
    const peakOf = (bow: typeof slow) => Math.max(...bow.map(({ y }) => y));
    expect(peakOf(fast)).toBeCloseTo(peakOf(slow), 0);
  });

  test("everything flies differently and lands where the hands are", () => {
    const from = { x: 0, y: 1, z: 2 };
    const to = { x: 3, y: 1.3, z: 2 };
    const peaks = goodsKinds.map((kind) => {
      const { flight } = numbers.goods[kind];
      const bow = findBow(from, to, kind, flight);
      expect(bow).toHaveLength(flight + 1);
      expect(Math.abs((bow.at(-1)?.x ?? 0) - to.x)).toBeLessThan(0.05);
      expect(Math.abs((bow.at(-1)?.y ?? 0) - to.y)).toBeLessThan(0.05);
      return Math.max(...bow.map(({ y }) => y));
    });
    expect(new Set(peaks.map((peak) => peak.toFixed(1))).size).toBe(3);
  });
});

describe("a page", () => {
  const parse = (details: string) => JSON.parse(details) as CrateChainDetails;

  function record() {
    const game = start(4, 3);
    const isPerfect = game.perfectly();
    const messages: { step: number; details: string; pawns: Pawn[] }[] = [];
    const presses = new Set<number>();
    while (!game.rules.isOver) {
      game.play(1, (position, step) => {
        // Now and then, somebody sleeps.
        const isDown =
          (step + 7 * position) % 97 > 20 && isPerfect(position, step);
        if (isDown) presses.add(packPress({ step, position }));
        return isDown;
      });
      messages.push({
        step: game.step,
        details: JSON.stringify(game.rules.details),
        pawns: [...game.pawns],
      });
    }
    return { game, messages, presses };
  }

  test("calculates the same chains as the server", () => {
    const { game, messages } = record();
    const chains = new Chains(parse(messages[0]?.details ?? ""));
    chains.guessOnlyFor(-1);
    for (const { step, details } of messages) {
      chains.learn(parse(details));
      expect(chains.stateAt(step)).toEqual(game.chains.stateAt(step));
    }
    // Even at the end, nobody has to send much.
    expect(messages.at(-1)?.details.length).toBeLessThan(1200);
    expect(game.state[0].lost).toBeGreaterThan(0);
  });

  test("knows at once what its own figure does", () => {
    const { game, messages, presses } = record();
    const own = 1;
    const ahead = 9;
    const chains = new Chains(parse(messages[0]?.details ?? ""));
    chains.guessOnlyFor(own);
    for (const { step, details, pawns: known } of messages.slice(0, -ahead)) {
      chains.learn(parse(details));
      let pawns: Pawn[] = known;
      for (let next = step + 1; next <= step + ahead; next++) {
        const inputs = pawns.map((_, position) =>
          position === own && presses.has(packPress({ step: next, position }))
            ? press
            : idle,
        );
        pawns = chains.move(pawns, inputs, next);
      }
      const clock = { step: step + ahead, seenStep: step };
      const mine = findHands(chains, own, own, clock).hands;
      const truth = game.chains.stateAt(step + ahead)[0].hands[own];
      expect(mine.holds).toEqual(truth?.holds);
      // Everybody else is shown as the server knows them.
      const others = findHands(chains, 0, own, clock).hands;
      expect(others).toEqual(game.chains.stateAt(step)[0].hands[0]);
    }
  });
});

describe("what the page shows", () => {
  const behind = 9;

  function play(steps: number) {
    const game = start(4, 3);
    game.play(steps, game.perfectly());
    return game;
  }

  test("everything is in exactly one place, and never jumps", () => {
    const { chains } = play(500);
    const before = new Map<string, { x: number; y: number }>();
    for (let step = 40; step < 490; step += 0.5) {
      const clock = { step, seenStep: step - behind };
      const goods = listGoods(chains, clock, 1);
      const names = goods.map(({ team, id }) => `${team} ${id}`);
      expect(new Set(names).size).toBe(names.length);
      for (const { team, id, place, holder } of goods) {
        const name = `${team} ${id}`;
        const last = before.get(name);
        // Whoever turns around takes the thing along, that is up to the scene.
        if (last && holder === undefined) {
          expect(Math.abs(place.x - last.x)).toBeLessThan(1);
        }
        before.set(name, place);
      }
    }
  });

  test("things reach the own hands in the present", () => {
    const { chains } = play(300);
    const flight = chains
      .stateAt(300)[0]
      .flights.findLast(({ to, arrivesAt }) => to === 1 && arrivesAt < 300);
    if (!flight) throw new Error("Nothing flies to the second one");
    const show = (step: number, own: number) =>
      findArrival(chains, 1, own, { step, seenStep: step - behind });
    expect(show(flight.arrivesAt - 1, 1)?.remaining).toBeLessThan(3);
    // Whoever watches sees it a bit later, like the hands that catch it.
    expect(show(flight.arrivesAt - 1, -1)?.remaining).toBe(1 + behind);
  });

  test("tells every catch, every loss and every delivery once", () => {
    const own = 1;
    const game = start(4, 3);
    const isPerfect = game.perfectly();
    const report = createReporter(game.chains, () => own);
    const told: string[] = [];
    let before = { step: 0, seenStep: 0 };
    for (let step = 1; step < 450; step++) {
      game.play(1, (position, next) => {
        const isAsleep = (next + 7 * position) % 97 < 20;
        return !isAsleep && isPerfect(position, next);
      });
      const clock = { step, seenStep: Math.max(0, step - behind) };
      for (const { kind, text, position = 0, at } of report(clock, before)) {
        told.push(`${kind} ${position} ${text}`);
        // A sign must not cover the face of anybody.
        const { team, place } = game.chains.findPlace(position);
        const { y } = numbers.rows[team];
        const distance = Math.abs((at?.[0] ?? 0) - game.chains.findX(place));
        const isLow = (at?.[1] ?? Infinity) <= y + numbers.handHeight;
        expect(kind === "BRING" ? distance > 1 : isLow).toBe(true);
      }
      before = clock;
    }
    const { loaded, lost } = game.chains.stateAt(before.seenStep)[0];
    const ofFirstTeam = told.filter((entry) => / [01] /.test(entry));
    const doubles = ofFirstTeam.filter((entry) => entry.endsWith("Doppelt!"));
    const deliveries = ofFirstTeam.filter((entry) => entry.startsWith("BRING"));
    expect(deliveries.length + doubles.length).toBe(loaded.length);
    const losses = ofFirstTeam.filter((entry) => entry.startsWith("LOSE"));
    // The own ones are told earlier.
    expect(losses.length - lost).toBeLessThanOrEqual(1);
    expect(losses.length).toBeGreaterThanOrEqual(lost);
    expect(told.some((entry) => entry.endsWith("Exakt!"))).toBe(true);
  });

  test("a truck is loaded when the thing lands on it", () => {
    const game = play(300);
    const { chains } = game;
    const count = chains.stateAt(300 - behind)[0].loaded.length;
    const clock = { step: 300, seenStep: 300 - behind };
    expect(listLoad(chains, 0, clock)).toHaveLength(count);
    expect(count).toBeGreaterThan(2);
  });
});

// They vanished for the second team, which stands in front on its own pages.
test.each([0, 3])("figure %i sees everything lost lie on the ground", (own) => {
  const chains = new Chains({ seed: 5, figureCount: 4, presses: [] });
  chains.lookFrom(own);
  const lying = [];
  for (let step = 1; step < 300; step++) {
    for (const goods of listGoods(chains, { step, seenStep: step }, own)) {
      if (!goods.isLost) continue;
      const ground = numbers.rows[chains.findRow(goods.team)].y;
      expect(goods.place.y).toBeGreaterThanOrEqual(ground);
      if (goods.age > 40) lying.push(goods.place.y - ground);
    }
  }
  expect(lying.length).toBeGreaterThan(10);
  for (const height of lying) expect(height).toBeCloseTo(0);
});
