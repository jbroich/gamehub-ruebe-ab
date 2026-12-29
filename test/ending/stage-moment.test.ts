import { describe, expect, test } from "vitest";
import { ShowReader } from "../../src/client/ending/show-reader.ts";
import {
  findFeet,
  findShot,
  layOutStage,
  placeInLine,
} from "../../src/client/ending/stage-layout.ts";
import {
  arrangeLine,
  beats,
  countUntil,
  readStage,
  shareWhenCounted,
} from "../../src/client/ending/stage-moment.ts";
import { Match } from "../../src/server/match.ts";
import {
  type BoardView,
  isShowEvent,
  type ShowView,
} from "../../src/shared/board.ts";
import { createRandom } from "../../src/shared/random.ts";
import { startStandIn } from "../stand-in.ts";

type Holdings = Pick<BoardView, "figures" | "turfs" | "awards">;

/** @param turfCounts By the number of the figure. */
function createBoard(
  turfCounts: readonly number[],
  awards: BoardView["awards"] = [],
): Holdings {
  let pad = 0;
  return {
    figures: turfCounts.map(() => ({ pad: 0, cash: 10 })),
    turfs: turfCounts.flatMap((count, owner) =>
      Array.from({ length: count }, () => ({
        pad: pad++,
        owner,
        takeoverPrice: 12,
      })),
    ),
    awards,
  };
}

const lengthMs = 1000;
const showOf = (
  step: ShowView["step"],
  more: Partial<ShowView> = {},
): ShowView => ({
  step,
  lengthMs,
  elapsedMs: 0,
  revealed: [],
  unready: [],
  ...more,
});
const totals = ({ actors }: ReturnType<typeof readStage>) =>
  actors.map(({ boughtCount, giftCount }) => boughtCount + giftCount);

describe("the stage", () => {
  test("puts one crate below everybody for each of their turfs", () => {
    const board = createBoard([2, 0, 4]);
    const show = showOf({ type: "SHOW_STARTED" });
    const { firstCrateAt, lastCrateAt } = beats.start;
    const at = (share: number) => totals(readStage(board, show, share * 1000));
    expect(at(0)).toEqual([0, 0, 0]);
    expect(at(firstCrateAt)).toEqual([1, 0, 1]);
    expect(at(lastCrateAt)).toEqual([2, 0, 4]);
    // More turfs are further left.
    const slots = readStage(board, show, 0).actors.map(({ slot }) => slot);
    expect(slots).toEqual([1, 2, 0]);
  });

  test("lets a turf land before it counts, and only then somebody overtakes", () => {
    const award = { award: "TRAPS", figures: [1], count: 2 } as const;
    const board = createBoard(
      [2, 1, 1],
      [{ award: "STEPS", figures: [1], count: 9 }, award],
    );
    const show = showOf(
      { type: "AWARD_GIVEN", ...award },
      { counts: [0, 2, 1] },
    );
    const { leavesAt, landsAt, movesUntil } = beats.gift;
    const before = readStage(board, show, landsAt * 1000 - 1);
    expect(totals(before)).toEqual([2, 2, 1]);
    expect(before.flight?.to).toEqual([1]);
    expect(before.actors.map(({ slot }) => slot)).toEqual([0, 1, 2]);
    // Everybody still sees the numbers that decided it.
    expect(before.actors.map(({ count }) => count)).toEqual([0, 2, 1]);
    const after = readStage(board, show, landsAt * 1000);
    expect(totals(after)).toEqual([2, 3, 1]);
    expect(after.flight).toBeUndefined();
    const end = readStage(board, show, movesUntil * 1000);
    expect(end.actors.map(({ slot }) => slot)).toEqual([1, 0, 2]);
    expect(readStage(board, show, leavesAt * 1000 - 1).flight).toBeUndefined();
  });

  test("moves nothing for whoever wants less motion", () => {
    const award = { award: "TRAPS", figures: [1], count: 2 } as const;
    const board = createBoard([1, 1], [award]);
    const show = showOf({ type: "AWARD_GIVEN", ...award });
    for (let ms = 0; ms <= lengthMs; ms += 10) {
      const { flight, actors, overview } = readStage(board, show, ms, true);
      expect(flight).toBeUndefined();
      expect(overview).toBe(1);
      for (const { slot, hop } of actors) {
        expect(Number.isInteger(slot)).toBe(true);
        expect(hop).toBeUndefined();
      }
    }
  });

  test("lets everybody count equally fast until they have to stop", () => {
    const counts = [3, 40, 38, 0];
    const show = showOf(
      { type: "AWARD_COUNTED", award: "STEPS", counts },
      { counts },
    );
    const board = createBoard([1, 1, 1, 1]);
    for (let ms = 0; ms <= lengthMs; ms += 10) {
      const { actors } = readStage(board, show, ms);
      const reached = Math.max(...actors.map(({ count = 0 }) => count));
      actors.forEach(({ count, hasStopped }, figure) => {
        const goal = counts[figure] ?? 0;
        expect(count).toBe(Math.min(goal, reached));
        expect(hasStopped).toBe(reached > goal);
      });
    }
    const end = readStage(board, show, beats.race.until * lengthMs);
    expect(end.actors.map(({ count }) => count)).toEqual(counts);
  });

  test("says when a number is reached, so that it can be heard", () => {
    for (const most of [1, 2, 7, 60]) {
      for (let count = 1; count <= most; count++) {
        const share = shareWhenCounted(most, count);
        expect(countUntil(most, share + 0.001)).toBeGreaterThanOrEqual(count);
        expect(countUntil(most, share - 0.001)).toBeLessThan(count);
      }
    }
  });
});

