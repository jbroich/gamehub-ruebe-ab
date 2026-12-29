import { describe, expect, test } from "vitest";
import {
  type Cue,
  Director,
} from "../../../src/client/scene/board/director.ts";
import {
  rules,
  watchMs,
  type BoardEvent,
  type BoardView,
} from "../../../src/shared/board.ts";
import { createBoard, playMatch } from "./stage.ts";

const stepMs = watchMs.STEPPED;

const step = (figure: number, from: number, to = from + 1) =>
  ({ type: "STEPPED", figure, from, to }) as const;
/** Whoever is walking, and how far it still is. */
const walk = (figure: number, stepsLeft: number) => ({
  turn: { figure, stepsLeft },
});
const findCash = (figure: number, pad: number) =>
  ({ type: "CASH_FOUND", figure, pad, amount: 3 }) as const;

const eventsOf = (director: Director) =>
  director.running.map(({ event }) => event);

/** A director who gets everything at time 0. */
function direct(
  before: BoardView,
  events: readonly BoardEvent[],
  after: BoardView,
): Director {
  const director = new Director(before, 0);
  director.receive(after, events, 0);
  return director;
}

/** Everything the audience sees from now on, in this order. */
function watch(director: Director, from: number, until: number): BoardEvent[] {
  const seen = new Set<Cue>();
  for (let now = from; now <= until; now += 10) {
    director.advance(now);
    for (const cue of director.running) seen.add(cue);
  }
  return [...seen].map(({ event }) => event);
}

test("the audience sees a watchtower once it is built, and it stays", () => {
  const pad = 7;
  const owned = (owner: number, isExtended?: true) =>
    createBoard([7, 7], {
      turfs: [
        { pad, owner, takeoverPrice: 12, ...(isExtended && { isExtended }) },
      ],
    });
  const director = direct(
    owned(0),
    [
      { type: "TURF_EXTENDED", figure: 0, pad, price: 10 },
      { type: "TURF_TAKEN_OVER", figure: 1, previousOwner: 0, pad, price: 22 },
    ],
    owned(1, true),
  );
  expect([...director.towers]).toEqual([pad]);
  expect(director.owners.get(pad)).toBe(0);
  director.advance(watchMs.TURF_EXTENDED + 1);
  expect(director.owners.get(pad)).toBe(1);
  expect([...director.towers]).toEqual([pad]);
});

