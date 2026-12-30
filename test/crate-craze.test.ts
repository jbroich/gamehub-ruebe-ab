import { describe, expect, test } from "vitest";
import {
  crateCraze,
  createCrateCrazeRules,
  createWaitingPawns,
  findFoot,
  findHookX,
  lastStep,
  measureTower,
  rateTower,
  movePawn,
  windAt,
  Yard,
  type CrateCrazeDetails,
  type Site,
} from "../src/shared/minigames/crate-craze.ts";
import { crateSizes, shapeOf } from "../src/shared/minigames/crate-tower.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import type { CrateKind } from "../src/shared/minigames/crate-tower.ts";
import { createRandom } from "../src/shared/random.ts";
import { wantsToDrop } from "./careless-builder.ts";
import { badConnection, World } from "./network.ts";

/** Whole games take a while on a busy computer. */
const press: Input = { ...idle, jump: true };
const { buildSteps, stormSteps, waitSteps } = crateCraze;

type Rules = ReturnType<typeof createCrateCrazeRules>;

/** Plays by the hands of the test, and remembers everything on the way. */
class Round {
  readonly rules: Rules;
  pawns: readonly Pawn[];
  step = 0;

  constructor(figureCount = 2, seed = 1) {
    const random = createRandom(seed);
    this.rules = createCrateCrazeRules({ figureCount, random });
    this.pawns = this.rules.pawns;
  }

  siteOf(position = 0): Site {
    return this.rules.yard.siteAt(position, this.step);
  }

  /** @param input What everybody does who is not idle, by position. */
  pass(count: number, input: Record<number, Input> = {}): void {
    for (; count > 0; count--) {
      this.step++;
      const inputs = this.pawns.map((_, position) => input[position] ?? idle);
      this.pawns = this.rules.step(this.pawns, inputs, this.step);
    }
  }

  /** Lets go once the crate is about `aim` meters beside the foot. */
  dropAt(aim: number, position = 0): void {
    const isThere = () => {
      const site = this.siteOf(position);
      const x = findHookX(site, this.step + 1, 0);
      return site.phase === "HANGING" && Math.abs(x - aim) < 0.08;
    };
    for (let waited = 0; !isThere() && waited < 300; waited++) this.pass(1);
    this.pass(1, { [position]: press });
  }

  /** Until the next crate hangs on the hook. */
  waitForCrate(position = 0): void {
    do this.pass(1);
    while (this.siteOf(position).phase !== "HANGING" && this.step < 2000);
  }
}

