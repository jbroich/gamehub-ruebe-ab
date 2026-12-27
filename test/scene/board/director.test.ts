import { describe, expect, test } from "vitest";
import {
  type Cue,
  Director,
} from "../../../src/client/scene/board/director.ts";
import {
  rules,
  type BoardEvent,
  type BoardView,
} from "../../../src/shared/board.ts";
import { createBoard, playMatch } from "./stage.ts";

const { stepMs, pauseMs } = rules;

const step = (figure: number, from: number, to = from + 1) =>
  ({ type: "STEPPED", figure, from, to }) as const;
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

describe("the order of the show", () => {
  test("all figures walk at the same time, each of them hop by hop", () => {
    const director = direct(
      createBoard([0, 7], { stepsLeft: 2 }),
      [step(0, 0), step(1, 7)],
      createBoard([1, 8], { stepsLeft: 1 }),
    );
    expect(eventsOf(director)).toEqual([step(0, 0), step(1, 7)]);
    expect(director.pads).toEqual([1, 8]);
    director.receive(createBoard([2, 9]), [step(0, 1), step(1, 8)], stepMs);
    expect(eventsOf(director)).toEqual([step(0, 1), step(1, 8)]);
    expect(director.pads).toEqual([2, 9]);
    director.advance(2 * stepMs);
    expect(director.isAtRest).toBe(true);
  });

  test("toll is only paid after the hop, and nobody waits for it", () => {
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
      createBoard([6], { turfs, stepsLeft: 2 }),
      events,
      createBoard([7], { turfs, stepsLeft: 1 }),
    );
    expect(eventsOf(director)).toEqual([step(0, 6)]);
    director.receive(createBoard([8], { turfs }), [step(0, 7)], stepMs);
    expect(eventsOf(director)).toEqual([toll, step(0, 7)]);
  });

  test("what everybody has to see gets the stage for itself", () => {
    const events = [step(0, 0), findCash(1, 8), step(1, 8), findCash(0, 1)];
    const director = direct(
      createBoard([0, 8], { stepsLeft: 1 }),
      events,
      createBoard([1, 9]),
    );
    expect(eventsOf(director)).toEqual([step(0, 0)]);
    expect(watch(director, 0, 5000)).toEqual(events);
  });

  test("all dice show their numbers at the same moment", () => {
    const rolls = [2, 5, 1, 6, 3, 4].map(
      (picked, figure) =>
        ({ type: "ROLLED", figure, dice: [picked, 1], picked }) as const,
    );
    const pads = [0, 0, 0, 0, 0, 0];
    const walking = createBoard(pads);
    walking.figures.forEach((figure, index) => {
      figure.stepsLeft = rolls[index]?.picked ?? 0;
    });
    const director = direct(createBoard(pads), rolls, walking);
    expect(eventsOf(director)).toEqual(rolls);
    expect(director.stepsLeft).toEqual([2, 5, 1, 6, 3, 4]);
    expect(director.timeUntilFree(0)).toBe(pauseMs);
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
    director.advance(pauseMs);
    expect(director.owners.get(pad)).toBe(0);
  });
});

describe("the pace of the show", () => {
  /** Sends one hop after another, twice as fast as they are meant to be. */
  function hurry(count: number): { director: Director; delays: number[] } {
    const director = new Director(createBoard([0], { stepsLeft: count }), 0);
    const delays: number[] = [];
    for (let index = 0; index < count; index++) {
      const now = (index * stepMs) / 2;
      const stepsLeft = count - index - 1;
      const after = createBoard([index + 1], { stepsLeft });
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
    const director = new Director(createBoard([0], { stepsLeft: 2 }), 0);
    director.receive(createBoard([1], { stepsLeft: 1 }), [step(0, 0)], 100);
    director.receive(createBoard([2]), [step(0, 1)], stepMs);
    director.advance(stepMs + 99);
    expect(eventsOf(director)).toEqual([step(0, 0)]);
    director.advance(stepMs + 101);
    expect(eventsOf(director)).toEqual([step(0, 1)]);
  });

  test("whoever comes far too late goes on in the present", () => {
    const director = new Director(createBoard([0], { stepsLeft: 80 }), 0);
    const steps = Array.from({ length: 80 }, (_, pad) => step(0, pad));
    director.receive(createBoard([80]), steps, 0);
    expect(director.isAtRest).toBe(false);
    for (let now = 0; now < 5000; now += 50) director.advance(now);
    expect(director.isAtRest).toBe(true);
    expect(director.pads).toEqual([80]);
  });

  test("after a while on another tab, everything is over", () => {
    const events = [step(0, 0), step(0, 1), findCash(0, 2)];
    const before = createBoard([0], { stepsLeft: 2 });
    const director = direct(before, events, createBoard([2]));
    expect(director.isAtRest).toBe(false);
    director.advance(60_000);
    expect(director.isAtRest).toBe(true);
    expect(director.pads).toEqual([2]);
  });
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
      createBoard([0, 0], { stepsLeft: 6 }),
      [step(0, 0), step(1, 0)],
      createBoard([1, 1], { stepsLeft: 5 }),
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
        // The trap takes longest. What follows after it has to catch up.
        expect(director.timeUntilFree(arrival)).toBeLessThan(4000);
        if (!director.isAtRest) return;
        restCount++;
        expect(director.pads).toEqual(board.figures.map(({ pad }) => pad));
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
