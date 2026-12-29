import { describe, expect, test } from "vitest";
import { askPlayer } from "../src/client/decisions.ts";
import { describeNews } from "../src/client/news.ts";
import { describeTurn } from "../src/client/turns.ts";
import { findBriefingMs, findOpening } from "../src/client/useBoardShow.ts";
import type {
  BoardEvent,
  BoardView,
  Decision,
  Teams,
} from "../src/shared/board.ts";
import type { PlayerView } from "../src/shared/messages.ts";

const players: PlayerView[] = ["Mia", "Jonas", "Baron", "Splitter"].map(
  (name, figure) => ({
    name,
    figure,
    bot: figure > 1,
    host: figure === 0,
    you: figure === 0,
    joined: true,
    present: true,
  }),
);

describe("the news", () => {
  test("tell what everybody rolled, and put all payouts into one line", () => {
    const dice = [1, 2] as const;
    const events: BoardEvent[] = [
      { type: "PAID_OUT", figure: 1, placement: 1, amount: 10 },
      { type: "PAID_OUT", figure: 0, placement: 2, amount: 6 },
      { type: "ROUND_STARTED", round: 2 },
      { type: "TURN_STARTED", figure: 2 },
      { type: "ROLLED", figure: 2, dice },
      { type: "PICKED", figure: 2, die: 1 },
      { type: "TURN_STARTED", figure: 0 },
      { type: "ROLLED", figure: 0, dice },
      { type: "PICKED", figure: 0, die: 2 },
    ];
    expect(describeNews(events, players)).toEqual([
      "Zahltag: Jonas 10, Mia 6",
      "Runde 2. Würfel raus, ihr Rüben!",
      "Baron nimmt die 1.",
      "Du bist dran! Beweg dein Gemüse.",
      "Mia nimmt die 2.",
    ]);
  });

  test("tell when somebody could have done something, but did not", () => {
    const kinds = ["TURF", "SWAP", "DUEL"] as const;
    const lines = describeNews(
      kinds.map((kind) => ({ type: "PASSED", figure: 2, kind })),
      players,
    );
    expect(new Set(lines).size).toBe(kinds.length);
    for (const line of lines) expect(line).toMatch(/^Baron .+\.$/);
  });

  test("tell why nothing happens on a turf", () => {
    const lines = describeNews(
      [
        { type: "OWN_TURF_VISITED", figure: 0, pad: 7 },
        { type: "TURF_TOO_EXPENSIVE", figure: 2, pad: 50, price: 12 },
      ],
      players,
    );
    expect(lines).toEqual([
      "Mia schaut im eigenen Revier vorbei. Steht noch.",
      "Das Revier kostet 12 Kohle. Baron hat sie nicht.",
    ]);
  });

  test("tell what is in a stew, and who is with whom", () => {
    const tell = (teams?: Teams) =>
      describeNews(
        [{ type: "TEAMS_DRAWN", figure: 1, ...(teams && { teams }) }],
        players,
      ).join();
    expect(tell([[1], [0, 2, 3]])).toBe(
      "Einer gegen alle: Jonas gegen Mia, Baron und Splitter.",
    );
    expect(
      tell([
        [1, 2],
        [0, 3],
      ]),
    ).toBe("Zwei gegen zwei: Jonas und Baron gegen Mia und Splitter.");
    // Nobody is named if there is a mole among them.
    expect(tell()).toBe("Wer mit wem? Sagt keiner.");
    expect(
      describeNews(
        [
          { type: "STEW_STARTED", figure: 1 },
          { type: "STEW_LEFTOVERS", figure: 2, pad: 9, amount: 2 },
        ],
        players,
      ),
    ).toEqual([
      "Eintopf! Jonas fliegt rein und zieht alle mit.",
      "Der Eintopf ist alle. Baron kratzt 2 Kohle vom Boden.",
    ]);
  });

  test("leave out single steps", () => {
    const events: BoardEvent[] = [
      { type: "STEPPED", figure: 0, from: 0, to: 1 },
      { type: "CASH_FOUND", figure: 0, pad: 1, amount: 3 },
      { type: "STEPPED", figure: 1, from: 0, to: 1 },
    ];
    expect(describeNews(events, players)).toEqual([
      "Mia findet 3 Kohle im Dreck.",
    ]);
  });

  test("do not claim that someone paid who is broke", () => {
    const toll = { type: "TOLL_PAID", figure: 0, owner: 1, pad: 7 } as const;
    const [paid, broke] = describeNews(
      [
        { ...toll, amount: 2 },
        { ...toll, amount: 0 },
      ],
      players,
    );
    expect(paid).toContain("blecht 2 Kohle");
    expect(broke).not.toContain("blecht");
  });
});

