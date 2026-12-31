import { describe, expect, test } from "vitest";
import { minigames } from "../src/server/minigames/list.ts";
import { type GagKind, gagKinds, gags, gagSteps } from "../src/shared/gags.ts";
import { gagFields } from "../src/shared/minigames/gag-fields.ts";
import {
  type GagDrop,
  GagRain,
  gagRain,
  pickUpGags,
  readGags,
} from "../src/shared/minigames/gag-rain.ts";
import {
  createPawn,
  idle,
  type Input,
  movePawns,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { playRound, range } from "./bots.ts";

const arena = { halfWidth: 20, halfDepth: 20, edge: "WALL" } as const;
const shoving: Input = { ...idle, shove: true };

/** Two or more in a row to the right, the first one with a gag in the hands. */
function lineUp(kind: GagKind, ...places: readonly number[]): Pawn[] {
  const [first, ...others] = places.map((x) => createPawn(x, 0));
  if (!first) throw new Error("There is nobody");
  const holder = { ...first, facingX: 1, facingZ: 0, gag: { id: 7, kind } };
  return [holder, ...others];
}

function run(
  pawns: readonly Pawn[],
  steps: number,
  inputAt: (step: number, position: number) => Input,
): Pawn[] {
  return range(steps).reduce<Pawn[]>(
    (before, step) =>
      movePawns(
        before,
        before.map((_, position) => inputAt(step, position)),
        arena,
      ),
    [...pawns],
  );
}

const shoveOnce = (step: number, position: number) =>
  step === 0 && position === 0 ? shoving : idle;

describe("what a gag does", () => {
  test("the glove reaches somebody far away, but only one of them", () => {
    const after = run(lineUp("GLOVE", 0, 4), 40, shoveOnce);
    expect(after[1]?.x).toBeGreaterThan(8);
    const both = run(lineUp("GLOVE", 0, 3, 4.5), 1, shoveOnce);
    expect(both.map(({ shovedBy }) => shovedBy)).toEqual([
      undefined,
      0,
      undefined,
    ]);
    expect(after[0]?.gag).toBeUndefined();
  });

  test("the glove stays where it is as long as nobody is in reach", () => {
    const after = run(lineUp("GLOVE", 0, gags.gloveReach + 1), 30, shoveOnce);
    expect(after[0]?.gag).toEqual({ id: 7, kind: "GLOVE" });
    expect(after[1]?.x).toBe(gags.gloveReach + 1);
  });

  test("the bucket goes over, and inside, left is right", () => {
    const start = run(lineUp("BUCKET", 0, 1.3), 1, shoveOnce);
    expect(start[0]?.gag).toBeUndefined();
    expect(start[1]?.gag).toMatchObject({ kind: "BUCKET" });
    const landed = run(start, 30, () => idle);
    const before = landed[1]?.x ?? NaN;
    const right: Input = { ...idle, x: 1 };
    expect(run(landed, 10, () => right)[1]?.x).toBeLessThan(before - 1);
    const free = run(start, gagSteps.BUCKET + 1, () => idle);
    expect(free[1]?.gag).toBeUndefined();
    const place = free[1]?.x ?? NaN;
    expect(run(free, 10, () => right)[1]?.x).toBeGreaterThan(place + 1);
  });

  test("beans blow away everybody around, wherever they are", () => {
    const [eater, ...others] = lineUp("BEANS", 0, 2, -2, 9);
    const after = run([eater as Pawn, ...others], 30, shoveOnce);
    expect(after[1]?.x).toBeGreaterThan(4);
    expect(after[2]?.x).toBeLessThan(-4);
    expect(after[3]?.x).toBe(9);
  });

  test("with chili, nobody can stand still, and everybody is faster", () => {
    const [pawn] = lineUp("CHILI", 0);
    const burning = {
      ...(pawn as Pawn),
      gag: { id: 1, kind: "CHILI", stepsLeft: 60 },
    } as const;
    const [runner] = run([burning], 30, () => idle);
    const [walker] = run([createPawn(0, 0)], 30, () => ({ ...idle, x: 1 }));
    expect(runner?.x).toBeGreaterThan((walker?.x ?? Infinity) * 1.4);
  });

  test("a giant runs over everybody, and nobody shoves it away", () => {
    const [pawn] = lineUp("MANURE", 0);
    const giant = {
      ...(pawn as Pawn),
      gag: { id: 1, kind: "MANURE", stepsLeft: 90 },
    } as const;
    const right = (_: number, position: number) =>
      position === 0 ? { ...idle, x: 1 } : idle;
    const after = run([giant, createPawn(2.5, 0)], 40, right);
    expect(after[1]?.x).toBeGreaterThan(4.5);
    expect(after[0]?.staggerSteps).toBe(0);
    const attacked = run([giant, createPawn(1.3, 0)], 1, (_, position) =>
      position === 1 ? { ...shoving, x: -1 } : idle,
    );
    expect(attacked[0]).toMatchObject({ staggerSteps: 0, nudgedBy: 1 });
  });
});

describe("the rain", () => {
  const drop = { id: 3, x: 0, z: 0, landsAt: 10, leavesAt: 90 } as const;
  const glove: GagDrop = { ...drop, kind: "GLOVE" };

  test("whoever is closest gets it, and nobody has two", () => {
    const pawns = [createPawn(0.8, 0), createPawn(-0.5, 0), createPawn(3, 0)];
    expect(pickUpGags(pawns, [glove], 9)).toEqual(pawns);
    const [far, near, away] = pickUpGags(pawns, [glove], 10);
    expect(near?.gag).toEqual({ id: 3, kind: "GLOVE" });
    expect([far?.gag, away?.gag]).toEqual([undefined, undefined]);
    const other: GagDrop = { ...drop, id: 4, kind: "BUCKET" };
    const again = pickUpGags([near as Pawn], [other], 11);
    expect(again[0]?.gag).toMatchObject({ id: 3 });
  });

  test("everything comes down inside, and in every kind", () => {
    for (const [id, findField] of Object.entries(gagFields)) {
      const kinds = new Set<GagKind>();
      for (const figureCount of [2, 3, 4, 5, 6]) {
        const field = findField(figureCount);
        const rain = new GagRain(field, figureCount, createRandom(figureCount));
        const pawns = range(figureCount).map((x) => createPawn(x - 2, 0));
        for (const step of range(4000)) {
          rain.fall(pawns, step);
          expect(rain.drops.length).toBeLessThanOrEqual(3);
          for (const { x, z, kind } of rain.drops) {
            kinds.add(kind);
            expect(Math.abs(x), id).toBeLessThan(field.halfWidth - 0.5);
            expect(Math.abs(z), id).toBeLessThan(field.halfDepth - 0.5);
            expect(field.isBlocked?.({ x, z }) ?? false).toBe(false);
          }
        }
      }
      expect(kinds.size, id).toBe(gagKinds.length);
    }
  });

  test("falls only into games that everybody plays for themselves", () => {
    const wet = minigames.filter(({ id }) => id in gagFields);
    expect(wet).toHaveLength(Object.keys(gagFields).length);
    expect(new Set(wet.map(({ kind }) => kind))).toEqual(new Set(["EVERYONE"]));
  });

  test("begins once everybody knows the game", () => {
    const rain = new GagRain(
      { halfWidth: 5, halfDepth: 5 },
      4,
      createRandom(1),
    );
    for (const step of range(gagRain.firstStep)) rain.fall([], step);
    expect(rain.drops).toEqual([]);
    rain.fall([], gagRain.firstStep);
    expect(rain.drops).toHaveLength(1);
  });
});

test.each(Object.keys(gagFields))("bots have fun with it in %s", (id) => {
  const game = minigames.find((one) => one.id === id);
  if (!game) throw new Error(`There is no ${id}`);
  const seen = new Set<GagKind>();
  for (const seed of range(12)) {
    playRound({
      game,
      seed,
      strengths: ["AVERAGE", "AVERAGE", "AVERAGE", "AVERAGE"],
      watch: (after) => {
        for (const { gag } of after) {
          if (gag?.stepsLeft !== undefined) seen.add(gag.kind);
        }
      },
    });
  }
  // Not only picked up, but also used.
  expect([...seen].toSorted()).toEqual([...gagKinds].toSorted());
});

test("pages learn about it from the details, without losing any others", () => {
  const game = minigames.find(({ id }) => id === "frying-pan");
  const round = game?.create({ figureCount: 4, random: createRandom(3) });
  if (!round) throw new Error("There is no frying pan");
  const { rules } = round;
  expect(readGags(rules.details)).toEqual([]);
  expect(rules.details).toMatchObject({ figureCount: 4, spots: [] });
  let { pawns } = rules;
  for (const step of range(gagRain.firstStep)) {
    pawns = rules.step(pawns, [], step + 1);
  }
  expect(readGags(rules.details)).toHaveLength(1);
  // Nothing new is not sent again.
  expect(rules.details).toBe(rules.details);
});
