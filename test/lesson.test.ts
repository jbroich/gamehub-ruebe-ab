import { describe, expect, test } from "vitest";
import { castDemo } from "../src/client/minigames/frame/cast.ts";
import { DemoPlay } from "../src/client/minigames/frame/demo-play.ts";
import {
  type Crew,
  closingMs,
  Lesson,
  openingMs,
} from "../src/client/minigames/frame/lesson.ts";
import type { Play } from "../src/client/minigames/frame/play.ts";
import type { Demo, MinigameRound } from "../src/client/minigames/minigame.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import { createPawn, idle, movePawns } from "../src/shared/movement.ts";

const frameMs = 1000 / 60;

/** A plane without anything else. Whoever gets far enough to the front wins. */
function createRules(figureCount: number): MinigameRules {
  let winner: number | undefined;
  let steps = 0;
  return {
    pawns: Array.from({ length: figureCount }, (_, position) =>
      createPawn(2 * position, 0),
    ),
    get details() {
      return { steps };
    },
    step(pawns, inputs) {
      steps++;
      const moved = movePawns(pawns, inputs, {
        halfWidth: 90,
        halfDepth: 90,
        edge: "WALL",
      });
      const first = moved.findIndex(({ z }) => z > 4);
      winner ??= first >= 0 ? first : undefined;
      return moved;
    },
    get isOver() {
      return winner !== undefined;
    },
    rank: () => (winner === undefined ? [[0, 1]] : [[winner], [1 - winner]]),
  };
}

const demo: Demo = {
  start: (figureCount, own) => ({
    rules: createRules(figureCount),
    star: Math.max(0, own),
    length: 60,
    captions: [
      { from: 0, text: "Erst rennen" },
      { from: 20, text: "Dann schubsen" },
    ],
    steer: (pawns, step) =>
      pawns.map((_, position) =>
        position === Math.max(0, own)
          ? { ...idle, z: 1, shove: step === 20 }
          : idle,
      ),
  }),
};

/** Everything the frame has told the round. */
const news: unknown[] = [];
const round: MinigameRound = {
  move: (pawns) => [...pawns],
  waitingPawns: [],
  update: (details) => news.push(details),
  readMeter: () => ({ value: "", caption: "" }),
  describePawn: () => "",
  loadScenery: () => Promise.reject(new Error("There is no scene")),
  flatPicture: { width: 1, height: 1, draw() {} },
};
const createShow = (own = 1) =>
  new DemoPlay({ start: () => round }, demo, 2, own);

describe("an example", () => {
  test("plays from its beginning to its end", () => {
    const show = createShow();
    expect(show.own).toBe(1);
    expect(show.moment).toMatchObject({ phase: "PLAYING", step: 0 });
    expect(show.caption).toBe("Erst rennen");
    let previous = 0;
    let frames = 0;
    while (!show.isOver) {
      show.advance(frameMs / 1000);
      const z = show.moment.pawns[1]?.z ?? 0;
      // Smoothly, although there are fewer steps than frames.
      expect(z - previous).toBeGreaterThanOrEqual(0);
      expect(z - previous).toBeLessThan(0.1);
      previous = z;
      frames++;
    }
    // Two seconds, like in the game.
    expect(frames).toBeGreaterThan(118);
    expect(frames).toBeLessThan(123);
    expect(show.caption).toBe("Dann schubsen");
    expect(show.moment.pawns[0]?.z).toBe(0);
    expect(news.at(-1)).toEqual({ steps: 60 });
  });

  test("lets whoever wins celebrate until it is over", () => {
    const show = createShow();
    while (!show.isOver) show.advance(0.03);
    expect(show.moment).toMatchObject({ phase: "RANKING", winners: [1] });
  });

  test("shows the keys of the star, also a short press", () => {
    const show = createShow();
    const pressed: number[] = [];
    while (!show.isOver) {
      show.advance(frameMs / 1000);
      if (show.isPressed("SHOVE")) pressed.push(show.moment.step);
    }
    // Held for a single step, and still there for a third of a second.
    expect(pressed.length).toBeGreaterThan(16);
    expect(pressed[0]).toBeGreaterThan(18.9);
    expect(pressed.at(-1)).toBeLessThan(30);
    expect(show.isPressed("LEFT")).toBe(false);
  });

  test("does not hurry after the page was busy", () => {
    const show = createShow();
    show.advance(30);
    expect(show.moment.step).toBe(3);
  });

  test("puts whoever watches into the place of the star", () => {
    expect(castDemo(["a", "b", "c"], 2, 0)).toEqual(["c", "b", "a"]);
    expect(castDemo(["a", "b", "c"], 1, 1)).toEqual(["a", "b", "c"]);
    expect(castDemo(["a", "b", "c"], -1, 1)).toEqual(["a", "b", "c"]);
  });
});