describe("the reckoning", () => {
  const board = createBoard([5, 2, 4, 1]);
  const { darkAt } = beats.reckoning;

  test("takes everything away before the first place is known", () => {
    const show = showOf({ type: "RECKONING_STARTED" });
    expect(totals(readStage(board, show, darkAt * 1000 - 1))).toEqual([
      5, 2, 4, 1,
    ]);
    const dark = readStage(board, show, darkAt * 1000);
    expect(totals(dark)).toEqual([0, 0, 0, 0]);
    expect(dark.isDark).toBe(true);
    const { actors } = readStage(board, show, lengthMs);
    // Not in the order of their turfs any more.
    expect(actors.map(({ slot }) => slot)).toEqual([0, 1, 2, 3]);
  });

  test("shows nobody ahead as long as it is not decided", () => {
    const revealed = [
      { placement: 4, figures: [3] },
      { placement: 3, figures: [1] },
    ];
    const show = showOf(
      { type: "DECIDER_STARTED", figures: [0, 2] },
      { revealed },
    );
    for (let ms = 0; ms <= lengthMs; ms += 10) {
      const { actors } = readStage(board, show, ms);
      const [one, , other] = totals(readStage(board, show, ms));
      expect(one).toBe(other);
      expect(actors[0]?.placement ?? actors[2]?.placement).toBeUndefined();
      expect(actors[0]?.mood).toBe(actors[2]?.mood);
    }
    expect(totals(readStage(board, show, lengthMs))).toEqual([4, 2, 4, 1]);
    const winner = showOf(
      { type: "WINNER_REVEALED", figures: [0] },
      { revealed: [...revealed, { placement: 2, figures: [2] }] },
    );
    const end = readStage(board, winner, lengthMs);
    expect(totals(end)).toEqual([5, 2, 4, 1]);
    expect(end.actors[0]?.mood).toBe("TRIUMPH");
    expect(end.hits.figures).toEqual([2]);
    expect(end.pelted).toEqual([3, 1]);
  });

  test("does not say by its gifts whose stack is complete", () => {
    const both = createBoard(
      [4, 3],
      [{ award: "TRAPS", figures: [0, 1], count: 2 }],
    );
    const show = showOf({ type: "DECIDER_STARTED", figures: [0, 1] });
    for (let ms = 0; ms <= lengthMs; ms += 10) {
      const [one, other] = readStage(both, show, ms).actors;
      expect(one?.giftCount).toBe(other?.giftCount);
      expect(one?.boughtCount).toBe(other?.boughtCount);
    }
  });

  test("throws nothing at anybody who shares the first place", () => {
    const figures = [0, 1];
    const show = showOf({ type: "WINNER_REVEALED", figures });
    const { hits, actors } = readStage(createBoard([1, 1]), show, lengthMs);
    expect(hits.figures).toEqual([]);
    expect(actors.map(({ mood }) => mood)).toEqual(["TRIUMPH", "TRIUMPH"]);
  });
});

test("whoever has as many turfs as somebody else does not overtake them", () => {
  const award = { award: "TRAPS", figures: [2], count: 1 } as const;
  expect(arrangeLine([1, 2, 1], [])).toEqual([1, 0, 2]);
  expect(arrangeLine([1, 2, 1], [award])).toEqual([1, 2, 0]);
});

