import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  bulkyWaste,
  lieDownInTime,
} from "../src/client/minigames/bulky-waste/bulky-waste.ts";
import {
  heave,
  hold,
  isVisible,
  poseDrop,
  poseLoose,
  poseThrow,
  sill,
} from "../src/client/minigames/bulky-waste/flight.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGameShot,
  fieldOfView,
} from "../src/client/scene/bulky-waste/bulky-waste-scenery.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import { bulkyWaste as server } from "../src/server/minigames/bulky-waste.ts";
import {
  type BulkyWasteDetails,
  bulkyWaste as bulkyWasteRules,
  createBulkyWasteRules,
  createYardMove,
  type Drop,
  findFlatSteps,
  findWindows,
  findYard,
} from "../src/shared/minigames/bulky-waste.ts";
import { createPawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, createWanderers, World } from "./network.ts";
import { watchGame } from "./watch-game.ts";

const piano: Drop = {
  id: 4,
  kind: "PIANO",
  x: 0,
  z: 0,
  window: 1,
  thrownAt: 0,
  landsAt: 50,
};
const details: BulkyWasteDetails = {
  figureCount: 3,
  drops: [piano],
  loose: [],
  points: [2, 0, 5],
  lastHits: [],
};
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 10,
  seenStep: 6,
  pawns: [createPawn(0, 0.4), createPawn(-4, 0), createPawn(4, 0)],
  winners: [],
};
const names = ["Mia", "Jonas", "Lena"];

describe("what the page says", () => {
  test("warns the own player once, and only in time", () => {
    const game = bulkyWaste.start(details, 3);
    game.join?.(0);
    const find = (step: number) =>
      game.findHappenings?.({ ...moment, step }, moment);
    expect(find(20)).toEqual([]);
    expect(find(35)).toEqual([{ kind: "WARN", position: 0, text: "Weg da!" }]);
    expect(find(36)).toEqual([]);
  });

  test("tells what lies on whom, and whose fault it is", () => {
    const hit = { step: 50, position: 0, kind: "PIANO" } as const;
    const tell = (lastHits: BulkyWasteDetails["lastHits"], step = 55) => {
      const game = bulkyWaste.start({ ...details, lastHits }, 3);
      return game.tellNews?.({ ...moment, step }, names);
    };
    expect(tell([])).toBe("");
    expect(tell([hit])).toBe("Mia liegt unterm Klavier.");
    expect(tell([{ ...hit, by: 2 }])).toBe("Lena schubst Mia unters Klavier!");
    expect(tell([{ ...hit, kind: "DIAPERS" }])).toBe("Mia ist voll Windeln.");
    expect(tell([hit], 120)).toBe("");
    const game = bulkyWaste.start({ ...details, lastHits: [hit] }, 3);
    const pawns = [{ ...createPawn(0, 0), ...{ flatSteps: 20 } }];
    const flat = { ...moment, step: 60, pawns };
    expect(game.describePawn(0, flat)).toBe("unterm Klavier");
    expect(game.findHappenings?.(flat, moment)).toEqual([
      { kind: "HIT", position: 0, text: "Plong!" },
    ]);
  });
});

test("everything flies from its window to its mark, and stays there", () => {
  const start = poseDrop(piano, 0, 4);
  expect(start).toMatchObject({ x: findWindows(4)[1], y: sill.height });
  expect(start.z).toBeCloseTo(-findYard(4).halfDepth - sill.behind);
  expect(poseDrop(piano, 50, 4)).toMatchObject({ x: 0, z: 0, spin: 0 });
  expect(poseDrop(piano, 50, 4).y).toBeCloseTo(0);
  expect(poseDrop(piano, 45, 4).y).toBeGreaterThan(0.4);
  expect(isVisible(piano, 60)).toBe(true);
  expect(isVisible(piano, 90)).toBe(false);
  const thing = { id: 1, kind: "GNOME", x: 2, z: 1, step: 0 } as const;
  const loose = { ...thing, from: { x: 0, z: 0 } };
  expect(poseLoose(loose, 99)).toMatchObject({ x: 2, y: 0, z: 1 });
  expect(poseLoose(loose, 8).y).toBeGreaterThan(1);
});

