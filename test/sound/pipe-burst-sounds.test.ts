import { expect, test } from "vitest";
import { createPipeBurstSounds } from "../../src/client/minigames/pipe-burst/sounds.ts";
import {
  findSpout,
  type Network,
  pipeBurst,
  type PipeBurstDetails,
} from "../../src/shared/minigames/pipe-burst.ts";
import {
  createPawn,
  type Pawn,
  stepsPerSecond,
} from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const dry: Network = { swings: [0, 0, 0], waters: [0, 0, 0], tanks: [0, 0] };
const calm = 3 * stepsPerSecond;

/** The first pawn carries the network, and the second one may be in the water. */
function arrange(network: Partial<Network> = {}, isWet = false): Pawn[] {
  const { swings, waters, tanks } = { ...dry, ...network };
  return [
    {
      ...createPawn(-5, 0),
      ride: { gauges: [...swings, ...waters, ...tanks], marks: [4, 0, 0] },
    },
    {
      ...createPawn(2, 1),
      ride: { gauges: [], marks: [4, 0, isWet ? 1 : 0] },
    },
  ];
}

function open(details: PipeBurstDetails = { stops: [1, 0] }) {
  const show = listenToGame(
    createPipeBurstSounds(() => details),
    arrange(),
  );
  show({ step: calm });
  return show;
}

test("the spout squeaks exactly while it travels", () => {
  const details: PipeBurstDetails = { stops: [1, 0] };
  const show = open(details);
  let squeakCount = 0;
  for (let step = calm + 1; step < calm + 200; step++) {
    const { loops } = show({ step });
    const isMoving =
      findSpout(details, step).place !== findSpout(details, step - 1).place;
    expect(loops.includes("Rohrbruch spout")).toBe(isMoving);
    if (isMoving) squeakCount++;
  }
  const { travelSeconds } = pipeBurst;
  expect(squeakCount).toBeCloseTo(travelSeconds * stepsPerSecond, -1);
});

test("water sounds different in a tank than in the cellar", () => {
  const show = open();
  const waters = [0, 1, 0];
  expect(show({ step: calm + 1, pawns: arrange({ waters }) }).loops).toEqual([
    "Rohrbruch water shoots out",
  ]);
  const listen = (tank: number) => {
    const docked = arrange({ waters, swings: [0, 1, 0], tanks: [0, tank] });
    show({ step: calm + 40, pawns: docked });
    return show({ step: calm + 41, pawns: docked }).kept;
  };
  const [empty] = listen(5);
  const [full] = listen(80);
  expect(empty?.name).toBe("Rohrbruch tank");
  expect(full?.options.pitch).toBeGreaterThan(empty?.options.pitch ?? Infinity);
});

test("a pipe grinds while it is pushed, and lands in its drain once", () => {
  const show = open();
  const swing = (value: number, step: number) =>
    show({ step: calm + step, pawns: arrange({ swings: [0, value, 0] }) });
  expect(swing(0.6, 1).loops).toEqual(["Rohrbruch pipe grinds"]);
  expect(swing(0.6, 2).loops).toEqual([]);
  expect(swing(1, 3).names).toEqual(["Rohrbruch pipe in the drain"]);
  // It trembles because somebody pushes from the other side.
  expect(swing(0.95, 4).names).toEqual([]);
  expect(swing(1, 5).names).toEqual([]);
});

test("whoever gets wet splashes once for every bath", () => {
  const show = open();
  const bathe = (isWet: boolean, step: number) =>
    show({ step: calm + step, pawns: arrange({}, isWet) }).names;
  expect(bathe(true, 1)).toEqual(["splash"]);
  expect(bathe(true, 2)).toEqual([]);
  expect(bathe(false, 3)).toEqual([]);
  expect(bathe(true, 4)).toEqual([]);
  expect(bathe(true, 60)).toEqual(["splash"]);
});

test("the last water is announced once, and never too early", () => {
  // The page is ahead, and does not know yet what comes next.
  let details: PipeBurstDetails = { stops: [1, 0] };
  const show = listenToGame(
    createPipeBurstSounds(() => details),
    arrange(),
  );
  const turn =
    (pipeBurst.staySeconds + pipeBurst.travelSeconds) * stepsPerSecond;
  const begin = (number: number) =>
    pipeBurst.startsAt * stepsPerSecond + number * turn + 5;
  show({ step: begin(0) });
  expect(show({ step: begin(1) }).names).toEqual([]);
  details = { stops: [1, 0, 2, 1, 0, 2, 1] };
  const { stopCount } = pipeBurst;
  expect(show({ step: begin(stopCount - 2) }).names).toEqual([]);
  expect(show({ step: begin(stopCount - 1) }).names).toEqual([
    "Rohrbruch last water",
  ]);
  expect(show({ step: begin(stopCount - 1) + 1 }).names).toEqual([]);
});
