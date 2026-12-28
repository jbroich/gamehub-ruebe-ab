import { describe, expect, test } from "vitest";
import { announceStart } from "../src/client/minigames/frame/Announcements.tsx";
import { LivePlay } from "../src/client/minigames/frame/play.ts";
import { isNextContest } from "../src/client/minigames/frame/use-play.ts";
import { minigames as looks } from "../src/client/minigames/list.ts";
import { characterNameOf, colorOf } from "../src/client/characters.ts";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import { blendPawns } from "../src/client/playback.ts";
import { figureNames } from "../src/client/scene/figures/cast.ts";
import { minigames } from "../src/server/minigames/list.ts";
import type { ContestView } from "../src/shared/contest.ts";
import { gang } from "../src/shared/gang.ts";
import { createRandom } from "../src/shared/random.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import {
  packPawn,
  type ClientMessage,
  type Snapshot,
} from "../src/shared/messages.ts";
import {
  createPawn,
  hasFallen,
  idle,
  movePawns,
  stepMs,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";

const run: Input = { ...idle, z: 1 };

/** A game made up for these tests, on a plane without anything else. */
const round: MinigameRound = {
  move: (pawns, inputs) =>
    movePawns(pawns, inputs, { halfWidth: 9, halfDepth: 90, edge: "WALL" }),
  waitingPawns: [createPawn(-1, 0), createPawn(1, 0)],
  update() {},
  adjust: (pawn, seenStep, step) => ({ ...pawn, x: step - seenStep }),
  readMeter: ({ step }) => ({ value: String(step), caption: "" }),
  describePawn: () => "",
  loadScenery: () => Promise.reject(new Error("There is no scene")),
  flatPicture: { width: 1, height: 1, draw() {} },
};

const countdownSteps = 90;
const contest: ContestView = {
  game: "test",
  phase: "EXPLAINING",
  remainingMs: 1000,
  countdownSteps,
  // Seats, and not in the order of their numbers.
  figures: [4, 2],
};

function startPlay(own = 1, changes: Partial<MinigameRound> = {}) {
  const sent: ClientMessage[] = [];
  const send = (message: ClientMessage) => sent.push(message);
  const play = new LivePlay({
    round: { ...round, ...changes },
    contest,
    own,
    send,
  });
  let now = 0;
  let step = 0;
  let pawns: Pawn[] = [...round.waitingPawns];

  /** A server without any delay, that moves nobody but the own pawn. */
  function passSteps(count: number, input = run): void {
    for (let passed = 0; passed < count; passed++) {
      step++;
      now += stepMs;
      if (step > countdownSteps) {
        const inputs = pawns.map((_, position) =>
          position === own ? input : idle,
        );
        pawns = round.move(pawns, inputs, step);
      }
      const latest = sent.findLast((message) => message.type === "INPUT");
      const snapshot: Snapshot = {
        type: "SNAPSHOT",
        step,
        pawns: pawns.map(packPawn),
        ...(latest && { arrival: { input: latest.step, step } }),
      };
      play.receive(snapshot, now);
      play.advance(now, () => input);
    }
  }
  function fall(position: number): void {
    pawns = pawns.map((pawn, index) =>
      index === position ? { ...pawn, y: -0.1 } : pawn,
    );
  }
  return { play, sent, passSteps, fall };
}

describe("a running minigame", () => {
  test("shows everybody at their places before there is a room", () => {
    const { play } = startPlay();
    play.advance(10, () => idle);
    expect(play.moment).toMatchObject({
      phase: "EXPLAINING",
      startsIn: 3,
      step: 0,
      pawns: round.waitingPawns,
      winners: [],
    });
  });

  test("counts down and starts with the own pawn", () => {
    const { play, passSteps } = startPlay();
    play.update({ ...contest, phase: "COUNTDOWN" });
    passSteps(10);
    expect(announceStart(play.moment)).toBe("3");
    passSteps(countdownSteps - 40);
    expect(announceStart(play.moment)).toBe("1");
    passSteps(40);
    // The server has not said yet that the game runs, but the player does.
    expect(play.moment.phase).toBe("PLAYING");
    expect(announceStart(play.moment)).toBe("Los!");
    passSteps(60);
    expect(announceStart(play.moment)).toBe("");
    expect(play.moment.pawns[1]?.z).toBeGreaterThan(1);
  });

  test("moves only the others along with what carries them", () => {
    const { play, passSteps } = startPlay();
    play.update({ ...contest, phase: "PLAYING" });
    passSteps(countdownSteps + 30);
    // They are shown in the past, and `adjust` of this game says how much.
    expect(play.moment.pawns[0]?.x).toBeGreaterThan(1);
    expect(play.moment.pawns[1]?.x).toBe(1);
  });

  test("lets a game with vehicles have the last word about places", () => {
    const { play, passSteps } = startPlay(1, {
      adjust: undefined,
      guessInput: () => idle,
      arrange: ([first, second]) =>
        first && second ? [first, { ...first, x: second.x + 7 }] : [],
    });
    play.update({ ...contest, phase: "PLAYING" });
    passSteps(countdownSteps + 30);
    const [first, second] = play.moment.pawns;
    expect(second?.x).toBeCloseTo(8);
    expect(second?.z).toBe(first?.z);
  });

  test("lets everybody stop once it is over, and knows who won", () => {
    const { play, sent, passSteps } = startPlay();
    play.update({ ...contest, phase: "PLAYING" });
    passSteps(countdownSteps + 20);
    expect(sent.at(-1)).toMatchObject({ z: 1 });
    play.update({ ...contest, phase: "RANKING", ranking: [[2], [4]] });
    passSteps(5);
    expect(sent.at(-1)).toMatchObject({ x: 0, z: 0, jump: false });
    expect(play.moment.winners).toEqual([1]);
  });

  test("does not send anything for whoever only watches", () => {
    const { play, sent, passSteps } = startPlay(-1);
    play.update({ ...contest, phase: "PLAYING" });
    passSteps(countdownSteps + 20);
    expect(sent).toEqual([]);
    expect(play.moment.pawns).toHaveLength(2);
  });

  test("changes its texts less often than its pictures", () => {
    const { play, passSteps } = startPlay();
    play.update({ ...contest, phase: "PLAYING" });
    passSteps(countdownSteps + 10);
    const glances = new Set<unknown>();
    const moments = new Set<unknown>();
    play.subscribe(() => {
      glances.add(play.glance);
      moments.add(play.moment);
    });
    passSteps(30);
    expect(moments.size).toBe(30);
    expect(glances.size).toBeLessThanOrEqual(5);
  });

  test("tells at once who is out", () => {
    const { play, passSteps, fall } = startPlay();
    play.update({ ...contest, phase: "PLAYING" });
    passSteps(countdownSteps + 10);
    fall(0);
    let waited = 0;
    while (!hasFallen(play.moment.pawns[0] ?? createPawn(0, 0))) {
      passSteps(1);
      expect(waited++).toBeLessThan(20);
    }
    expect(play.glance).toBe(play.moment);
  });
});

test("knows which step of the others is on the screen", () => {
  const { play, passSteps } = startPlay();
  play.update({ ...contest, phase: "PLAYING" });
  passSteps(countdownSteps + 30);
  const { step, seenStep } = play.moment;
  // They are shown a bit in the past.
  expect(seenStep).toBeLessThan(step);
  expect(seenStep).toBeGreaterThan(step - 15);
});

test("whoever is put somewhere else does not fly there", () => {
  const sunk = { ...createPawn(3, 0), y: -20 };
  const returned = { ...createPawn(-1, 0), y: 3.4 };
  for (const progress of [0, 0.5, 0.99]) {
    expect(blendPawns(sunk, returned, progress)).toEqual(sunk);
  }
  expect(blendPawns(sunk, returned, 1)).toEqual(returned);
  // Everybody else moves evenly.
  const [here, there] = [createPawn(0, 0), createPawn(0.2, 0)];
  expect(blendPawns(here, there, 0.5).x).toBeCloseTo(0.1);
});

test("another contest is recognized even without the board in between", () => {
  const ranking: ContestView = { ...contest, phase: "RANKING" };
  expect(isNextContest(contest, ranking)).toBe(false);
  expect(isNextContest(ranking, contest)).toBe(true);
  expect(isNextContest(contest, { ...contest, figures: [4, 1] })).toBe(true);
  expect(isNextContest(contest, { ...contest, game: "other" })).toBe(true);
});

test("every minigame of the server has a scene and texts in the browser", () => {
  for (const game of minigames) {
    const { id, kind, figureCounts, hasSecretTeams = false } = game;
    const look = looks[id];
    if (!look) throw new Error(`Nobody can see ${id}`);
    expect(look.title, id).toBeTruthy();
    const figureCount = Math.max(...figureCounts);
    const { rules } = game.create({ figureCount, random: createRandom(1) });
    const { teams = [] } = look.start(rules.details, figureCount);
    // Whoever may not know the teams does not get to see any, either.
    const hasTeams =
      !hasSecretTeams && (kind === "EVEN_TEAMS" || kind === "UNEVEN_TEAMS");
    expect(teams, id).toHaveLength(hasTeams ? 2 : 0);
    // Whoever plays has to know the keys, from either of these two places.
    if (!hasTeams) expect(look.keys.length, id).toBeGreaterThan(0);
    for (const { keys, task, positions, jobs = [] } of teams) {
      expect(task, id).toBeTruthy();
      for (const position of positions) {
        const job = jobs.find((one) => one.positions.includes(position));
        const known = [look.keys, keys, job?.keys ?? []].flat();
        expect(known.length, `${id}, ${position}`).toBeGreaterThan(0);
      }
    }
    if (!hasTeams) continue;
    // The starter relies on this order when it decides who plays with whom.
    expect(
      teams.flatMap(({ positions }) => positions),
      id,
    ).toEqual(Array.from({ length: figureCount }, (_, i) => i));
    const size =
      kind === "EVEN_TEAMS" ? figureCount / 2 : countSmallerTeam(figureCount);
    expect(teams[0]?.positions, id).toHaveLength(size);
  }
});

test("characters look like themselves, and nobody shares a color", () => {
  const names = gang.map((_, character) => characterNameOf(character));
  expect(names).toEqual(figureNames);
  const colors = new Set(gang.map((_, character) => colorOf(character)));
  expect(colors.size).toBe(gang.length);
});
