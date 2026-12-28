import { expect, test } from "vitest";
import {
  EventLog,
  type GameEvent,
  longestDoubt,
} from "../src/shared/minigames/event-log.ts";

interface Press extends GameEvent {
  readonly position: number;
}

function createLog() {
  const changes: number[] = [];
  const log = new EventLog<Press>({
    isSame: (guess, known) =>
      guess.position === known.position && guess.step === known.step,
    onChange: (step) => changes.push(step),
  });
  return { log, changes };
}

const own = (step: number): Press => ({ step, position: 0 });
const other = (step: number): Press => ({ step, position: 1 });

test("a guess counts until the server says the same", () => {
  const { log } = createLog();
  log.guess(own(10));
  expect(log.all).toEqual([own(10)]);
  expect(log.known).toEqual([]);
  log.learn([own(10)]);
  expect(log.all).toEqual([own(10)]);
  expect(log.known).toEqual([own(10)]);
  // Playing the same step once more changes nothing.
  log.guess(own(10));
  expect(log.all).toHaveLength(1);
});

test("a press that came too late only counts once", () => {
  const { log, changes } = createLog();
  log.guess(own(10));
  changes.length = 0;
  // On the server, it arrived two steps later.
  log.learn([own(12)]);
  expect(log.all).toEqual([own(12)]);
  // Everything since the wrong guess has to be calculated once more.
  expect(Math.min(...changes)).toBe(10);
});

test("whatever somebody else does later proves a guess wrong, too", () => {
  const { log } = createLog();
  log.guess(own(10));
  log.learn([other(8)]);
  expect(log.all).toEqual([other(8), own(10)]);
  log.learn([other(8), other(11)]);
  expect(log.all).toEqual([other(8), other(11)]);
});

test("a guess does not stay forever if the server says nothing at all", () => {
  const { log, changes } = createLog();
  log.guess(own(10));
  log.forget(10 + longestDoubt);
  expect(log.all).toEqual([own(10)]);
  changes.length = 0;
  log.forget(11 + longestDoubt);
  expect(log.all).toEqual([]);
  expect(changes).toEqual([10]);
});

test("steps that are played once more are guessed once more", () => {
  const { log } = createLog();
  log.guess(own(10));
  log.guess(own(20));
  log.forget(15);
  expect(log.all).toEqual([own(10)]);
});
