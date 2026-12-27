import { describe, expect, test, vi } from "vitest";
import { foreignOrigin, origin, startGame } from "./game.ts";

describe("joining", () => {
  test("sets a cookie that no other game can overwrite or read", async () => {
    const { redeem } = await startGame();
    const response = await redeem("ticket-1");
    expect(response.headers.get("set-cookie")).toMatch(
      /^__Host-player=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax$/,
    );
  });

  test("a code that is not valid gives no access", async () => {
    const { redeem } = await startGame();
    const response = await redeem("unknown");
    expect(response.status).toBe(422);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("an outage of the hub can be told from a wrong code", async () => {
    const { redeem, hub } = await startGame();
    hub.available = false;
    expect((await redeem("ticket-1")).status).toBe(503);
    hub.available = true;
    expect((await redeem("ticket-1")).status).toBe(204);
  });

  test("a second device is the same player", async () => {
    const { join } = await startGame();
    const phone = await join(1);
    const laptop = await join(1);
    phone.disconnect();
    await laptop.seesPlayers([{ name: "Mia", present: true }, {}]);
  });

  test("reloading works without a new code", async () => {
    const { join } = await startGame();
    const { cookie } = await join(1);
    const reloaded = await join(1, { cookie });
    await reloaded.seesPlayers([{ name: "Mia", you: true }, {}]);
  });

  test("a request from another game is refused", async () => {
    const { redeem } = await startGame();
    const response = await redeem("ticket-1", { Origin: foreignOrigin });
    expect(response.status).toBe(403);
  });

  test("a body without a code is refused", async () => {
    const { redeem } = await startGame();
    expect((await redeem(5)).status).toBe(400);
  });
});

describe("the WebSocket", () => {
  test("refuses connections without a valid cookie", async () => {
    const { refusalOf } = await startGame();
    expect(await refusalOf({ Origin: origin })).toBe(401);
    const Cookie = "__Host-player=made-up";
    expect(await refusalOf({ Origin: origin, Cookie })).toBe(401);
  });

  test("refuses other origins, even with a valid cookie", async () => {
    const { join, refusalOf } = await startGame();
    const { cookie } = await join(1);
    const headers = { Cookie: cookie, Origin: foreignOrigin };
    expect(await refusalOf(headers)).toBe(403);
    expect(await refusalOf({ Cookie: cookie })).toBe(403);
  });

  test("closes when a page sends something unknown", async () => {
    const { join } = await startGame();
    const { socket } = await join(1);
    const closed = new Promise<number>((resolve) =>
      socket.on("close", resolve),
    );
    socket.send("{");
    expect(await closed).toBe(1008);
  });

  test("gives signs of life to a page that only listens", async () => {
    const { join } = await startGame({ silenceMs: 200 });
    const { received, socket } = await join(1);
    await vi.waitFor(() =>
      expect(received.filter(({ type }) => type === "ALIVE")).toHaveLength(3),
    );
    expect(socket.readyState).toBe(socket.OPEN);
  });

  test("ends connections of devices that disappeared", async () => {
    const { join } = await startGame({ silenceMs: 200 });
    const { socket } = await join(1, { autoPong: false });
    await vi.waitFor(() => expect(socket.readyState).toBe(socket.CLOSED));
  });
});

test("a page can ask whether its cookie is still known", async () => {
  const { address, join } = await startGame();
  expect((await fetch(`${address}/me`)).status).toBe(401);
  const { cookie } = await join(1);
  const headers = { Cookie: cookie };
  expect((await fetch(`${address}/me`, { headers })).status).toBe(204);
});

test("the way back to the lobby is known without a cookie", async () => {
  const { address } = await startGame();
  const response = await fetch(`${address}/lobby`, { redirect: "manual" });
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(
    "https://hub.example.com/lobby/1",
  );
});

test("players can only join once the participants are known", async () => {
  const { address, hub, redeem } = await startGame({ hubAvailable: false });
  expect((await fetch(`${address}/health`)).status).toBe(503);
  expect((await redeem("ticket-1")).status).toBe(503);
  hub.available = true;
  await vi.waitFor(
    async () => expect((await fetch(`${address}/health`)).status).toBe(200),
    { timeout: 4000 },
  );
});

test("files outside of the client are out of reach", async () => {
  const { address } = await startGame();
  for (const path of ["/assets/..%2f..%2fpackage.json", "/package.json"]) {
    expect((await fetch(address + path)).status).toBe(404);
  }
});
