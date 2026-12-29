import { expect, test } from "vitest";
import { flySwatter } from "../src/client/minigames/fly-swatter/fly-swatter.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { flySwatter as server } from "../src/server/minigames/fly-swatter.ts";
import {
  createSwatters,
  type FlySwatterDetails,
  outcomes,
} from "../src/shared/minigames/fly-swatter.ts";
import type { Pawn } from "../src/shared/movement.ts";
import { watchGame } from "./watch-game.ts";

const nothing: FlySwatterDetails = {
  figureCount: 4,
  insects: [],
  kills: [],
  holes: [],
};

function showAt(step: number, marks?: readonly number[]): Moment {
  const pawns = createSwatters(4).map((pawn, position): Pawn =>
    position === 0 && marks ? { ...pawn, ride: { gauges: [], marks } } : pawn,
  );
  return {
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step - 5,
    pawns,
    winners: [],
  };
}

test("points appear when somebody sees the strike, not when it is known", () => {
  const round = flySwatter.start(nothing, 4);
  round.join?.(0);
  const kill = { kind: "BLUEBOTTLE", step: 100, x: 0, z: 0 } as const;
  const kills = [
    { ...kill, by: 0 },
    { ...kill, by: 1 },
  ];
  round.update({ ...nothing, kills });
  const read = (step: number) =>
    [0, 1].map((one) => round.readScore?.(one, showAt(step))?.value);
  expect(read(99)).toEqual([0, 0]);
  expect(read(101)).toEqual([3, 0]);
  expect(read(106)).toEqual([3, 3]);
  const news = round.findHappenings?.(showAt(100), showAt(99));
  expect(news).toMatchObject([{ kind: "TAKE", position: 0, text: "Brummer!" }]);
});

test("everything that happens to somebody is told once", () => {
  const round = flySwatter.start(nothing, 4);
  const find = (outcome: number) => {
    const [before, now] = [showAt(10), showAt(11, [5, outcome, 0, 0, 0, 1])];
    expect(round.findHappenings?.(now, now)).toEqual([]);
    return round.findHappenings?.(now, before)[0]?.text;
  };
  expect(outcomes.map((_, index) => find(index + 1))).toEqual([
    undefined,
    "Platsch!",
    "Klack!",
    "Stich!",
  ]);
});

test("the arrow leads to a fly, but never to one next to a wasp", () => {
  const sit = { landsAt: 0, from: 0, z: 0 };
  const round = flySwatter.start(nothing, 4);
  round.update({
    ...nothing,
    insects: [
      { ...sit, id: 0, kind: "FLY", x: -3 },
      { ...sit, id: 1, kind: "WASP", x: -2.2 },
      { ...sit, id: 2, kind: "FLY", x: 3 },
    ],
  });
  expect(round.findTarget?.(0, showAt(50))?.[0]).toBe(3);
});

test.each([3, 6])("whoever wins also has the best number (%i)", (count) => {
  const game = watchGame(server, flySwatter, { figureCount: count, seed: 2 });
  const values = game.scores.map((score) => score?.value ?? 0);
  const [winners = []] = game.ranking;
  for (const winner of winners) {
    expect(values[winner]).toBe(Math.max(...values));
  }
  expect(new Set(game.happenings.map(({ kind }) => kind))).toContain("LOSE");
});
