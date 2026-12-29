import { describe, expect, test } from "vitest";
import { groupByPlacement, planShow } from "../src/server/show.ts";
import {
  type AwardView,
  rules,
  type ShowEvent,
  type Tally,
  tempoNames,
  waitMsOf,
} from "../src/shared/board.ts";
import { startLocalSession } from "./local.ts";
import { startStandIn } from "./stand-in.ts";

const nothing: Tally = {
  MINIGAMES_WON: 0,
  TRAPS: 0,
  TOLL_PAID: 0,
  DUELS: 0,
  STEPS: 0,
  KIOSK_CASH: 0,
};
const awards: AwardView[] = [
  { award: "TRAPS", figures: [1], count: 3 },
  { award: "STEPS", figures: [0, 1], count: 60 },
];
const plan = (placements: number[], given = awards) =>
  planShow({
    awards: given,
    tallies: placements.map(() => nothing),
    placements,
  });
const typesOf = (steps: readonly ShowEvent[]) => steps.map(({ type }) => type);

describe("the order of the show", () => {
  test("counts before anybody gets something, and names the winner last", () => {
    expect(typesOf(plan([2, 1, 4, 3]))).toEqual([
      "SHOW_STARTED",
      "AWARD_ANNOUNCED",
      "AWARD_COUNTED",
      "AWARD_GIVEN",
      "AWARD_ANNOUNCED",
      "AWARD_COUNTED",
      "AWARD_GIVEN",
      "RECKONING_STARTED",
      "PLACE_REVEALED",
      "PLACE_REVEALED",
      "DECIDER_STARTED",
      "WINNER_REVEALED",
    ]);
    expect(plan([2, 1, 4, 3]).slice(-4)).toEqual([
      { type: "PLACE_REVEALED", placement: 4, figures: [2] },
      { type: "PLACE_REVEALED", placement: 3, figures: [3] },
      // In the order of their numbers, or everybody would know.
      { type: "DECIDER_STARTED", figures: [0, 1] },
      { type: "WINNER_REVEALED", figures: [1] },
    ]);
  });

  test("goes on without any award", () => {
    expect(typesOf(plan([1, 2], [])).slice(0, 3)).toEqual([
      "SHOW_STARTED",
      "AWARDS_MISSING",
      "RECKONING_STARTED",
    ]);
  });

  test.each<[number[], ShowEvent[]]>([
    [
      // Nobody is second, so the third comes before the decision.
      [1, 1, 3],
      [
        { type: "PLACE_REVEALED", placement: 3, figures: [2] },
        { type: "DECIDER_STARTED", figures: [0, 1] },
        { type: "WINNER_REVEALED", figures: [0, 1] },
      ],
    ],
    [
      [2, 1, 2],
      [
        { type: "DECIDER_STARTED", figures: [0, 1, 2] },
        { type: "WINNER_REVEALED", figures: [1] },
      ],
    ],
    [
      [1, 1, 1, 1],
      [
        { type: "DECIDER_STARTED", figures: [0, 1, 2, 3] },
        { type: "WINNER_REVEALED", figures: [0, 1, 2, 3] },
      ],
    ],
    [
      [3, 1, 3, 2, 3, 3],
      [
        { type: "PLACE_REVEALED", placement: 3, figures: [0, 2, 4, 5] },
        { type: "DECIDER_STARTED", figures: [1, 3] },
        { type: "WINNER_REVEALED", figures: [1] },
      ],
    ],
  ])("shares places: %j", (placements, end) => {
    const steps = plan(placements, []);
    const start = typesOf(steps).indexOf("RECKONING_STARTED") + 1;
    expect(steps.slice(start)).toEqual(end);
  });

  test.each(tempoNames)("takes 35 to 50 seconds with tempo %s", (tempo) => {
    for (const placements of [
      [1, 2, 3, 4],
      [1, 2, 3, 4, 5, 6],
    ]) {
      const waits = plan(placements).map((step) => waitMsOf(step, tempo));
      const seconds = waits.reduce((sum, ms) => sum + ms, 0) / 1000;
      expect(seconds).toBeGreaterThan(35);
      expect(seconds).toBeLessThan(50.5);
    }
  });
});

/** A session right after its last round. */
function openShow({ players = 2, seed = 1, isBrisk = true } = {}) {
  const game = startLocalSession({ players, seed, startContest: startStandIn });
  game.session.setRounds("Mia", 5);
  if (isBrisk) game.session.setTempo("Mia", "BRISK");
  game.session.start("Mia");
  const isShowing = () => {
    const { phase } = game.session.viewFor("Mia");
    return phase.name === "PLAYING" && phase.board.show !== undefined;
  };
  game.playToTheEnd(isShowing);
  const show = (playerId = "Mia") => {
    const { board } = game.phaseFor(playerId, "PLAYING");
    if (!board.show) throw new Error("The show is over");
    return board.show;
  };
  const isOver = () => game.session.viewFor("Mia").phase.name === "FINISHED";
  return { ...game, show, isOver };
}

