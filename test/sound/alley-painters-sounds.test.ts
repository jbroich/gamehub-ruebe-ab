import { expect, test } from "vitest";
import { createAlleyPaintersSounds } from "../../src/client/minigames/alley-painters/sounds.ts";
import {
  alleyPainters,
  createAlleyMove,
} from "../../src/shared/minigames/alley-painters.ts";
import { createPawn, idle, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

test("a bucket is heard once when it is emptied, and once when it is full", () => {
  const move = createAlleyMove(2);
  let pawns: Pawn[] = [createPawn(-0.6, 0), createPawn(0.6, 0)];
  const show = listenToGame(createAlleyPaintersSounds(), pawns);
  const heard: string[] = [];
  for (let step = 1; step <= 80; step++) {
    pawns = move(pawns, [{ ...idle, shove: step === 1 }, idle], step);
    heard.push(...show({ step, seenStep: step, pawns }).names);
  }
  expect(heard.toSorted()).toEqual([
    "Gassenmaler drenched",
    "Gassenmaler refilled",
    "small splash",
  ]);
});

test("only a bucket on its way leaks, and the thunder comes before the end", () => {
  const pawns = [createPawn(-3, 0), createPawn(3, 0)];
  const show = listenToGame(createAlleyPaintersSounds(), pawns);
  const running = pawns.map((pawn) => ({ ...pawn, velocityX: 4 }));
  expect(show({ step: 10, pawns }).kept).toEqual([]);
  expect(show({ step: 11, pawns: running }).kept).toHaveLength(1);
  const { lastStep } = alleyPainters;
  const names = [170, 149].flatMap(
    (left) => show({ step: lastStep - left, pawns }).names,
  );
  expect(names).toEqual(["Gassenmaler thunder"]);
});
