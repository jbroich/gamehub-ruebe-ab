import { describe, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { unpackPawn, type InputMessage } from "../src/shared/messages.ts";
import { idle } from "../src/shared/movement.ts";
import { startGame } from "./game.ts";

const right = { ...idle, x: 1 };

/** Two players who already see their pawns. */
async function startPlaying() {
  const game = await startGame();
  const mia = await game.join(1);
  const jonas = await game.join(2);
  await mia.sees({ canStart: true });
  mia.send({ type: "START" });
  await jonas.sees({ name: "PLAYING" });
  return { ...game, mia, jonas };
}

type Player = Awaited<ReturnType<typeof startPlaying>>["mia"];

const inputFor = (step: number, input = right): InputMessage => ({
  type: "INPUT",
  step,
  seenStep: 0,
  ...input,
});

function snapshotsOf({ received }: Player) {
  return received.filter((message) => message.type === "SNAPSHOT");
}

function pawnsSeenBy(player: Player) {
  return snapshotsOf(player).at(-1)?.pawns.map(unpackPawn);
}

/** Waits until the server has read everything the player sent. */
async function waitForServer({ socket }: Player) {
  const answered = new Promise((resolve) => socket.once("pong", resolve));
  socket.ping();
  await answered;
}

test("everybody sees who moves, and a reload changes nothing", async () => {
  const { mia, jonas, join, pass } = await startPlaying();
  for (let step = 1; step <= 15; step++) mia.send(inputFor(step));
  await waitForServer(mia);
  pass(1);
  await vi.waitFor(() => expect(snapshotsOf(jonas).at(-1)?.step).toBe(30));
  const pawns = pawnsSeenBy(jonas);
  expect(pawns?.[0]?.x).toBeGreaterThan(-1);
  // Nothing arrived for the second half, so the pawn stopped.
  expect(pawns?.[0]?.velocityX).toBe(0);

  mia.disconnect();
  const reloaded = await join(1, { cookie: mia.cookie });
  await vi.waitFor(() => expect(pawnsSeenBy(reloaded)).toEqual(pawns));
  reloaded.send(inputFor(31));
  await waitForServer(reloaded);
  pass(0.1);
  await vi.waitFor(() =>
    expect(pawnsSeenBy(jonas)?.[0]?.velocityX).toBeGreaterThan(0),
  );
});

test("a page that cannot keep up only gets the latest snapshot", async () => {
  const { mia, jonas, pass } = await startPlaying();
  await vi.waitFor(() => expect(snapshotsOf(jonas)).toHaveLength(1));
  const buffer = vi
    .spyOn(WebSocket.prototype, "bufferedAmount", "get")
    .mockReturnValue(1);
  for (let count = 0; count < 10; count++) pass(0.1);
  buffer.mockRestore();
  pass(0.1);
  await vi.waitFor(() => expect(snapshotsOf(jonas)).toHaveLength(2));
  expect(snapshotsOf(jonas).at(-1)?.step).toBe(33);
  expect(mia.socket.readyState).toBe(mia.socket.OPEN);
});

describe("many inputs at once", () => {
  test("are fine after an interruption", async () => {
    const { mia } = await startPlaying();
    // As many as a page sends until both sides give up the connection.
    for (let step = 1; step <= 300; step++) mia.send(inputFor(step));
    await waitForServer(mia);
    expect(mia.socket.readyState).toBe(mia.socket.OPEN);
  });

  test("end the connection if they do not stop", async () => {
    const { mia } = await startPlaying();
    const closed = new Promise((resolve) => mia.socket.on("close", resolve));
    for (let step = 1; step <= 2000; step++) mia.send(inputFor(step));
    expect(await closed).toBe(1008);
  });
});

test("inputs without a game do no harm", async () => {
  const { join, pass } = await startGame();
  const mia = await join(1);
  mia.send(inputFor(1));
  await waitForServer(mia);
  pass(1);
  expect(mia.socket.readyState).toBe(mia.socket.OPEN);
  expect(snapshotsOf(mia)).toEqual([]);
});
