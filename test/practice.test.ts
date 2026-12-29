import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  PracticeServer,
  type PracticeOptions,
  type PracticeView,
} from "../src/client/practice/practice-server.ts";
import { roundTime } from "../src/client/practice/parts.tsx";
import { judgePractice } from "../src/client/minigames/frame/PracticeEnd.tsx";
import { describeWait } from "../src/client/minigames/frame/ReadyCheck.tsx";
import { minigames as looks } from "../src/client/minigames/list.ts";
import { minigames } from "../src/server/minigames/list.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
});
afterEach(() => {
  vi.useRealTimers();
});

const findGame = (id: string) => {
  const game = minigames.find((one) => one.id === id);
  if (!game) throw new Error(`There is no ${id}`);
  return game;
};

function practice(options: Omit<PracticeOptions, "show">) {
  const shown: PracticeView[] = [];
  const server = new PracticeServer({
    ...options,
    show: (view) => shown.push(view),
  });
  const latest = () => shown.at(-1)?.view;
  /** Until the page sees that phase. */
  const passUntil = (phase: string) => {
    for (let count = 0; count < 1800; count++) {
      vi.advanceTimersByTime(100);
      if (latest()?.phase === phase) return;
    }
    throw new Error(`There was no ${phase}`);
  };
  return { server, shown, latest, passUntil };
}

const every = minigames.map((game) => [game.id, game] as const);

test.each(every)("%s can be practiced on its page", (id, game) => {
  expect(looks[id]).toBeDefined();
  const { server, shown, latest, passUntil } = practice({
    game,
    figures: [0, 1, 2, 3].slice(0, game.kind === "DUEL" ? 2 : 4),
    own: 0,
    explains: "EVERY",
    hasFinale: true,
  });
  vi.advanceTimersByTime(100);
  server.send({ type: "READY" });
  vi.advanceTimersByTime(1000);
  expect(latest()?.phase).toBe("COUNTDOWN");
  passUntil("RANKING");
  // After the ranking, the next round begins on its own.
  passUntil("EXPLAINING");
  server.stop();
  expect(shown.at(-1)?.view.figures).toContain(0);
});

test.each(every)("%s can be practiced before it counts", (_, game) => {
  // As the server has drawn the teams, not in the order of the seats.
  const figures = game.kind === "DUEL" ? [3, 1] : [5, 2, 0, 3, 1, 4];
  const { server, shown, latest, passUntil } = practice({
    game,
    figures,
    own: 3,
    isOrderFixed: true,
    explains: "NONE",
  });
  for (let round = 0; round < 2; round++) {
    // Nobody has to read anything, and everybody keeps their place.
    passUntil("COUNTDOWN");
    expect(latest()?.figures).toEqual(figures);
    passUntil("RANKING");
  }
  server.stop();
  const phases = new Set(shown.map(({ view }) => view.phase));
  expect(phases).not.toContain("EXPLAINING");
});

describe("the practice", () => {
  test("explains a game from the list only once", () => {
    const { server, shown, latest, passUntil } = practice({
      game: findGame("pallet-sumo"),
      figures: [0, 1],
      own: 0,
      explains: "FIRST",
    });
    vi.advanceTimersByTime(100);
    expect(latest()?.phase).toBe("EXPLAINING");
    server.send({ type: "READY" });
    passUntil("RANKING");
    const seen = shown.length;
    passUntil("PLAYING");
    server.stop();
    const phases = shown.slice(seen).map(({ view }) => view.phase);
    expect(phases).not.toContain("EXPLAINING");
  });

  test("ends for somebody who does not touch a key for a whole round", () => {
    const onAbandoned = vi.fn();
    const { server, passUntil } = practice({
      game: findGame("pallet-sumo"),
      figures: [0, 1],
      own: 0,
      isOrderFixed: true,
      explains: "NONE",
      onAbandoned,
    });
    const press = (jump: boolean) =>
      server.send({
        type: "INPUT",
        step: 1,
        seenStep: 1,
        x: 0,
        z: 0,
        jump,
        shove: false,
      });
    passUntil("PLAYING");
    press(true);
    passUntil("RANKING");
    passUntil("COUNTDOWN");
    expect(onAbandoned).not.toHaveBeenCalled();
    // A page also sends what nobody presses.
    press(false);
    passUntil("RANKING");
    passUntil("COUNTDOWN");
    server.stop();
    expect(onAbandoned).toHaveBeenCalledOnce();
  });

  test("draws the role in Maulwurf again for every round", () => {
    const roles = new Set<string>();
    for (let round = 0; round < 40; round++) {
      const { server, latest, passUntil } = practice({
        game: findGame("mole"),
        // Before the real game, this is all that the page passes on.
        figures: [0, 1, 2, 3],
        own: 0,
        isOrderFixed: true,
        explains: "NONE",
      });
      passUntil("COUNTDOWN");
      const { isMole } = latest()?.privateDetails as { isMole: boolean };
      roles.add(String(isMole));
      server.stop();
    }
    expect(roles).toEqual(new Set(["true", "false"]));
  });
});

test("the time is only counted down once it is short", () => {
  expect([90_000, 61_200, 60_000, 10_001].map(roundTime)).toEqual([
    90, 70, 60, 20,
  ]);
  expect([10_000, 9001, 300, -50].map(roundTime)).toEqual([10, 10, 1, 0]);
});

test("everybody reads whom they wait for", () => {
  const contenders = ["Mia", "Jonas", "Lena"].map((name, figure) => ({
    figure,
    name,
    character: figure,
  }));
  expect(describeWait(contenders, [1], [])).toBe("Jonas liest noch.");
  expect(describeWait(contenders, [0, 1, 2], [2])).toBe(
    "Mia und Jonas lesen noch. Lena übt noch.",
  );
  // Whoever is ready may go on, and nobody waits for them.
  expect(describeWait(contenders, [1], [1, 2])).toBe("Jonas übt noch.");
});

test("a round of practice ends with a single word", () => {
  expect(judgePractice([[1], [0, 2]], 1)).toBe("Gewonnen!");
  expect(judgePractice([[1], [0, 2]], 2)).toBe("Verloren.");
  expect(judgePractice([[0, 1, 2]], 2)).toBe("Unentschieden.");
});
