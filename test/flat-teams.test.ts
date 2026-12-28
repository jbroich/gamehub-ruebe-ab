import { expect, test } from "vitest";
import {
  drawFlatPawn,
  type FlatMoment,
  type Projection,
} from "../src/client/minigames/frame/flat-picture.ts";
import type { Team } from "../src/client/minigames/minigame.ts";
import { createPawn } from "../src/shared/movement.ts";

const projection: Projection = {
  pixelsPerMeter: 60,
  toX: (x) => 60 * x,
  toY: (z) => 60 * z,
};

/** Paper that only remembers which dashes were drawn on it. */
function drawEverybody(teams?: readonly Team[]): number[][][] {
  let dashes: number[][] = [];
  const paper = new Proxy(
    {},
    {
      get: (_, name) =>
        name === "setLineDash"
          ? (dash: number[]) => dashes.push(dash)
          : () => undefined,
      set: () => true,
    },
  ) as CanvasRenderingContext2D;
  const pawns = [0, 1, 2, 3].map((x) => createPawn(x, 0));
  const contenders = pawns.map((_, character) => ({ character, name: "Mia" }));
  const moment = { pawns, contenders, own: 0, teams } as unknown as FlatMoment;
  return pawns.map((_, position) => {
    dashes = [];
    drawFlatPawn(paper, projection, moment, position, 0);
    return dashes;
  });
}

const teamOf = (...positions: number[]) => ({ positions }) as unknown as Team;

test("the second team has dashes on paper, too", () => {
  const drawn = drawEverybody([teamOf(0, 2), teamOf(1, 3)]);
  expect(drawn.map((dashes) => dashes.length)).toEqual([0, 1, 0, 1]);
});

test("one against all others needs no rings", () => {
  const drawn = drawEverybody([teamOf(0), teamOf(1, 2, 3)]);
  expect(drawn.flat()).toEqual([]);
});

test("nothing shows as long as nobody knows of any teams", () => {
  expect(drawEverybody().flat()).toEqual([]);
});
