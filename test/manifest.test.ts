import { expect, test } from "vitest";
import manifest from "../manifest.json" with { type: "json" };
import { fewestPlayers } from "../src/server/session.ts";
import { rules } from "../src/shared/board.ts";
import { gang } from "../src/shared/gang.ts";

test("the hub always finds the newest image", () => {
  // Another tag would need a new manifest and a submission for every change.
  expect(manifest.image.split(":")[1]).toBe("latest");
});

test("the hub lets in as many players as the game has room for", () => {
  expect(manifest.minPlayers).toBe(fewestPlayers);
  expect(manifest.maxPlayers).toBe(rules.mostFigures);
  expect(gang.length).toBeGreaterThanOrEqual(manifest.maxPlayers);
});
