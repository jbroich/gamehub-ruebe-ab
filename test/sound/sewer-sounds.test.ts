import { expect, test } from "vitest";
import { createSewerSounds } from "../../src/client/minigames/sewer/sounds.ts";
import {
  Canal,
  createSewerPawns,
  findRowZ,
  type ObstacleKind,
} from "../../src/shared/minigames/sewer.ts";
import { listenToGame } from "./listen-to-game.ts";

const seed = 11;
const figureCount = 4;
const pawns = createSewerPawns(seed, figureCount);
const names: Readonly<Record<ObstacleKind, string>> = {
  PIPE: "Kanalratte pipe",
  BEAM: "Kanalratte beam",
  FATBERG: "Kanalratte fatberg",
  RATS: "Kanalratte rats",
};

test("everything is heard once, in the moment in which it goes by", () => {
  const canal = new Canal(seed, figureCount);
  const show = listenToGame(createSewerSounds(canal), pawns);
  const ownZ = findRowZ(0);
  const heard: string[] = [];
  const passed = new Map<number, string>();
  for (let step = 1; step <= 30 * 30; step++) {
    heard.push(...show({ step }).names);
    for (const { id, kind, z } of canal.obstaclesAt(step)) {
      if (z >= ownZ && !passed.has(id)) passed.set(id, names[kind]);
    }
    expect(heard).toHaveLength(passed.size);
  }
  expect(heard.toSorted()).toEqual([...passed.values()].toSorted());
  expect(heard.length).toBeGreaterThan(10);
});

test("the ride can be heard before the first obstacle, and nobody walks", () => {
  const canal = new Canal(seed, figureCount);
  const sounds = createSewerSounds(canal);
  const show = listenToGame(sounds, pawns);
  expect(show({ step: 0 }).loops).toEqual([]);
  expect(show({ step: 10 }).loops).toEqual(["Kanalratte ride"]);
  expect(sounds.hasSteps).toBe(false);
});

test("a hit rings, and whoever is out goes for a swim", () => {
  const canal = new Canal(seed, figureCount);
  const show = listenToGame(createSewerSounds(canal), pawns);
  const hit = pawns.map((pawn, position) =>
    position === 1 ? { ...pawn, velocityZ: 6 } : pawn,
  );
  show({ step: 5 });
  expect(show({ step: 6, pawns: hit }).names).toEqual(["Kanalratte bump"]);
  expect(show({ step: 7, pawns: hit }).names).toEqual([]);
  const out = hit.map((pawn, position) =>
    position === 1 ? { ...pawn, y: -0.1 } : pawn,
  );
  expect(show({ step: 8, pawns: out }).names).toEqual(["splash"]);
});