/** Lets time pass, and whatever was built in the meantime arrive. */
function startLesson() {
  const game: Play = {
    round,
    own: 0,
    subscribe: () => () => {},
    moment: createShow().moment,
    glance: createShow().moment,
    feedback: createShow().feedback,
  };
  const shows: DemoPlay[] = [];
  const lesson = new Lesson({
    game,
    createShow() {
      const show = createShow();
      shows.push(show);
      return show;
    },
  });
  const built: Play[] = [];
  /** What the page looked like whenever something was built. */
  const covered: boolean[] = [];
  const builtAt: number[] = [];
  let kept: Play | undefined;
  const crew: Crew = {
    build: async (play) => {
      const { card, shutter } = lesson.staging;
      if (built.includes(play)) return;
      covered.push(card !== undefined || shutter === "CLOSED");
      built.push(play);
      builtAt.push(now);
    },
    keepOnly: (play) => (kept = play),
  };
  let now = 0;
  return {
    ...{ lesson, game, shows, built, covered, builtAt, crew },
    findKept: () => kept,
    async pass(ms: number) {
      for (const end = now + ms; now < end;) {
        lesson.advance((now += frameMs));
        await Promise.resolve();
        await Promise.resolve();
      }
    },
  };
}

describe("a lesson", () => {
  test("waits for the scene, and then plays until somebody ends it", async () => {
    const { lesson, shows, crew, pass } = startLesson();
    await pass(1000);
    expect(lesson.staging).toMatchObject({ card: "SOON", shutter: "OPEN" });
    expect(shows[0]?.moment.step).toBe(0);
    lesson.employ(crew);
    await pass(500);
    expect(lesson.staging.card).toBeUndefined();
    expect(lesson.current).toBe(shows[0]);
    expect(shows[0]?.moment.step).toBeGreaterThan(10);
    await pass(12_000);
    expect(shows.length).toBeGreaterThan(3);
    expect(lesson.current).toBe(shows.at(-1));
  });

  test("builds everything where nobody sees it", async () => {
    const { lesson, game, shows, crew, pass, ...work } = startLesson();
    const { built, covered, builtAt } = work;
    lesson.employ(crew);
    await pass(2100);
    expect(lesson.staging.card).toBe("AGAIN");
    await pass(700);
    // In the first break, also the game, so that it can begin at any time.
    expect(built).toEqual([shows[1], game]);
    // Each of them blocks the page for a moment, so not both at once.
    expect(builtAt[1]).toBeGreaterThan(builtAt[0] ?? Infinity);
    await pass(9000);
    expect(built.length).toBe(shows.length);
    expect(covered).not.toContain(false);
  });

  test("changes to the game behind the shutter", async () => {
    const { lesson, game, crew, pass, findKept } = startLesson();
    lesson.employ(crew);
    await pass(500);
    const { show } = lesson.staging;
    lesson.end();
    expect(lesson.staging.shutter).toBe("CLOSING");
    await pass(closingMs / 2);
    // Until then, the example goes on.
    expect(lesson.staging.show).toBe(show);
    expect(show?.moment.step).toBeGreaterThan(15);
    await pass(closingMs / 2 + 2 * frameMs);
    expect(lesson.staging).toMatchObject({
      show: undefined,
      shutter: "CLOSED",
    });
    expect(lesson.current).toBe(game);
    await pass(5 * frameMs);
    expect(lesson.staging.shutter).toBe("OPENING");
    expect(findKept()).toBeUndefined();
    await pass(openingMs + frameMs);
    expect(lesson.staging.shutter).toBe("OPEN");
    expect(findKept()).toBe(game);
  });

  test("may end in the middle of a break", async () => {
    const { lesson, game, crew, pass } = startLesson();
    lesson.employ(crew);
    await pass(2100);
    expect(lesson.staging.card).toBe("AGAIN");
    lesson.end();
    await pass(1000);
    expect(lesson.staging).toEqual({
      show: undefined,
      card: undefined,
      shutter: "OPEN",
    });
    expect(lesson.current).toBe(game);
  });

  test("lets nobody miss the start because of a slow scene", async () => {
    const { lesson, pass } = startLesson();
    lesson.end();
    await pass(1500);
    expect(lesson.staging.shutter).toBe("CLOSED");
    await pass(1500);
    expect(lesson.staging.shutter).toBe("OPEN");
  });
});
