import { expect, test } from "vitest";
import { createPipeBurstSounds } from "../../src/client/minigames/pipe-burst/sounds.ts";
import type { PipeBurstDetails } from "../../src/shared/minigames/pipe-burst.ts";
import { createPawn, type Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

/** The first pawn carries the pipe, and the second one struggles. */
function arrange(swing: number, marks: number[] = []): Pawn[] {
  return [
    {
      ...createPawn(-5, 0),
      ride: { gauges: [swing, 0], marks: [4, 0, 0, 0, 0, 0, 0] },
    },
    { ...createPawn(2, 1), ride: { gauges: [], marks } },
  ];
}

const calm = 30;

function open(details: PipeBurstDetails = { landings: [] }) {
  const show = listenToGame(
    createPipeBurstSounds(() => details),
    arrange(0),
  );
  show({ step: calm });
  return show;
}

test("the water never stops, and sounds different in a tank", () => {
  const show = open({
    landings: [
      { step: 100, side: 1, buck: 1 },
      { step: 300, side: 1, buck: 1 },
    ],
  });
  expect(show({ step: 90 }).loops).toEqual(["Rohrbruch water shoots out"]);
  const [first] = show({ step: 110, pawns: arrange(1) }).kept.slice(0, 1);
  show({ step: 200, pawns: arrange(0) });
  const [second] = show({ step: 310, pawns: arrange(1) }).kept.slice(0, 1);
  expect(first?.name).toBe("Rohrbruch tank");
  // As in every bottle: the fuller, the higher.
  expect(second?.options.pitch).toBeGreaterThan(
    first?.options.pitch ?? Infinity,
  );
});

test("the pipe grinds only while it moves", () => {
  const show = open();
  const listen = (step: number, swing: number) =>
    show({ step, pawns: arrange(swing) }).loops.includes(
      "Rohrbruch pipe grinds",
    );
  expect(listen(calm + 1, 0.1)).toBe(true);
  expect(listen(calm + 2, 0.1)).toBe(false);
});

test("it lands with a bang, and coughs if more comes afterwards", () => {
  const show = open({
    landings: [
      { step: 100, side: 1, buck: 1 },
      { step: 300, side: -1, buck: 1 },
    ],
  });
  show({ step: 99, pawns: arrange(0.9) });
  const bang = ["Rohrbruch pipe over a tank"];
  expect(show({ step: 100, pawns: arrange(1) }).names).toEqual(bang);
  expect(show({ step: 101, pawns: arrange(1) }).names).toEqual([]);
  // The second load is as large as the first one, and the third one is not.
  show({ step: 147, pawns: arrange(1) });
  expect(show({ step: 148, pawns: arrange(1) }).names).toEqual([]);
  show({ step: 299 });
  expect(show({ step: 300 }).names).toEqual(bang);
  show({ step: 347 });
  expect(show({ step: 348 }).names).toEqual(["Rohrbruch more pressure"]);
});

test("every ram rings once, the harder the louder", () => {
  const show = open();
  const ram = (step: number, strength: number) => {
    const { played } = show({
      step,
      pawns: arrange(0, [4, 0, 1, 12, strength, 0, 0]),
    });
    return played;
  };
  const [soft] = ram(calm + 1, 40);
  expect(ram(calm + 2, 40)).toEqual([]);
  show({ step: calm + 30, pawns: arrange(0) });
  const [hard] = ram(calm + 31, 100);
  expect([soft?.name, hard?.name]).toEqual(["Rohrbruch ram", "Rohrbruch ram"]);
  expect(hard?.options.volume).toBeGreaterThan(soft?.options.volume ?? 1);
});

test("whoever is washed away splashes once", () => {
  const show = open();
  const wash = (step: number, steps: number) =>
    show({ step, pawns: arrange(0, [4, 0, 0, 0, 0, 0, steps]) }).names;
  expect(wash(calm + 1, 27)).toEqual(["splash"]);
  expect(wash(calm + 2, 26)).toEqual([]);
});
