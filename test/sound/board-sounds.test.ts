import { describe, expect, test } from "vitest";
import { BoardShow } from "../../src/client/scene/board/board-show.ts";
import { standingPlaceOn } from "../../src/client/scene/district-scene.ts";
import {
  BlindShow,
  boardDesigns,
  BoardSounds,
  planSounds,
} from "../../src/client/sound/board-sounds.ts";
import {
  type BoardEvent,
  type BoardView,
  rules,
  watchMs,
} from "../../src/shared/board.ts";
import { towerBlowsMs } from "../../src/client/scene/board/timing.ts";
import { district } from "../../src/shared/map.ts";
import {
  createBoard,
  findDice,
  playMatch,
  TestStage,
} from "../scene/board/stage.ts";
import { FakeSpeaker } from "./fake-audio.ts";

const frameMs = 10;
const seats = { you: 0, characters: [0, 1, 2, 3, 4, 5] };

/** The board with its scene, and what can be heard of it. */
function open(board: BoardView, you = 0) {
  const stage = new TestStage();
  const speaker = new FakeSpeaker();
  let now = 0;
  const count = board.figures.length;
  const characters = seats.characters.slice(0, count);
  const show = new BoardShow(stage, board, characters, () => now);
  const sounds = new BoardSounds(speaker, { you, characters });
  show.onAdvance = (director) =>
    sounds.follow(director, (figure) => show.findPan(figure));

  /** Runs until a sound is heard, and says when that was. */
  function runUntil(name: string, longestMs = 5000): number {
    for (const start = now; now - start < longestMs;) {
      now += frameMs;
      stage.advance(frameMs / 1000);
      const isHeard = speaker.played.some((one) => one.name === name);
      if (isHeard) {
        speaker.take();
        return now - start;
      }
    }
    throw new Error(`Nobody heard ${name}`);
  }
  function run(milliseconds: number): string[] {
    for (const end = now + milliseconds; now < end;) {
      now += frameMs;
      stage.advance(frameMs / 1000);
    }
    return speaker.take();
  }
  const figureAt = (figure: number) => {
    const { position } = stage.figures[figure] ?? {};
    if (!position) throw new Error(`There is no figure ${figure}`);
    return position;
  };
  return { stage, speaker, show, runUntil, run, figureAt };
}

const market = district.findIndex(({ area }) => area === "MARKET");
const elsewhere = district.findIndex(({ area }) => area === "PORT");
const target = district.findIndex(({ area }) => area === "GREENHOUSE");

describe("everything sounds in the moment in which it is to be seen", () => {
  test("a step, when the feet are on the next pad", () => {
    const from = market;
    const to = district[from]?.next[0]?.to ?? 0;
    const { show, runUntil, figureAt } = open(createBoard([from]));
    show.receive(createBoard([to]), [{ type: "STEPPED", figure: 0, from, to }]);
    runUntil("step of Knarz");
    expect(figureAt(0).distanceTo(standingPlaceOn(to))).toBeLessThan(0.15);
  });

  test("dice, whenever one of them touches the ground", () => {
    const { stage, show, run } = open(createBoard([market]));
    const board = createBoard([market], {
      phase: "ROLL",
      turn: { figure: 0, stepsLeft: 0, dice: [2, 5] },
    });
    show.receive(board, [
      { type: "TURN_STARTED", figure: 0 },
      { type: "ROLLED", figure: 0, dice: [2, 5] },
    ]);
    run(watchMs.TURN_STARTED);
    const dice = findDice(stage);
    const heard: number[] = [];
    const heights = dice.map((): number[] => []);
    for (let time = 0; time < watchMs.ROLLED; time += frameMs) {
      for (const name of run(frameMs)) if (name === "die") heard.push(time);
      for (const [index, { position }] of dice.entries()) {
        heights[index]?.push(position.y);
      }
    }
    // Wherever a die stops falling, it has touched the ground.
    const touched = heights.flatMap((ys) =>
      ys.flatMap((y, frame) => {
        const [before = y, after = y] = [ys[frame - 1], ys[frame + 1]];
        return before > y + 0.001 && after >= y ? [frame * frameMs] : [];
      }),
    );
    expect(heard).toHaveLength(6);
    for (const time of touched) {
      const distances = heard.map((other) => Math.abs(other - time));
      expect(Math.min(...distances)).toBeLessThanOrEqual(2 * frameMs);
    }
    expect(touched.length).toBeGreaterThanOrEqual(4);
  });

  test("a flag, when it sticks in the ground", () => {
    const { stage, show, runUntil } = open(createBoard([market, elsewhere]));
    const turf = { pad: market, owner: 0, takeoverPrice: 12 };
    const board = createBoard([market, elsewhere], { turfs: [turf] });
    const claim = { figure: 0, pad: market, price: 8 };
    show.receive(board, [{ type: "TURF_CLAIMED", ...claim }]);
    runUntil("flag falls");
    // Right after it comes the plate below the pad.
    const flag = stage.props.at(-2);
    const ground = standingPlaceOn(market).y;
    expect(flag?.position.y).toBeGreaterThan(ground + 3);
    runUntil("flag sticks");
    expect(flag?.position.y).toBeCloseTo(ground, 1);
    // Whoever takes it over has to tear out the old one first.
    turf.owner = 1;
    show.receive(board, [
      { type: "TURF_TAKEN_OVER", previousOwner: 0, ...claim, figure: 1 },
    ]);
    runUntil("flag is torn out");
    runUntil("flag sticks");
    expect(flag?.position.y).toBeCloseTo(ground, 1);
  });

  test("a watchtower, with every blow of the hammer", () => {
    const event = { type: "TURF_EXTENDED", figure: 0, pad: 7, price: 10 };
    const sounds = planSounds(event as BoardEvent, {
      you: 0,
      characters: [0, 1],
    });
    const blows = sounds.filter(
      ({ design }) => design.name === "tower is hammered",
    );
    expect(blows.map(({ at }) => at)).toEqual(towerBlowsMs);
  });

  test.each([
    ["the forklift drops its load", market],
    ["the street spits somebody out", elsewhere],
  ])("a crash, when %s", (_, from) => {
    const { show, runUntil, figureAt } = open(createBoard([from]));
    show.receive(createBoard([target]), [
      { type: "TRAPPED", figure: 0, from, to: target },
    ]);
    runUntil("crash");
    expect(figureAt(0).distanceTo(standingPlaceOn(target))).toBeLessThan(0.6);
  });
});