describe("building", () => {
  test("a crate swings until somebody lets go, then it falls straight down", () => {
    const round = new Round();
    round.pass(waitSteps);
    expect(round.siteOf().phase).toBe("HANGING");
    const places = Array.from({ length: 60 }, () => {
      round.pass(1);
      return round.pawns[0]?.x ?? 0;
    });
    const foot = findFoot(0, 2).x;
    expect(Math.max(...places)).toBeGreaterThan(foot + 0.5);
    expect(Math.min(...places)).toBeLessThan(foot - 0.5);

    round.dropAt(0.1);
    const { x } = round.siteOf();
    expect(Math.abs(x - 0.1)).toBeLessThan(0.1);
    expect(round.pawns[0]?.velocityY).toBeLessThan(0);
    round.pass(12);
    const [crate] = round.siteOf().tower.crates;
    expect(crate?.offset).toBeCloseTo(x);
    // The figure came down with it and stands on top.
    const [pawn] = round.pawns;
    expect(pawn?.y).toBeCloseTo(crateSizes[crate?.kind ?? "TALL"].height, 1);
  });

  test("holding the key drops a single crate", () => {
    const round = new Round();
    round.pass(waitSteps);
    round.pass(200, { 0: press });
    expect(round.rules.yard.drops[0]).toHaveLength(1);
    round.pass(1);
    round.pass(1, { 0: press });
    expect(round.rules.yard.drops[0]).toHaveLength(2);
  });

  test("whoever lets go too early only loses that crate", () => {
    const round = new Round();
    round.waitForCrate();
    round.dropAt(0);
    round.waitForCrate();
    const before = round.siteOf().tower.crates.length;
    // Right at the turning point, far beside the tower.
    round.pass(1, { 0: press });
    round.pass(20);
    const site = round.siteOf();
    expect(site.tower.crates).toHaveLength(before);
    expect(site.collapse?.pieces).toHaveLength(1);
    expect(site.phase).toBe("WAITING");
    round.waitForCrate();
    expect(round.siteOf().number).toBe(2);
  });

  test("whoever loses a tower goes on with the next crate at once", () => {
    const round = new Round();
    while (!round.siteOf().collapse && !round.rules.isOver) {
      const isDropping = wantsToDrop(round.siteOf(), round.step + 1);
      round.pass(1, isDropping ? { 0: press } : {});
    }
    const { collapse, tower } = round.siteOf();
    expect(collapse?.side).toBe(1);
    expect(tower.crates).toHaveLength(collapse?.joint ?? -1);
    const lostAt = round.step;
    if (round.siteOf().phase !== "HANGING") round.waitForCrate();
    // A second and a half to get up again, and that is it.
    expect(round.step - lostAt).toBeLessThan(45);
    const drops = round.rules.yard.drops[0]?.length ?? 0;
    round.dropAt(0);
    expect(round.rules.yard.drops[0]).toHaveLength(drops + 1);
  });

  test("everybody gets the same crates, and two tall ones never follow", () => {
    for (let seed = 0; seed < 40; seed++) {
      const round = new Round(2, seed);
      // Lets go of everything as soon as possible.
      while (!round.rules.isOver) {
        round.pass(1, round.step % 2 ? { 0: press, 1: press } : {});
      }
      const { kinds, drops } = round.rules.yard;
      expect(kinds.length).toBeGreaterThan(drops[0]?.length ?? Infinity);
      expect(kinds.slice(0, 2)).not.toContain("TALL");
      expect(kinds.join()).not.toContain("TALL,TALL");
      expect(new Set(kinds).size).toBe(3);
    }
  });

  test("every drop is news for whoever compares the details", () => {
    const round = new Round();
    round.pass(waitSteps);
    const before = round.rules.details as CrateCrazeDetails;
    round.pass(1, { 1: press });
    expect(before.drops).toEqual([[], []]);
    const { drops } = round.rules.details as CrateCrazeDetails;
    expect(drops).toEqual([[], [round.step]]);
  });

  test("nobody touches the towers of the others", () => {
    const together = new Round(3, 5);
    const alone = new Round(3, 5);
    for (const round of [together, alone]) {
      for (let step = 0; step < 600; step++) {
        const isPressing = step % 47 === 0;
        const others = round === together && step % 31 === 0;
        round.pass(1, {
          0: others ? press : idle,
          1: isPressing ? press : idle,
          2: others ? press : idle,
        });
      }
    }
    expect(together.siteOf(1)).toEqual(alone.siteOf(1));
    expect(together.siteOf(0)).not.toEqual(alone.siteOf(0));
  });
});