describe("the order of the show", () => {
  test("is the one in which it happened, one after the other", () => {
    const dice = [2, 5] as const;
    const events = [
      { type: "TURN_STARTED", figure: 1 },
      { type: "ROLLED", figure: 1, dice },
      { type: "PICKED", figure: 1, die: 2 },
      step(1, 7),
      step(1, 8),
      findCash(1, 9),
      { type: "TURN_STARTED", figure: 0 },
    ] as const;
    const director = direct(
      createBoard([0, 7]),
      events,
      createBoard([0, 9], walk(0, 0)),
    );
    expect(eventsOf(director)).toEqual([events[0]]);
    expect(director.pads).toEqual([0, 7]);
    const until = events.reduce((sum, { type }) => sum + watchMs[type], 0);
    expect(director.timeUntilFree(0)).toBe(until);
    expect(watch(director, 0, until)).toEqual(events);
    expect(director.pads).toEqual([0, 9]);
  });

  test("knows whose turn it is, the dice and how far it still is", () => {
    const director = new Director(createBoard([0, 7]), 0);
    expect(director.turn).toBeUndefined();
    const dice = [2, 5] as const;
    const start = { figure: 1, stepsLeft: 0 };
    let now = 0;
    const show = (event: BoardEvent, turn: BoardView["turn"], pad = 7) => {
      director.receive(createBoard([0, pad], { turn }), [event], now);
      now += watchMs[event.type];
      return director.turn;
    };
    expect(show({ type: "TURN_STARTED", figure: 1 }, start)).toEqual(start);
    const rolled = { ...start, dice };
    expect(show({ type: "ROLLED", figure: 1, dice }, rolled)).toEqual(rolled);
    const picked = { ...rolled, picked: 5, stepsLeft: 5 };
    expect(show({ type: "PICKED", figure: 1, die: 5 }, picked)).toEqual(picked);
    const walking = { ...picked, stepsLeft: 4 };
    expect(show(step(1, 7), walking, 8)).toEqual(walking);
    expect(show({ type: "MINIGAME_STARTED" }, undefined, 8)).toBeUndefined();
    // Nothing had to be corrected on the way.
    expect(eventsOf(director)).toContainEqual({ type: "MINIGAME_STARTED" });
  });

  test("toll is only paid after the hop, and nobody walks on before", () => {
    const toll = {
      type: "TOLL_PAID",
      figure: 0,
      owner: 1,
      pad: 7,
      amount: 2,
    } as const;
    const events = [step(0, 6), toll];
    const turfs = [{ pad: 7, owner: 1, takeoverPrice: 12 }];
    const director = direct(
      createBoard([6], { turfs, ...walk(0, 2) }),
      events,
      createBoard([7], { turfs, ...walk(0, 1) }),
    );
    expect(eventsOf(director)).toEqual([step(0, 6)]);
    director.receive(
      createBoard([8], { turfs, ...walk(0, 0) }),
      [step(0, 7)],
      stepMs,
    );
    expect(eventsOf(director)).toEqual([toll]);
    const [cue] = director.running;
    expect(cue && director.isHeld(cue)).toBe(true);
    // The show is late and hurries, so nobody knows exactly when that is.
    let now = stepMs;
    while (cue && director.isHeld(cue)) director.advance((now += 10));
    expect(now).toBeLessThanOrEqual(stepMs + watchMs.TOLL_PAID);
    expect(eventsOf(director)).toContainEqual(step(0, 7));
  });

  test("everybody gets paid at the same moment", () => {
    const payouts = [10, 6, 3, 1].map(
      (amount, figure) =>
        ({ type: "PAID_OUT", figure, placement: figure + 1, amount }) as const,
    );
    const pads = [0, 0, 0, 0];
    const director = direct(createBoard(pads), payouts, createBoard(pads));
    expect(eventsOf(director)).toEqual(payouts);
    expect(director.timeUntilFree(0)).toBe(watchMs.PAID_OUT);
  });

  test("a turf changes hands as soon as somebody grabs it", () => {
    const pad = 7;
    const claim = { type: "TURF_CLAIMED", figure: 1, pad, price: 8 } as const;
    const takeover = {
      type: "TURF_TAKEN_OVER",
      figure: 0,
      previousOwner: 1,
      pad,
      price: 12,
    } as const;
    const director = direct(
      createBoard([7, 7]),
      [claim, takeover],
      createBoard([7, 7], { turfs: [{ pad, owner: 0, takeoverPrice: 16 }] }),
    );
    expect(director.owners.get(pad)).toBe(1);
    director.advance(watchMs.TURF_CLAIMED);
    expect(director.owners.get(pad)).toBe(0);
  });
});

describe("the pace of the show", () => {
  /** Sends one hop after another, twice as fast as they are meant to be. */
  function hurry(count: number): { director: Director; delays: number[] } {
    const director = new Director(createBoard([0], walk(0, count)), 0);
    const delays: number[] = [];
    for (let index = 0; index < count; index++) {
      const now = (index * stepMs) / 2;
      const stepsLeft = count - index - 1;
      const after = createBoard([index + 1], walk(0, stepsLeft));
      director.receive(after, [step(0, index)], now);
      delays.push(director.timeUntilFree(now));
    }
    return { director, delays };
  }

  test("speeds up as soon as something has to wait", () => {
    const { delays } = hurry(60);
    // At the usual speed, it would be 12 seconds behind by now.
    expect(Math.max(...delays)).toBeLessThan(2000);
  });

  test("small delays of the network do not change it", () => {
    const director = new Director(createBoard([0], walk(0, 2)), 0);
    director.receive(createBoard([1], walk(0, 1)), [step(0, 0)], 100);
    director.receive(createBoard([2], walk(0, 0)), [step(0, 1)], stepMs);
    director.advance(stepMs + 99);
    expect(eventsOf(director)).toEqual([step(0, 0)]);
    director.advance(stepMs + 101);
    expect(eventsOf(director)).toEqual([step(0, 1)]);
  });

  test("whoever comes far too late goes on in the present", () => {
    const director = new Director(createBoard([0], walk(0, 80)), 0);
    const steps = Array.from({ length: 80 }, (_, pad) => step(0, pad));
    director.receive(createBoard([80], walk(0, 0)), steps, 0);
    expect(director.isAtRest).toBe(false);
    for (let now = 0; now < 5000; now += 50) director.advance(now);
    expect(director.isAtRest).toBe(true);
    expect(director.pads).toEqual([80]);
  });

  test("after a while on another tab, everything is over", () => {
    const events = [step(0, 0), step(0, 1), findCash(0, 2)];
    const before = createBoard([0], walk(0, 2));
    const director = direct(before, events, createBoard([2], walk(0, 0)));
    expect(director.isAtRest).toBe(false);
    director.advance(60_000);
    expect(director.isAtRest).toBe(true);
    expect(director.pads).toEqual([2]);
  });
});