describe("a question", () => {
  function ask(decision: Decision, pad: number, stepsLeft = 0) {
    const board: BoardView = {
      you: 0,
      round: 1,
      rounds: 5,
      phase: "WALK",
      order: [0, 1, 2, 3],
      turn: { figure: 0, stepsLeft },
      figures: players.map((_, figure) => ({
        pad: figure === 0 ? pad : 3,
        cash: 10 + figure,
      })),
      turfs: [{ pad: 50, owner: 1, takeoverPrice: 12 }],
    };
    return askPlayer(decision, board, players);
  }

  test("about the dice says where they lead", () => {
    // The fork at pad 6 leads to pad 7 or over the bridge to pad 97.
    const question = ask({ kind: "DIE", options: [3, 6], fallback: 6 }, 1);
    expect(question.options).toEqual([
      { choice: 3, label: "Die 3", detail: "Tausch" },
      { choice: 6, label: "Die 6", detail: "Revier oder Kohle" },
    ]);
    expect(question.warning).toContain("6");
  });

  test("about the way uses the signs of the district", () => {
    const { options, warning } = ask(
      { kind: "WAY", options: [7, 97], fallback: 7 },
      6,
      1,
    );
    expect(options.map(({ label }) => label)).toEqual([
      "Geradeaus",
      "Über die Brücke",
    ]);
    expect(warning).toContain("Geradeaus");
  });

  test("about a turf names the price and the owner", () => {
    const options = [50, "PASS"] as const;
    const decision = { kind: "TURF", options, fallback: "PASS" } as const;
    const taken = ask({ ...decision, price: 12 }, 50);
    expect(taken.title).toContain("Jonas");
    expect(taken.options[0]?.label).toContain("12");
    const free = ask({ ...decision, options: [7, "PASS"], price: 8 }, 7);
    expect(free.title).toContain("frei");
    expect(free.options[1]).toEqual({ choice: "PASS", label: "Lass stecken" });
  });

  test("on the way is short, and says what a watchtower brings", () => {
    const free = {
      kind: "TURF",
      options: [7, "WITH_TOWER", "PASS"],
      fallback: "PASS",
      price: 8,
    } as const;
    expect(ask(free, 7, 3)).toEqual({
      title: "Das Revier ist frei. Krallen?",
      options: [
        { choice: 7, label: "Her damit für 8 Kohle" },
        {
          choice: "WITH_TOWER",
          label: "Mit Turm, 18 Kohle",
          detail: "Zählt doppelt, Wegzoll auch",
        },
        { choice: "PASS", label: "Weiter" },
      ],
      warning: "Wer pennt, läuft weiter.",
    });
    const own = {
      kind: "EXTEND",
      options: [7, "PASS"],
      fallback: "PASS",
      price: 10,
    } as const;
    const { options, warning } = ask(own, 7, 3);
    expect(options[0]?.label).toBe("Ausbauen für 10 Kohle");
    expect(warning).toBe("Wer pennt, läuft weiter.");
    expect(ask(own, 7).warning).toBe("Wer pennt, baut nichts.");
  });

  test("says where the toll of a moment ago has gone", () => {
    const { options } = ask(
      {
        kind: "TURF",
        options: [50, "PASS"],
        fallback: "PASS",
        price: 10,
        credit: 2,
      },
      50,
      3,
    );
    expect(options[0]).toMatchObject({
      label: "Weg da, 10 Kohle!",
      detail: "2 Wegzoll schon abgezogen",
    });
  });

  test("about someone else shows their name and what counts", () => {
    const options = [1, 2, 3, "PASS"] as const;
    const swap = ask({ kind: "SWAP", options, fallback: "PASS" }, 4);
    expect(swap.options[0]).toEqual({
      choice: 1,
      label: "Jonas",
      detail: "Großmarkt",
    });
    const duel = ask({ kind: "DUEL", options, fallback: "PASS" }, 2);
    expect(duel.options[1]).toMatchObject({ label: "Baron" });
    expect(duel.options[1]?.detail).toContain("12 Kohle");
  });
});