describe("the wind", () => {
  const seeds = Array.from({ length: 60 }, (_, seed) => seed);

  test("is announced more than a second before anybody feels it", () => {
    for (const seed of seeds) {
      const round = new Round(2, seed);
      let known = 0;
      while (!round.rules.isOver) {
        round.pass(1);
        const { gusts } = round.rules.details as CrateCrazeDetails;
        for (const { startsAt } of gusts.slice(known)) {
          expect(startsAt - round.step).toBeGreaterThan(40);
          expect(startsAt - round.step).toBeLessThan(60);
        }
        known = gusts.length;
      }
      expect(known).toBe(5);
    }
  });

  test("comes at another time in every round, and always as a storm in the end", () => {
    const firstGusts = new Set<number>();
    for (const seed of seeds) {
      const round = new Round(2, seed);
      while (!round.rules.isOver) round.pass(1);
      const { gusts } = round.rules.yard;
      firstGusts.add(gusts[0]?.startsAt ?? 0);
      const winds = Array.from({ length: round.step }, (_, step) =>
        windAt(gusts, step),
      );
      const strongest = Math.max(...winds.slice(0, buildSteps));
      expect(Math.max(...winds.slice(buildSteps))).toBeGreaterThan(
        1.3 * strongest,
      );
      expect(winds.at(-1)).toBe(0);
    }
    expect(firstGusts.size).toBeGreaterThan(20);
  });
});

describe("the end", () => {
  test("whatever hangs on the hook when the time is up does not count", () => {
    const round = new Round();
    round.pass(buildSteps);
    expect(round.siteOf().phase).toBe("HANGING");
    round.pass(1, { 0: press });
    expect(round.siteOf().phase).toBe("DONE");
    round.pass(stormSteps - 1);
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.yard.drops[0]).toEqual([]);
    // Nobody hangs in the air anymore.
    expect(round.pawns[0]?.y).toBe(0);
  });

  test("whatever is in the air still counts", () => {
    const round = new Round();
    round.pass(buildSteps - 60);
    while (Math.abs(round.siteOf().x) > 0.2 || round.step < buildSteps - 20) {
      round.pass(1);
    }
    expect(round.step).toBeLessThan(buildSteps);
    round.pass(1, { 0: press });
    round.pass(40);
    expect(round.siteOf().tower.crates).toHaveLength(1);
    expect(round.siteOf().phase).toBe("DONE");
  });

  test("the highest tower wins, equal ones share the place", () => {
    const round = new Round(4);
    for (const [position, count] of [2, 0, 3, 0].entries()) {
      for (let crate = 0; crate < count; crate++) {
        if (round.siteOf(position).phase !== "HANGING") {
          round.waitForCrate(position);
        }
        round.dropAt(0, position);
      }
    }
    while (!round.rules.isOver) round.pass(1);
    expect(round.rules.rank()).toEqual([[2], [0], [1, 3]]);
  });

  test("one more crate beats every height, and then the higher tower wins", () => {
    const build = (...kinds: CrateKind[]) =>
      rateTower({
        crates: kinds.map((kind) => ({ kind, offset: 0, lean: 0 })),
        sway: 0,
        swaySpeed: 0,
      });
    expect(build("FLAT", "FLAT", "FLAT")).toBeGreaterThan(
      build("TALL", "TALL"),
    );
    expect(build("TALL", "FLAT")).toBeGreaterThan(build("FLAT", "FLAT"));
  });

  test("a tower that leans is less high than a straight one", () => {
    const straight = { kind: "USUAL", offset: 0, lean: 0 } as const;
    const crooked = { ...straight, lean: 0.12 };
    const measure = (crates: Site["tower"]["crates"]) =>
      measureTower({ crates, sway: 0, swaySpeed: 0 });
    expect(measure([straight, straight, straight])).toBe(150);
    expect(measure([straight, crooked, crooked])).toBeLessThan(150);
  });
});

/** Lets go whenever the crate is about where it should be. */
function buildSomehow(yard: Yard, position: number, step: number): Input {
  const site = yard.siteAt(position, step - 1);
  const aim = 0.25 * Math.sin(site.number * (position + 2));
  const isThere = Math.abs(findHookX(site, step, 0) - aim) < 0.12;
  return { ...idle, jump: isThere && site.phase === "HANGING" };
}