test("a step of the final show never waits for the one before", () => {
  const board = createBoard([1]);
  const director = direct(board, [{ type: "SHOW_STARTED" }], board);
  // All players want to go on, long before this step is over.
  director.receive(board, [{ type: "AWARDS_MISSING" }], 1000);
  expect(eventsOf(director)).toEqual([{ type: "AWARDS_MISSING" }]);
});

describe("the board is always right", () => {
  test("a page that was reloaded starts with it", () => {
    const turfs = [{ pad: 7, owner: 1, takeoverPrice: 12 }];
    const director = new Director(createBoard([30, 7], { turfs }), 0);
    expect(director.isAtRest).toBe(true);
    expect(director.pads).toEqual([30, 7]);
    expect([...director.owners]).toEqual([[7, 1]]);
  });

  test("events that were lost are not made up for", () => {
    const director = direct(
      createBoard([0, 0], walk(0, 6)),
      [step(0, 0), step(0, 1)],
      createBoard([2, 0], walk(0, 4)),
    );
    expect(director.isAtRest).toBe(false);
    // The connection was gone for a round, so there is nothing to tell.
    const turfs = [{ pad: 12, owner: 1, takeoverPrice: 12 }];
    director.receive(createBoard([15, 12], { turfs }), [], 100);
    expect(director.isAtRest).toBe(true);
    expect(director.pads).toEqual([15, 12]);
    expect(director.owners.get(12)).toBe(1);
  });

  test.each([1, 2, 3, 4, 5, 6])(
    "a whole game (seed %i) never falls behind for long",
    (seed) => {
      const longest = Math.max(...Object.values(watchMs));
      const count = rules.mostFigures;
      let director: Director | undefined;
      const seen = new Set<Cue>();
      let received = 0;
      let restCount = 0;
      playMatch(count, seed, (now, board, events) => {
        director ??= new Director(board, now);
        // Messages are late sometimes, by up to 80 ms.
        const arrival = now + ((now / 20) % 5) * 20;
        if (events) {
          director.receive(board, events, arrival);
          received += events.length;
        }
        director.advance(arrival);
        for (const cue of director.running) seen.add(cue);
        // The server waits until everybody has seen everything. So what is left
        // to see is never more than the longest event, and a late message.
        expect(director.timeUntilFree(arrival)).toBeLessThan(longest + 100);
        if (!director.isAtRest) return;
        restCount++;
        expect(director.pads).toEqual(board.figures.map(({ pad }) => pad));
        expect(director.turn?.figure).toBe(board.turn?.figure);
        expect(director.turn?.stepsLeft).toBe(board.turn?.stepsLeft);
        expect([...director.owners].toSorted()).toEqual(
          board.turfs.map(({ pad, owner }) => [pad, owner]).toSorted(),
        );
      });
      expect(restCount).toBeGreaterThan(100);
      // Everything was to be seen, except for what takes no time.
      const shown = [...seen].filter(({ event }) => event.type === "STEPPED");
      expect(shown.length).toBeGreaterThan(5 * count);
      expect(received).toBeGreaterThan(shown.length);
      for (const { event } of shown) {
        if (event.type === "STEPPED") expect(event.to).not.toBe(event.from);
      }
    },
  );
});
