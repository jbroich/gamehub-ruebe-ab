import { expect, test } from "vitest";
import { createBulkyWasteSounds } from "../../src/client/minigames/bulky-waste/sounds.ts";
import {
  type BulkyWasteDetails,
  bulkyWaste,
  type Drop,
} from "../../src/shared/minigames/bulky-waste.ts";
import { createPawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

function listen(drop: Partial<Drop>, points: readonly number[] = [0, 0]) {
  const details: BulkyWasteDetails = {
    figureCount: 2,
    drops: [
      {
        ...{ id: 0, kind: "PIANO", x: 1, z: 0, window: 0 },
        ...{ thrownAt: 5, landsAt: 55 },
        ...drop,
      },
    ],
    loose: [],
    points: [0, 0],
    lastHits: [],
  };
  const yard = { details };
  const pawns = [createPawn(-3, 0), createPawn(3, 0)];
  const show = listenToGame(createBulkyWasteSounds(yard), pawns);
  const heard: string[] = [];
  for (let step = 1; step < 90; step++) {
    if (step === 60) yard.details = { ...details, points };
    for (const name of show({ step, seenStep: step, pawns }).names) {
      heard.push(`${step} ${name.replace("Sperrmüll ", "")}`);
    }
  }
  return heard;
}

test("junk whistles on its way down and crashes when it lands", () => {
  expect(listen({})).toEqual(["5 throw", "28 fall", "55 piano"]);
  expect(listen({ kind: "TUB" }).at(-1)).toBe("55 tub");
});

test("loot is either caught or falls apart", () => {
  const lostAt = 55 + bulkyWaste.graceSteps;
  expect(listen({ kind: "RADIO" })).toEqual(["5 throw", `${lostAt} shattered`]);
  const taken = { by: 0, step: 55 };
  expect(listen({ kind: "RADIO", taken }, [1, 0])).toEqual([
    "5 throw",
    "60 caught",
  ]);
});
