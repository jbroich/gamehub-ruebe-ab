import { describe, expect, test } from "vitest";
import { planFinale } from "../../src/client/minigames/finale/plan.ts";
import { brawl } from "../../src/client/sound/music/brawl.ts";
import {
  losing,
  losingDuel,
  winning,
  winningDuel,
} from "../../src/client/sound/music/finale.ts";
import {
  findMusic,
  findStageMusic,
  moods,
  recorded,
} from "../../src/client/sound/music/moods.ts";
import type { Piece } from "../../src/client/sound/music/piece.ts";
import { findDurations } from "../../src/server/minigames/frame.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import { stepsPerSecond } from "../../src/shared/movement.ts";

const games = minigames.map(({ id }) => id);

test("every minigame has a mood, and nobody else", () => {
  expect(Object.keys(moods).toSorted()).toEqual(games.toSorted());
});

test("no piece belongs to more than a quarter of all games", () => {
  const counts = new Map<string, number>();
  for (const { piece } of Object.values(moods)) {
    if (piece) counts.set(piece.name, (counts.get(piece.name) ?? 0) + 1);
  }
  expect(counts.size).toBeGreaterThanOrEqual(6);
  for (const [name, count] of counts) {
    expect(count, name).toBeLessThanOrEqual(games.length / 4);
  }
});

test("a recording without a file is replaced by a similar piece", () => {
  const files = new Map([["ring", "ring.ogg"]]);
  expect(recorded("ring", brawl, files)).toEqual({ ...brawl, name: "ring" });
  expect(recorded("drill", brawl, files)).toBe(brawl);
});

test("a fight does not sound like waiting", () => {
  for (const game of ["feint", "pallet-sumo", "kresse-says"]) {
    expect(moods[game]?.piece?.name).not.toBe("nerves");
  }
});

describe("the music of a game", () => {
  test("holds back while it is explained, and begins with the game", () => {
    const waiting = findMusic("rat-race", "EXPLAINING");
    const playing = findMusic("rat-race", "PLAYING");
    expect(waiting).toMatchObject({ isWaiting: true, isInFront: true });
    expect(waiting.fromBar).toBeUndefined();
    expect(playing).toMatchObject({ fromBar: 0, piece: waiting.piece });
    expect(playing.isWaiting).toBeUndefined();
  });

  test("knows how much time is left, also for whoever comes later", () => {
    const { endsAt = 0 } = moods["loading-ramp"] ?? {};
    expect(endsAt).toBeGreaterThan(0);
    const { seconds } = findMusic("loading-ramp", "PLAYING", endsAt - 300);
    expect(seconds).toBe(300 / stepsPerSecond);
    expect(findMusic("rat-race", "PLAYING").seconds).toBeUndefined();
  });

  test("hurries as soon as the next point decides, but not before", () => {
    const calm = findMusic("pallet-sumo", "PLAYING", 300, false);
    const urgent = findMusic("pallet-sumo", "PLAYING", 300, true);
    expect(calm.seconds).toBeUndefined();
    expect(urgent).toMatchObject({ piece: calm.piece, seconds: 0 });
    // The ranking comes after the decision.
    expect(findMusic("pallet-sumo", "RANKING", 300, true)).toEqual(
      findMusic("pallet-sumo", "RANKING", 300, false),
    );
  });

  test("leaves everybody alone who has to listen", () => {
    for (const game of ["safe-cracker", "market-bell", "mole"]) {
      expect(findMusic(game, "PLAYING").piece).toBeUndefined();
      expect(findMusic(game, "EXPLAINING").piece).toBeUndefined();
    }
  });
});

describe("on the stage", () => {
  const long = planFinale(7.7);
  const nameFor = (
    own: number,
    groups: readonly (readonly number[])[] = [[1], [0, 2]],
  ) => findStageMusic({ groups, plan: long }, own).piece?.name;

  test("the band waits until it opens", () => {
    expect(findMusic("rat-race", "RANKING").piece).toBeUndefined();
  });

  test("winners hear something else than everybody else", () => {
    expect(nameFor(1)).toBe("winning");
    expect(nameFor(0)).toBe("losing");
    expect(nameFor(-1)).toBe("winning");
    expect(nameFor(0, [[0, 1, 2]])).toBe("losing");
  });

  test("two pages in one room play together", () => {
    for (const [one, other] of [
      [winning, losing],
      [winningDuel, losingDuel],
    ] as const) {
      expect(one.barCount).toBe(other.barCount);
      expect(one.tempoAt(0)).toBe(other.tempoAt(0));
      const chordsOf = (piece: Piece) =>
        [0, 1, 2].map((bar) => piece.harmonyAt(bar).name);
      expect(chordsOf(one)).toEqual(chordsOf(other));
    }
  });

  test("every piece is over before the stage closes", () => {
    for (const kind of ["EVERYONE", "DUEL"] as const) {
      const { rankingSteps } = findDurations(kind, {
        isKnown: false,
        hasPlayers: true,
      });
      const seconds = rankingSteps / stepsPerSecond;
      const plan = planFinale(seconds);
      const { piece } = findStageMusic({ groups: [[0], [1]], plan }, 0);
      const { barCount = Infinity } = piece ?? {};
      const length = (barCount * 4 * 60) / (piece?.tempoAt(0) ?? 1);
      expect(length).toBeLessThan(seconds - plan.stageAt);
      // And there is no long silence after it, either.
      expect(length).toBeGreaterThan(seconds - plan.stageAt - 1.7);
    }
  });

  test("the fanfare is not cut off, not even after a duel", () => {
    // How long `winning.ogg` is
    const fanfare = 5.52;
    for (const kind of ["EVERYONE", "DUEL"] as const) {
      const { rankingSteps } = findDurations(kind, {
        isKnown: false,
        hasPlayers: true,
      });
      const plan = planFinale(rankingSteps / stepsPerSecond);
      const { piece } = findStageMusic({ groups: [[0], [1]], plan }, 0);
      const left = plan.seconds - plan.stageAt - fanfare;
      expect(left + (piece?.tapeFrom ?? 0)).toBeGreaterThan(0.5);
    }
  });
});