test("everybody sees who throws before it flies, and it still lands in time", () => {
  for (const figureCount of [4, 6]) {
    for (const pause of [bulkyWasteRules.firstFall, bulkyWasteRules.lastFall]) {
      const drop = { ...piano, thrownAt: 100, landsAt: 100 + pause };
      const poseAt = (since: number) =>
        poseThrow(drop, drop.thrownAt + since, figureCount);
      const window = poseDrop(drop, drop.thrownAt, figureCount);
      // Above the head, in front of the wall and upright.
      for (let since = heave.lifted; since <= heave.letsGo; since++) {
        const { x, y, z, spin } = poseAt(since);
        expect(x).toBe(window.x);
        expect(y).toBeCloseTo(sill.height + hold.up);
        expect(z).toBeCloseTo(window.z + hold.ahead);
        expect(spin).toBe(window.spin);
      }
      // From then on, it is where it has always been.
      for (let since = heave.caughtUp; since <= pause; since++) {
        const step = drop.thrownAt + since;
        expect(poseAt(since)).toEqual(poseDrop(drop, step, figureCount));
      }
      // Without a jump on the way there.
      for (let since = 1; since <= pause; since++) {
        const [one, other] = [poseAt(since - 1), poseAt(since)];
        expect(Math.hypot(one.y - other.y, one.z - other.z)).toBeLessThan(0.95);
      }
      expect(heave.caughtUp).toBeLessThan(pause * 0.65);
    }
  }
});

test("nobody else stands in the middle of a piano, only because they are late", () => {
  const yard = { details };
  const below = createPawn(0.3, 0.3);
  expect(lieDownInTime(below, yard, 45, 49)).toBe(below);
  expect(findFlatSteps(lieDownInTime(below, yard, 47, 51))).toBeGreaterThan(0);
  const besides = createPawn(2.4, 0);
  expect(lieDownInTime(besides, yard, 47, 51)).toBe(besides);
  // Whoever is about to get away does.
  const running = { ...createPawn(1.2, 0), velocityX: 5 };
  expect(lieDownInTime(running, yard, 46, 51)).toBe(running);
});

test("the page knows on its own who gets hit", () => {
  const rules = createBulkyWasteRules({
    figureCount: 3,
    random: createRandom(4),
  });
  const world = new World({
    starts: [...rules.pawns],
    conditions: badConnection,
    readInput: createWanderers(3, { shoveShare: 0.03 }),
    arena: {
      server: rules.step,
      page: () => createYardMove(() => rules.details, 3),
    },
  });
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  world.run(20_000);
  const large = corrections.filter((meters) => meters > 0.3);
  expect(large.length / Math.max(1, corrections.length)).toBeLessThan(0.08);
});

test.each([2, 4, 6])("cards and ranking tell the same (%i)", (figureCount) => {
  for (const seed of [1, 2]) {
    const watched = watchGame(server, bulkyWaste, { figureCount, seed });
    const values = watched.scores.map((score) => score?.value ?? 0);
    const [winners = []] = watched.ranking;
    for (const winner of winners) {
      expect(values[winner]).toBe(Math.max(...values));
    }
    const { lastHits } = watched.details as BulkyWasteDetails;
    expect(lastHits.length).toBeGreaterThanOrEqual(0);
    const hits = watched.happenings.filter(({ kind }) => kind === "HIT");
    expect(hits.length).toBeGreaterThan(0);
  }
});

test.each([2, 4, 5, 6])("the whole yard is in the picture (%i)", (count) => {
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
    const corner = placeOf(side * halfWidth, 0, halfDepth);
    expect(corner.x).toBeGreaterThan(0.012);
    expect(corner.x).toBeLessThan(0.988);
    // The cards of the players begin there.
    expect(corner.y).toBeLessThan(0.85);
  }
  // Below the title and the news, there is room for heads and their baskets.
  expect(placeOf(0, 2.2, 0.5 - halfDepth).y).toBeGreaterThan(
    count > 4 ? 0.19 : 0.17,
  );
  // Whoever throws something can be seen from the hips up, below the title,
  const wall = -halfDepth - sill.behind;
  expect(placeOf(0, sill.height, wall).y).toBeGreaterThan(0.24);
  expect(placeOf(0, sill.height + 1.4, wall).y).toBeGreaterThan(0.12);
  // and so can a whole piano above their head.
  const held = sill.height + hold.up;
  expect(placeOf(0, held + 1.4, wall + hold.ahead).y).toBeGreaterThan(0.01);
  const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
  expect(size).toBeGreaterThan(count > 4 ? 0.13 : 0.16);
});
