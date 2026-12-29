import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  countBeats,
  findPotatoPlace,
} from "../src/client/minigames/hot-potato/flight.ts";
import { hotPotato as look } from "../src/client/minigames/hot-potato/hot-potato.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGameShot,
  fieldOfView,
} from "../src/client/scene/hot-potato/hot-potato-scenery.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import { hotPotato } from "../src/server/minigames/hot-potato.ts";
import {
  createHotPotatoPawns,
  findYard,
  type HotPotatoDetails,
  hotPotato as rules,
  type Potato,
} from "../src/shared/minigames/hot-potato.ts";
import { watchGame } from "./watch-game.ts";

const potato: Potato = {
  id: 0,
  spitAt: 10,
  passes: [
    { step: 38, to: 2 },
    { step: 90, to: 1, from: 2 },
  ],
  burst: { step: 200, position: 1, splashed: [0] },
};
const details: HotPotatoDetails = {
  figureCount: 3,
  batch: 1,
  potatoes: [potato],
  heat: [0, 70, 10],
};
const names = ["Mia", "Jonas", "Lena"];
const at = (seenStep: number): Moment => ({
  phase: "PLAYING",
  startsIn: 0,
  step: seenStep + 5,
  seenStep,
  pawns: createHotPotatoPawns(3),
  winners: [],
});

describe("what the page says", () => {
  const game = look.start(details, 3);

  test("who has it, who gets it and who had it for too long", () => {
    const describe = (step: number) =>
      [0, 1, 2].map((position) => game.describePawn(position, at(step)));
    expect(describe(20)).toEqual(["", "", "kriegt sie gleich"]);
    expect(describe(60)).toEqual(["", "", "hat die Knolle!"]);
    expect(describe(100)).toEqual(["", "hat die Knolle!", ""]);
    expect(describe(210)).toEqual(["", "ist Püree", ""]);
  });

  test("how hot everybody is, and that less is better", () => {
    expect(game.readScore?.(1, at(60))).toEqual({
      value: 70,
      text: "70°",
      isLowBest: true,
    });
  });

  test("everything that happens, once", () => {
    const find = (step: number) =>
      game.findHappenings?.(at(step), at(step - 1)) ?? [];
    expect(find(38)).toEqual([{ kind: "TAKE", position: 2, text: "Heiß!" }]);
    expect(find(39)).toEqual([]);
    expect(find(90)).toEqual([
      { kind: "HIT", position: 1, by: 2, text: "Heiß!" },
    ]);
    expect(find(200)).toEqual([
      { kind: "HIT", position: 1, text: "PLATSCH!" },
      { kind: "HIT", position: 0 },
    ]);
    expect(game.tellNews?.(at(199), names)).toBe("");
    expect(game.tellNews?.(at(201), names)).toBe("PLATSCH! Jonas ist Püree.");
  });

  test("whoever has it sees the way to the closest one without it", () => {
    expect(game.findTarget?.(1, at(60))).toBeUndefined();
    expect(game.findTarget?.(2, at(60))).toBeDefined();
  });
});

test("it flies out of the fire, then from hand to hand, and is gone", () => {
  expect(findPotatoPlace(potato, 9)).toEqual({ kind: "GONE" });
  expect(findPotatoPlace(potato, 24)).toEqual({
    kind: "FLYING",
    to: 2,
    share: 0.5,
  });
  expect(findPotatoPlace(potato, 60)).toEqual({ kind: "HELD", by: 2 });
  expect(findPotatoPlace(potato, 93)).toMatchObject({ from: 2, to: 1 });
  expect(findPotatoPlace(potato, 200)).toEqual({ kind: "GONE" });
});

test("it hisses faster and faster, but never tells when it bursts", () => {
  const during = (from: number) =>
    countBeats(potato, 38 + from + 30) - countBeats(potato, 38 + from);
  expect(during(60)).toBeGreaterThan(during(0));
  expect(during(110)).toBeGreaterThan(during(60));
  const { leastBurnSteps } = rules;
  expect(during(leastBurnSteps)).toBeCloseTo(during(leastBurnSteps + 50));
});

test("whoever wins has the smallest number on their card", () => {
  const {
    details: played,
    end,
    ranking,
  } = watchGame(hotPotato, look, {
    figureCount: 4,
    seed: 3,
  });
  const round = look.start(played, 4);
  const scores = [0, 1, 2, 3].map(
    (position) => round.readScore?.(position, end)?.value ?? -1,
  );
  const [best = []] = ranking;
  expect(scores[best[0] ?? -1]).toBe(Math.min(...scores));
});

test.each([2, 4, 6])("the whole yard is in the picture (%i)", (count) => {
  const { halfWidth, halfDepth } = findYard(count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(count));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  for (const side of [-1, 1]) {
    for (const z of [-halfDepth, halfDepth]) {
      const corner = placeOf(side * (halfWidth - 0.5), 0, z);
      expect(corner.x).toBeGreaterThan(0.015);
      expect(corner.x).toBeLessThan(0.985);
      // The cards of the players begin there.
      expect(corner.y).toBeLessThan(0.86);
    }
    // Whoever holds one above their head at the fence is still below the title.
    const potatoAt = placeOf(side * halfWidth, 3, 0.5 - halfDepth);
    expect(potatoAt.y).toBeGreaterThan(0.14);
  }
  const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
  expect(size).toBeGreaterThan(count > 4 ? 0.148 : 0.18);
});
