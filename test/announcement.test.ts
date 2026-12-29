import { describe, expect, test } from "vitest";
import { announce } from "../src/client/announcement.ts";
import { findOffer, OfferMemory } from "../src/client/offers.ts";
import { usedPadKinds } from "../src/client/pads.ts";
import type { BoardEvent, BoardView } from "../src/shared/board.ts";
import { district } from "../src/shared/map.ts";
import type { PlayerView } from "../src/shared/messages.ts";

const players: PlayerView[] = ["Mia", "Jonas", "Baron"].map((name, figure) => ({
  name,
  figure,
  bot: figure > 1,
  host: figure === 0,
  you: figure === 0,
  joined: true,
  present: true,
}));

function createView(changes: Partial<BoardView> = {}): BoardView {
  return {
    you: 0,
    round: 1,
    rounds: 5,
    tempo: "EASY",
    phase: "ROLL",
    order: [1, 0, 2],
    turn: { figure: 1, stepsLeft: 0 },
    figures: players.map(() => ({ pad: 3, cash: 10 })),
    turfs: [],
    ...changes,
  };
}

const say = (events: readonly BoardEvent[], changes?: Partial<BoardView>) =>
  announce(createView(changes), players, events);

describe("the announcement", () => {
  const steps = { type: "STEPPED", figure: 1, from: 3, to: 4 } as const;
  const toll = {
    type: "TOLL_PAID",
    figure: 1,
    owner: 0,
    pad: 4,
    amount: 2,
  } as const;

  test("tells one after the other where their first turf is", () => {
    const deal = (figure: number, pad: number) =>
      ({ type: "TURF_DEALT", figure, pad }) as const;
    const { turn, ...others } = createView();
    expect(turn).toBeDefined();
    expect(announce(others, players, [deal(0, 57)])).toMatchObject({
      text: "Dein erstes Revier: Imbissgasse!",
      tone: "OWN",
      figure: 0,
    });
    expect(announce(others, players, [deal(1, 57)])).toMatchObject({
      text: "Revier für Jonas: Imbissgasse",
      tone: "NEWS",
      figure: 1,
    });
  });

  test("says whose turn it is and who comes next, as long as nothing happens", () => {
    expect(say([])).toMatchObject({
      text: "Jonas würfelt",
      tone: "CALM",
      next: "Danach bist du dran!",
    });
    const own = { turn: { figure: 0, stepsLeft: 0 } };
    expect(say([], own)).toMatchObject({
      text: "Du bist dran!",
      tone: "OWN",
      next: "Danach: Baron",
    });
    const last = { turn: { figure: 2, stepsLeft: 0 } };
    expect(say([], last)?.next).toBe("Danach: Minispiel");
  });

  test("is about the latest thing that is worth a line, and nothing else", () => {
    const line = say([toll, steps]);
    expect(line).toMatchObject({ text: "Jonas zahlt dir 2 Wegzoll" });
    // Whoever reads that does not have to know who comes next.
    expect(line?.next).toBeUndefined();
    const turn = { type: "TURN_STARTED", figure: 0 } as const;
    expect(say([toll, turn])?.tone).toBe("OWN");
    expect(say([steps], { phase: "WALK" })?.text).toBe("Jonas läuft");
  });

  test("explains what the news mean, from the view of this player", () => {
    expect(say([toll])?.detail).toBe("Das Revier gehört dir.");
    const claim = { type: "TURF_CLAIMED", pad: 3, price: 8 } as const;
    expect(say([{ ...claim, figure: 0 }])?.detail).toBe(
      "8 Kohle weg. Wer drauftritt, zahlt dir ab jetzt Wegzoll.",
    );
    expect(say([{ ...claim, figure: 1 }])?.detail).toBe(
      "Wer drauftritt, zahlt Jonas ab jetzt Wegzoll.",
    );
    const swap = { type: "SWAPPED", figure: 1, other: 0 } as const;
    expect(say([{ ...swap, from: 57, to: 3 }])?.detail).toMatch(
      /^Jonas ist jetzt hier: .+\. Du bist jetzt hier: Imbissgasse\.$/,
    );
    // Nothing to explain about these
    expect(say([steps])?.detail).toBeUndefined();
    expect(say([])?.detail).toBeUndefined();
  });

  test("is loud about what hurts, and names this player", () => {
    const robbery = {
      type: "TURF_TAKEN_OVER",
      figure: 1,
      previousOwner: 0,
      pad: 4,
      price: 12,
    } as const;
    expect(say([robbery])).toMatchObject({
      text: "Jonas klaut dein Revier!",
      tone: "LOUD",
    });
    const own = { ...robbery, figure: 0, previousOwner: 2 };
    expect(say([own])?.text).toBe("Du klaust ein Revier von Baron!");
  });

  test("tells everybody on payday what they get themselves", () => {
    const pay = (figure: number, amount: number) =>
      ({ type: "PAID_OUT", figure, placement: 1, amount }) as const;
    expect(say([pay(1, 8), pay(0, 5), pay(2, 3)])?.text).toBe(
      "Zahltag! 5 Kohle für dich.",
    );
  });

  test("leaves the stage to the awards", () => {
    expect(say([], { phase: "AWARDS" })).toBeUndefined();
  });
});

describe("what somebody else is asked", () => {
  const common = { figure: 1, fallback: "PASS", remainingMs: 9000 } as const;

  test("names whoever sees it, and who loses a turf", () => {
    const duel = { ...common, kind: "DUEL", options: [0, 2, "PASS"] } as const;
    const offer = findOffer(createView({ othersDecision: duel }), players);
    expect(offer?.options.map(({ label }) => label)).toEqual([
      "Dich!",
      "Baron",
      "Heute nicht",
    ]);
    const othersDecision = {
      ...common,
      kind: "TURF",
      options: [3, "PASS"],
      price: 10,
    } as const;
    const turfs = [{ pad: 3, owner: 0, takeoverPrice: 12 }];
    const theft = findOffer(createView({ othersDecision, turfs }), players);
    expect(theft?.title).toBe("Dir das Revier klauen?");
    expect(theft?.options[0]?.label).toContain("10 Kohle");
  });

  test("stays until everybody has seen the answer", () => {
    const duel = { ...common, kind: "DUEL", options: [0, 2, "PASS"] } as const;
    const memory = new OfferMemory();
    const follow = (running: readonly BoardEvent[], isOpen = false) =>
      memory.follow(
        createView(isOpen ? { othersDecision: duel } : {}),
        players,
        running,
      );
    const answer = { type: "DECIDED", figure: 1, kind: "DUEL" } as const;
    expect(follow([], true)?.chosen).toBeUndefined();
    // The page knows it, but the scene is not that far.
    expect(follow([])?.options).toHaveLength(3);
    expect(follow([])?.chosen).toBeUndefined();
    expect(follow([{ ...answer, choice: 2 }])?.chosen).toBe(1);
    expect(follow([])).toBeUndefined();
  });

  test("is nothing if nobody is asked", () => {
    expect(findOffer(createView(), players)).toBeUndefined();
  });
});

test("the explanation knows every kind of pad where somebody may stop", () => {
  const kinds = new Set(district.map(({ kind }) => kind));
  // Everybody leaves it with their first step.
  kinds.delete("START");
  expect(new Set(usedPadKinds)).toEqual(kinds);
});
