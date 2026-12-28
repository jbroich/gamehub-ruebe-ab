import { describe, expect, test } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import type { SoundDesign } from "../../src/client/sound/design.ts";
import {
  hasPassed,
  MinigameListener,
  type MinigameSounds,
} from "../../src/client/sound/minigame-sounds.ts";
import {
  createPawn,
  idle,
  movePawns,
  stepMs,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../../src/shared/movement.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const start: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 0,
  seenStep: 0,
  pawns: [createPawn(-4, 0), createPawn(4, 0)],
  winners: [],
};

/** A round on an empty plane, in which a frame takes as long as a step. */
function listen({
  own = 0,
  game,
  hasScene = false,
}: { own?: number; game?: MinigameSounds; hasScene?: boolean } = {}) {
  const speaker = new FakeSpeaker();
  const characters = [0, 3];
  const listener = new MinigameListener({ speaker, own, characters, game });
  listener.hasScene = hasScene;
  let moment = start;
  let now = 5000;
  function show(changes: Partial<Moment> = {}, elapsedMs = stepMs): string[] {
    now += elapsedMs;
    moment = { ...moment, ...changes };
    listener.hear(moment, now);
    return speaker.take();
  }
  function run(steps: number, inputs: readonly Partial<Input>[]): string[] {
    const heard: string[] = [];
    for (let count = 0; count < steps; count++) {
      const step = moment.step + 1;
      const pawns = movePawns(
        moment.pawns,
        inputs.map((input) => ({ ...idle, ...input })),
        { halfWidth: 90, halfDepth: 90, edge: "WALL" },
      );
      heard.push(...show({ step, seenStep: step, pawns }));
    }
    return heard;
  }
  show();
  return { speaker, listener, show, run };
}

const change = (position: number, changes: Partial<Pawn>): Pawn[] =>
  start.pawns.map((pawn, index) =>
    index === position ? { ...pawn, ...changes } : pawn,
  );

describe("what every minigame gets for free", () => {
  test("counts down once per second, then the signal", () => {
    const { show } = listen();
    show({ phase: "EXPLAINING", startsIn: 3 });
    const heard: string[] = [];
    // At first, a door opens and nobody counts.
    expect(show({ phase: "COUNTDOWN", startsIn: 3.5 })).toEqual([]);
    for (let frame = 0; frame < 3 * stepsPerSecond; frame++) {
      const startsIn = 3 - frame / stepsPerSecond;
      const count = Math.ceil(startsIn);
      heard.push(...show({ phase: "COUNTDOWN", startsIn, count }));
    }
    heard.push(...show({ phase: "PLAYING", startsIn: 0 }));
    heard.push(...show());
    expect(heard).toEqual(["count", "count", "count", "start signal"]);
  });

  test("walking, jumping, landing and shoving", () => {
    const { run } = listen();
    const steps = run(stepsPerSecond, [{ x: -1 }]);
    expect(new Set(steps)).toEqual(new Set(["step of Knarz"]));
    expect(steps.length).toBeGreaterThan(2);
    expect(steps.length).toBeLessThan(7);
    run(10, []);
    expect(run(1, [{ jump: true }])).toEqual(["jump"]);
    expect(run(stepsPerSecond, [])).toEqual(["landing"]);
    expect(run(1, [{ shove: true }])).toEqual(["shove"]);
    // Whoever holds the key only shoves once.
    expect(run(60, [{ shove: true }])).toEqual([]);
  });

  test("whoever is hit can be heard, and does not walk meanwhile", () => {
    const { show } = listen();
    const pawns = change(1, { staggerSteps: 12, velocityX: 9 });
    expect(show({ pawns })).toEqual(["hit"]);
  });

  test("the scene knows better when a foot comes down", () => {
    const { run, listener, speaker } = listen({ hasScene: true });
    expect(run(60, [{ x: 1 }, { x: 1 }])).toEqual([]);
    listener.step(1);
    expect(speaker.take()).toEqual(["step of Splitter"]);
  });

  test("being out sounds different for the own figure", () => {
    const pawns = change(0, { y: -0.1 });
    expect(listen({ own: 0 }).show({ pawns })).toEqual(["you are out"]);
    expect(listen({ own: 1 }).show({ pawns })).toEqual(["somebody is out"]);
    const { show } = listen({ own: 1 });
    show({ pawns });
    // Falling further is no news.
    expect(show({ pawns: change(0, { y: -3, velocityY: -4 }) })).toEqual([]);
    // Neither is somebody who comes back.
    expect(show({ pawns: start.pawns })).toEqual([]);
  });

  test("the result depends on who listens", () => {
    const over = { phase: "RANKING", winners: [1] } as const;
    expect(listen({ own: 1 }).show(over)).toEqual(["you won"]);
    expect(listen({ own: 0 }).show(over)).toEqual(["you lost"]);
    expect(listen({ own: -1 }).show(over)).toEqual(["minigame is over"]);
    const draw = { phase: "RANKING", winners: [0, 1] } as const;
    expect(listen({ own: 0 }).show(draw)).toEqual(["minigame is over"]);
  });

  test("everybody sounds from where they are, the own figure is louder", () => {
    const { speaker, listener } = listen({ own: 0, hasScene: true });
    listener.step(0);
    listener.step(1);
    const [own, other] = speaker.played;
    expect(own?.options.pan).toBeLessThan(0);
    expect(other?.options.pan).toBeGreaterThan(0);
    expect(own?.options.volume).toBeGreaterThan(other?.options.volume ?? 1);
  });
});

test("after a break, nobody hears what they missed", () => {
  const { show } = listen({ own: 1 });
  expect(show({ pawns: change(0, { y: -0.1 }) }, 5000)).toEqual([]);
});

test("a page that opens in the middle does not start with old news", () => {
  const speaker = new FakeSpeaker();
  const listener = new MinigameListener({ speaker, own: 0, characters: [0] });
  listener.hear({ ...start, phase: "RANKING", winners: [0] }, 0);
  expect(speaker.played).toEqual([]);
});

describe("the sounds of a game", () => {
  const bell: SoundDesign = {
    name: "bell",
    seconds: 1,
    level: "EVENT",
    build() {},
  };

  test("fit the moment in which something is to be seen", () => {
    const { run } = listen({
      own: 1,
      game: {
        designs: [bell],
        play(speaker, { now, before }) {
          if (hasPassed(12, before.seenStep, now.seenStep)) speaker.play(bell);
        },
      },
    });
    expect(run(11, [])).toEqual([]);
    expect(run(1, [])).toEqual(["bell"]);
    expect(run(30, [])).toEqual([]);
  });

  test("a boat has no steps", () => {
    const game = { designs: [], play() {}, hasSteps: false };
    expect(listen({ game }).run(60, [{ x: 1 }])).toEqual([]);
  });
});