describe("whoever wants to go on", () => {
  test("has to wait for everybody else", () => {
    const { session, show, pass } = openShow({ players: 3 });
    const { step, unready } = show();
    expect(unready).toEqual([0, 1, 2]);
    pass(1);
    session.setReady("Mia");
    session.setReady("Mia");
    session.setReady("Lena");
    expect(show("Jonas").unready).toEqual([1]);
    pass(0.5);
    expect(show().step).toEqual(step);
    session.setReady("Jonas");
    pass(0.1);
    expect(show().step).not.toEqual(step);
    // The next step belongs to everybody again.
    expect(show().unready).toEqual([0, 1, 2]);
  });

  test("does not wait for bots, nor for whoever has left", () => {
    const { session, show, pass } = openShow({ players: 3 });
    session.disconnect("Lena");
    session.disconnect("Jonas");
    pass(6);
    const { step, unready } = show();
    expect(unready).toEqual([0]);
    pass(1);
    session.setReady("Mia");
    pass(0.1);
    expect(show().step).not.toEqual(step);
  });

  test("cannot skip a step before it was to be seen", () => {
    const { session, show, pass } = openShow();
    pass(1);
    for (const name of ["Mia", "Jonas"]) session.setReady(name);
    pass(0.1);
    const { step, elapsedMs } = show();
    expect(elapsedMs).toBeLessThanOrEqual(100);
    // Meant for the step before, and arrives too late.
    for (const name of ["Mia", "Jonas"]) session.setReady(name);
    expect(show().unready).toHaveLength(2);
    pass(0.5);
    for (const name of ["Mia", "Jonas"]) session.setReady(name);
    pass(0.2);
    expect(show().step).toEqual(step);
    pass(0.2);
    expect(rules.leastShowMs).toBeLessThan(1000);
    expect(show().step).not.toEqual(step);
  });

  test("gets the same outcome as whoever watches everything", () => {
    for (const seed of [1, 2, 3]) {
      const patient = openShow({ seed });
      patient.pass(60);
      const hasty = openShow({ seed });
      while (!hasty.isOver()) {
        for (const name of ["Mia", "Jonas"]) hasty.session.setReady(name);
        hasty.pass(0.1);
      }
      expect(hasty.results).toEqual(patient.results);
      expect(hasty.results).toHaveLength(1);
      expect(hasty.session.history).toEqual(patient.session.history);
    }
  });
});

describe("what the page may know", () => {
  test("nothing says who wins before everybody sees it", () => {
    const { phaseFor, show, pass, isOver } = openShow({ players: 4, seed: 7 });
    const seen: ShowEvent[] = [];
    while (!isOver()) {
      const { step, revealed, counts } = show();
      if (seen.at(-1)?.type !== step.type) seen.push(step);
      const { figures, awards = [] } = phaseFor("Mia", "PLAYING").board;
      for (const { placement } of figures) expect(placement).toBeUndefined();
      const isCounted =
        step.type === "AWARD_COUNTED" || step.type === "AWARD_GIVEN";
      expect(counts !== undefined).toBe(isCounted);
      const given = seen.filter(({ type }) => type === "AWARD_GIVEN").length;
      expect(awards).toHaveLength(given);
      if (step.type !== "WINNER_REVEALED") {
        expect(revealed.every(({ placement }) => placement > 2)).toBe(true);
      }
      pass(0.1);
    }
    expect(seen.at(-1)?.type).toBe("WINNER_REVEALED");
  });

  test("whoever comes back joins in the middle of a step", () => {
    const { session, show, pass } = openShow({ isBrisk: false });
    session.disconnect("Jonas");
    pass(2);
    session.connect("Jonas");
    const { elapsedMs, lengthMs } = show("Jonas");
    expect(elapsedMs).toBeGreaterThan(1900);
    expect(lengthMs).toBe(waitMsOf({ type: "SHOW_STARTED" }, "EASY"));
  });
});

describe("the result", () => {
  test("is sent although nobody stays for the show", () => {
    const { session, results, pass } = openShow();
    pass(1);
    session.disconnect("Mia");
    session.disconnect("Jonas");
    // Five seconds are nothing but a reload, and fifteen more are enough.
    pass(19);
    expect(results).toEqual([]);
    pass(2);
    expect(results).toMatchObject([
      {
        outcome: "COMPLETED",
        // They have played to the end, and that is all the hub wants to know.
        players: [{ finished: true }, { finished: true }],
      },
    ]);
  });

  test("waits for whoever only reloads the page", () => {
    const { session, results, pass, show } = openShow();
    session.disconnect("Mia");
    session.disconnect("Jonas");
    pass(10);
    session.connect("Mia");
    expect(results).toEqual([]);
    expect(show().step.type).not.toBe("SHOW_STARTED");
  });
});

test("equal placements belong together, the best ones first", () => {
  expect(groupByPlacement([3, 1, 1])).toEqual([
    { placement: 1, figures: [1, 2] },
    { placement: 3, figures: [0] },
  ]);
});