test.each([2, 3, 4, 5, 6])(
  "a page comes to the same towers from the drops alone (%i)",
  (figureCount) => {
    const { rules, pawns } = new Round(figureCount, figureCount);
    const page = new Yard(figureCount);
    let here = pawns;
    let there: readonly Pawn[] = createWaitingPawns(figureCount);
    for (let step = 1; step <= lastStep; step++) {
      const inputs = here.map((_, position) =>
        buildSomehow(rules.yard, position, step),
      );
      here = rules.step(here, inputs, step);
      const news = JSON.stringify(rules.details);
      page.learn(JSON.parse(news) as CrateCrazeDetails);
      there = there
        .map((pawn, position) =>
          movePawn(page, position, pawn, inputs[position] ?? idle, step),
        )
        .map((pawn) => unpackPawn(packPawn(pawn)));
      expect(there).toEqual(here);
    }
    // Somebody opens the page now, and has to think through all of it.
    const late = new Yard(figureCount);
    late.learn(rules.details as CrateCrazeDetails);
    let fallen = 0;
    for (const position of pawns.keys()) {
      const site = rules.yard.siteAt(position, lastStep);
      expect(late.siteAt(position, lastStep)).toEqual(site);
      if (site.collapse) fallen++;
    }
    expect(fallen).toBeGreaterThan(0);
  },
);

test("the news of a drop may be so old that a page has to start over", () => {
  const yard = new Yard(2);
  const kinds = ["USUAL", "USUAL", "USUAL"] as const;
  const news = { figureCount: 2, kinds, gusts: [], drops: [[38], []] };
  yard.learn({ ...news, drops: [[], []] });
  expect(yard.siteAt(0, 800).tower.crates).toHaveLength(0);
  yard.learn(news);
  const site = yard.siteAt(0, 800);
  expect(site.tower.crates).toHaveLength(1);
  const fresh = new Yard(2);
  fresh.learn(news);
  expect(fresh.siteAt(0, 800)).toEqual(site);
});

test("with 100 ms delay, the own crate falls where it was let go", () => {
  const figureCount = 2;
  const rules = createCrateCrazeRules({ figureCount, random: createRandom(8) });
  const yards = [new Yard(figureCount), new Yard(figureCount)];
  const world = new World({
    starts: createWaitingPawns(figureCount),
    arena: {
      server: rules.step,
      page: (player) => (pawns, inputs, step) =>
        pawns.map((pawn, position) =>
          movePawn(
            yards[player] as Yard,
            position,
            pawn,
            inputs[position] ?? idle,
            step,
          ),
        ),
    },
    conditions: badConnection,
  });
  const stepOf = (player: number) =>
    Math.round(world.pages[player]?.mirror.visibleSteps.own ?? 0);
  world.readInput = (player) => {
    const yard = yards[player] as Yard;
    return buildSomehow(yard, player, stepOf(player) + 1);
  };
  /** What the server has said, but no page has heard yet. */
  const underway: { at: number; news: CrateCrazeDetails }[] = [];
  let told = "";
  const run = (ms: number) => {
    for (const end = world.now + ms; world.now < end;) {
      world.run(10);
      const text = JSON.stringify(rules.details);
      if (text !== told) {
        const news = JSON.parse(text) as CrateCrazeDetails;
        underway.push({ at: world.now + badConnection.delayMs, news });
      }
      told = text;
      while (underway[0] && underway[0].at <= world.now) {
        const [{ news }] = underway as [(typeof underway)[number]];
        for (const yard of yards) yard.learn(news);
        underway.shift();
      }
    }
  };
  run(3000);
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  run(22_000);
  const drops = rules.yard.drops.flat();
  expect(drops.length).toBeGreaterThan(12);
  const wrong = corrections.filter((meters) => meters > 0.05);
  expect(wrong.length / corrections.length).toBeLessThan(0.03);
  // Everybody sees the same towers in the end.
  const { step } = world.room;
  for (const position of [0, 1]) {
    const { tower } = rules.yard.siteAt(position, step);
    for (const yard of yards) {
      expect(shapeOf(yard.siteAt(position, step).tower)).toEqual(
        shapeOf(tower),
      );
    }
  }
});