describe("who listens", () => {
  const listFor = (event: BoardEvent, you: number) =>
    planSounds(event, { ...seats, you }).map(({ design }) => design.name);

  test("cannot miss the own turn", () => {
    const event = { type: "TURN_STARTED", figure: 2 } as const;
    expect(listFor(event, 2)).toEqual(["your turn"]);
    expect(listFor(event, 1)).toEqual(["turn of somebody else"]);
  });

  test("knows everybody by their steps, no matter who plays them", () => {
    const step = { type: "STEPPED", from: 0, to: 1 } as const;
    const names = seats.characters.map((figure) =>
      listFor({ ...step, figure }, 0).join(),
    );
    expect(new Set(names).size).toBe(rules.mostFigures);
    const swapped = { you: 0, characters: [4, 2] };
    const [sound] = planSounds({ ...step, figure: 0 }, swapped);
    expect(sound?.design.name).toBe("step of Locke");
  });

  test("hears nothing if there was nothing to pay", () => {
    const toll = { type: "TOLL_PAID", figure: 1, owner: 2, pad: 3 } as const;
    expect(listFor({ ...toll, amount: 0 }, 0)).toEqual([]);
    expect(listFor({ ...toll, amount: 2 }, 0)).not.toEqual([]);
  });

  test("hears every bundle leave and arrive, and the cash register at last", () => {
    const toll = { type: "TOLL_PAID", figure: 1, owner: 2, pad: 3 } as const;
    const seats = { you: 0, characters: [0, 1, 2] };
    const sounds = planSounds({ ...toll, amount: 2 }, seats).toSorted(
      (one, other) => one.at - other.at,
    );
    expect(sounds.map(({ design }) => design.name)).toEqual([
      "cash is paid",
      "cash is paid",
      "cash is caught",
      "cash is caught",
      "cash register",
    ]);
    expect(sounds.at(-1)?.at).toBeLessThan(watchMs.TOLL_PAID);
  });
});

test("several winners share one payday", () => {
  const { show, run } = open(createBoard([1, 2, 3]));
  const pay = (figure: number, placement: number, amount: number) =>
    ({ type: "PAID_OUT", figure, placement, amount }) as const;
  show.receive(createBoard([1, 2, 3]), [
    pay(0, 1, 10),
    pay(1, 1, 10),
    pay(2, 3, 3),
  ]);
  const heard = run(3000);
  expect(heard.filter((name) => name === "payday")).toHaveLength(1);
  expect(heard.filter((name) => name === "cash is caught")).toHaveLength(7);
});

test("whoever comes back late does not hear the past", () => {
  const speaker = new FakeSpeaker();
  const event = {
    type: "SWAPPED",
    figure: 0,
    other: 1,
    from: 1,
    to: 2,
  } as const;
  const cue = {
    event,
    startsAt: 0,
    arrivesAt: 1200,
    endsAt: 1200,
    freeAt: 1200,
    stretch: 1,
    receivedAt: 0,
  };
  // The page was hidden, and the next frame came a minute later.
  new BoardSounds(speaker, seats).follow({
    running: [cue],
    ageOf: () => 60_000,
  });
  expect(speaker.take()).toEqual([]);
});

test("the board sounds the same without a scene", () => {
  const listen = (hasScene: boolean): Map<string, number> => {
    const speaker = new FakeSpeaker();
    const sounds = new BoardSounds(speaker, seats);
    const stage = new TestStage();
    let now = 0;
    let show: BoardShow | BlindShow | undefined;
    playMatch(4, 3, (time, board, events) => {
      now = time;
      if (!show) {
        const characters = seats.characters.slice(0, 4);
        show = hasScene
          ? new BoardShow(stage, board, characters, () => now)
          : new BlindShow(sounds, board, now);
        if (show instanceof BoardShow) {
          show.onAdvance = (director) => sounds.follow(director);
        }
      }
      if (events) show.receive(board, events, now);
      if (show instanceof BlindShow) show.advance(now);
      else stage.advance(0.02);
    });
    const counts = new Map<string, number>();
    for (const { name } of speaker.played) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return counts;
  };
  const withScene = listen(true);
  expect(listen(false)).toEqual(withScene);
  // One whole game uses almost everything there is.
  expect(withScene.size).toBeGreaterThan(20);
  const known = boardDesigns.map(({ name }) => name);
  for (const name of withScene.keys()) expect(known).toContain(name);
});
