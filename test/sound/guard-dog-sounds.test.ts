import { describe, expect, test } from "vitest";
import { createGuardDogSounds } from "../../src/client/minigames/guard-dog/sounds.ts";
import {
  createGuardDogPawns,
  createGuardDogRules,
  guardDog,
  lastStep,
} from "../../src/shared/minigames/guard-dog.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { listenToGame } from "./listen-to-game.ts";

const right: Input = { ...idle, x: 1 };
const left: Input = { ...idle, x: -1 };

type Steer = (position: number) => Input;

/** Plays by the real rules, and hears every step of it. */
function startRound(
  figureCount = 4,
  places: Readonly<Record<number, Partial<Pawn>>> = {},
) {
  const rules = createGuardDogRules({ figureCount, random: createRandom(1) });
  const { yard } = rules;
  const { halfWidth, halfDepth } = yard.plan;
  let pawns = rules.pawns.map((pawn, position): Pawn => ({
    ...pawn,
    // Whoever does not matter waits in a corner, far away from everything.
    ...(position >= yard.dogCount && {
      x: halfWidth - 0.5 - 1.05 * (position - yard.dogCount),
      z: halfDepth - 0.5,
    }),
    ...places[position],
  }));
  const show = listenToGame(createGuardDogSounds(yard), pawns);
  const names: string[] = [];
  let step = 0;
  show({ step });
  return {
    yard,
    names,
    pawn: (position: number) => pawns[position] as Pawn,
    pass(count: number, steer: Steer = () => idle) {
      let loops: string[] = [];
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((_, position) => steer(position));
        pawns = rules.step(pawns, inputs, step);
        const heard = show({ step, seenStep: step, pawns });
        names.push(...heard.names.map((name) => name.slice(11)));
        ({ loops } = heard);
      }
      return loops;
    },
  };
}

const only =
  (wanted: number, input: Input): Steer =>
  (position) =>
    position === wanted ? input : idle;

/** Without those that come now and then. */
const withoutBarks = (names: readonly string[]) =>
  names.filter((name) => name !== "bark");

describe("a dog", () => {
  test("snaps, and it is heard whether there was somebody", () => {
    const alone = startRound();
    alone.pass(1, only(0, { ...idle, shove: true }));
    expect(alone.names).toEqual(["jaws"]);

    const { pass, names } = startRound(4, {
      0: { x: 0, z: -1, facingX: 1, facingZ: 0 },
      1: { x: 0.9, z: -1 },
    });
    pass(1, only(0, { ...idle, shove: true }));
    pass(3);
    expect(names).toEqual(
      expect.arrayContaining(["jaws", "bite", "bark", "bark"]),
    );
    expect(names).toHaveLength(4);
  });

  test("rattles while it runs, and yelps where the chain ends", () => {
    const { pass, pawn, names } = startRound();
    expect(pass(1)).toEqual([]);
    expect(pass(8, only(0, right))).toEqual(["Kettenhund chain"]);
    while (pawn(0).staggerSteps === 0) pass(1, only(0, right));
    expect(withoutBarks(names)).toEqual(["end of the chain", "yelp"]);
  });

  test("wraps its chain around a hydrant", () => {
    const { pass, pawn, names } = startRound(4, { 0: { x: -1.5, z: 1.4 } });
    while (!pawn(0).leash?.length) pass(1, only(0, right));
    expect(withoutBarks(names)).toEqual(["chain around a tree"]);
  });

  test("two of them get knotted only once", () => {
    const { pass, names } = startRound(6, {
      0: { x: -1, z: -0.8 },
      1: { x: 1, z: 0.2 },
    });
    pass(20, (position) =>
      position === 0 ? right : position === 1 ? left : idle,
    );
    expect(names.filter((name) => name === "knot")).toHaveLength(1);
  });

  test("barks now and then, but nobody gets annoyed", () => {
    const { pass, names } = startRound(6);
    pass(lastStep - 1);
    const minutes = lastStep / stepsPerSecond / 60;
    expect(names).toEqual(names.map(() => "bark"));
    expect(names.length / minutes).toBeGreaterThan(15);
    expect(names.length / minutes).toBeLessThan(45);
  });
});

test("a dog that bites all the time does not bark all the time", () => {
  const { yard } = startRound();
  const pawns = createGuardDogPawns(4);
  const show = listenToGame(createGuardDogSounds(yard), pawns);
  const names: string[] = [];
  for (let step = 1; step <= 300; step++) {
    const staggerSteps = guardDog.biteSteps - (step % 10);
    const bitten = pawns.map((pawn, position) =>
      position === 1 ? { ...pawn, staggerSteps } : pawn,
    );
    names.push(...show({ step, pawns: bitten }).names);
  }
  const countOf = (wanted: string) =>
    names.filter((name) => name === `Kettenhund ${wanted}`).length;
  expect(countOf("bite")).toBeGreaterThan(20);
  expect(countOf("bark")).toBeLessThanOrEqual(8);
});

describe("a thief", () => {
  test("pulls a sausage off, and brings it to a barrow", () => {
    const { yard, pass, pawn, names } = startRound(4, {
      1: { x: 2.8, z: 0.9 },
    });
    expect(yard.findTree(pawn(1))).toBe(1);
    pass(guardDog.pullSteps - 1);
    expect(withoutBarks(names)).toEqual([]);
    pass(1);
    expect(withoutBarks(names)).toEqual(["sausage"]);
    while (yard.stolen === 0) pass(1, only(1, { ...idle, x: 1, z: 0.6 }));
    expect(withoutBarks(names)).toEqual(["sausage", "barrow"]);
  });

  test("trips over a chain, which is no bite", () => {
    const { pass, names } = startRound(4, {
      0: { x: 5, z: -2.6 },
      1: { x: 2.5, z: -2 },
    });
    pass(20, only(1, { ...idle, z: -1 }));
    expect(names).toContain("trip");
    expect(names).not.toContain("bite");
  });
});

test("a page that opens later does not count all the sausages", () => {
  const { yard, pass, names } = startRound();
  yard.details = { ...yard.details, barrows: [3, 5] };
  const show = listenToGame(createGuardDogSounds(yard), []);
  expect(show({ step: 200 }).names).toEqual([]);
  pass(1);
  expect(names.filter((name) => name === "barrow")).toHaveLength(8);
});