describe("everybody fits into the picture", () => {
  test.each([
    [2, 16 / 9],
    [6, 16 / 9],
    [6, 21 / 9],
    [4, 4 / 3],
    [2, 360 / 740],
    [6, 360 / 740],
  ])("%i of them, with an aspect of %f", (count, aspect) => {
    const turfCounts = Array.from({ length: count }, () => 14);
    const board = createBoard(turfCounts);
    const layout = layOutStage(count, 16, aspect);
    const moment = readStage(board, showOf({ type: "AWARDS_MISSING" }), 0);
    for (const cover of [0, 0.5]) {
      const shot = findShot({ ...moment, cover }, layout, aspect);
      const halfWidth = (shot.height * aspect) / 2;
      const left = shot.x - halfWidth + cover * 2 * halfWidth;
      const first = placeInLine(0, count, layout);
      const last = placeInLine(count - 1, count, layout);
      expect(first - 0.6).toBeGreaterThanOrEqual(left - 0.01);
      expect(last + 0.6).toBeLessThanOrEqual(shot.x + halfWidth + 0.01);
      // Nobody is taller than two meters, even on the highest stack.
      for (const actor of moment.actors) {
        const top = findFeet(actor, layout) + 2;
        expect(top).toBeLessThan(shot.y + shot.height / 2);
      }
    }
  });
});

describe("the clock of the show", () => {
  /** Lets bots play until the show, and then passes on every view. */
  function watch(figureCount: number, seed: number) {
    let now = 0;
    const match = new Match({
      playerIds: Array.from({ length: figureCount }, () => undefined),
      rounds: 5,
      random: createRandom(seed),
      startContest: startStandIn,
      pace: 1,
      now,
    });
    const board = () => match.viewFor(0).board;
    while (!board().show) match.advance((now += 100));
    const reader = new ShowReader(board(), now, () => now);
    const moments = [];
    while (!match.standings) {
      match.advance((now += 100));
      reader.follow(board(), now);
      moments.push(reader.read());
    }
    return { moments, board: board(), reader, later: () => (now += 5000) };
  }

  test.each([2, 3, 4, 5, 6])("shows a whole evening of %i", (figureCount) => {
    for (let seed = 1; seed <= 8; seed++) {
      const { moments, board, reader, later } = watch(figureCount, seed);
      const last = moments.at(-1);
      const winners = board.figures.flatMap(({ placement }, figure) =>
        placement === 1 ? [figure] : [],
      );
      expect(last?.step).toEqual({ type: "WINNER_REVEALED", figures: winners });
      expect(last?.actors.map(({ placement }) => placement)).toEqual(
        board.figures.map(({ placement }) => placement),
      );
      for (const { step, actors } of moments) {
        expect(isShowEvent(step)).toBe(true);
        if (step.type === "WINNER_REVEALED") break;
        // Nobody knows the first two before the very end.
        expect(actors.some(({ placement = 9 }) => placement === 1)).toBe(false);
      }
      // The final page keeps the same picture, also after a reload.
      later();
      const reloaded = new ShowReader(board, 0, () => 0).read();
      expect(reloaded.actors).toEqual(reader.read().actors);
      expect(reloaded.step).toEqual(last?.step);
    }
  });

  test("goes on in the middle after a reload, and never back", () => {
    let now = 5000;
    const board = createBoard([1, 2]);
    const show = showOf({ type: "SHOW_STARTED" }, { elapsedMs: 400 });
    const reader = new ShowReader({ ...board, show }, now, () => now);
    expect(reader.read().share).toBeCloseTo(0.4);
    now += 100;
    expect(reader.read().share).toBeCloseTo(0.5);
    // Somebody has pressed a key, and the message was slow.
    const { step } = reader.read();
    const news = { ...show, step: { ...show.step }, elapsedMs: 450 };
    reader.follow({ ...board, show: news }, now);
    expect(reader.read().share).toBeCloseTo(0.5);
    expect(reader.read().step).toBe(step);
  });

  test("makes room for the final page bit by bit", () => {
    let now = 0;
    const show = showOf({ type: "WINNER_REVEALED", figures: [0] });
    const board = { ...createBoard([1, 2]), show };
    const reader = new ShowReader(board, now, () => now);
    expect(reader.read().cover).toBe(0);
    reader.makeRoom(0.5);
    now += 300;
    const { cover = 0 } = reader.read();
    expect(cover).toBeGreaterThan(0);
    expect(cover).toBeLessThan(0.5);
    now += 5000;
    expect(reader.read().cover).toBe(0.5);
  });
});