describe("whoever has to wait", () => {
  function describeFor(changes: Partial<BoardView>) {
    const board: BoardView = {
      you: 0,
      round: 3,
      rounds: 5,
      phase: "PAD",
      order: [2, 3, 0, 1],
      figures: players.map(() => ({ pad: 50, cash: 10 })),
      turfs: [],
      ...changes,
    };
    return describeTurn(board, players);
  }

  test("sees what the others think about", () => {
    const turn = { figure: 2, dice: [3, 5], stepsLeft: 0 } as const;
    const kinds = ["DIE", "WAY", "TURF", "EXTEND", "SWAP", "DUEL"] as const;
    const texts = kinds.map(
      (deciding) => describeFor({ turn: { ...turn, deciding } })?.now,
    );
    for (const text of texts) expect(text).toMatch(/^Baron überlegt/);
    expect(new Set(texts).size).toBe(kinds.length);
    expect(texts[0]).toContain("die 3 oder die 5");

    const turfs = [{ pad: 50, owner: 1, takeoverPrice: 12 }];
    const takeover = describeFor({
      turn: { ...turn, deciding: "TURF" },
      turfs,
    });
    expect(takeover?.now).toContain("Jonas");
  });

  test("knows who comes next, and what comes last", () => {
    const after = (figure: number) =>
      describeFor({ turn: { figure, stepsLeft: 0 } })?.next;
    expect(after(2)).toContain("Splitter");
    expect(after(3)).toBe("Danach bist du dran!");
    expect(after(0)).toContain("Jonas");
    expect(after(1)).toContain("Minispiel");
    expect(describeFor({ phase: "MINIGAME" })).toBeUndefined();
  });
});

test("a page without a scene leaves time to read who is with whom", () => {
  const stew = { type: "STEW_STARTED", figure: 0 } as const;
  const teams = { type: "TEAMS_DRAWN", figure: 0 } as const;
  expect(findBriefingMs([stew, teams])).toBeGreaterThan(2500);
  // Whoever reloads the page has to be back in the game at once.
  expect(findBriefingMs([])).toBe(0);
  expect(findBriefingMs([stew, teams, stew])).toBe(0);
});

describe("a scene that is ready later than the page", () => {
  const start = { type: "TURN_STARTED", figure: 0 } as const;
  const roll = { type: "ROLLED", figure: 0, dice: [1, 2] } as const;
  const pick = { type: "PICKED", figure: 0, die: 2 } as const;

  test("still announces the turn that has just begun", () => {
    const before = { type: "ROUND_STARTED", round: 1 } as const;
    expect(findOpening([before, start])).toBe(1);
    expect(findOpening([before, start, roll])).toBe(1);
  });

  test("does not repeat what is over", () => {
    expect(findOpening([])).toBe(0);
    expect(findOpening([start, roll, pick])).toBe(3);
    expect(findOpening([start, roll, pick, start])).toBe(3);
  });
});
