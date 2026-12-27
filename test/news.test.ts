import { describe, expect, test } from "vitest";
import { askPlayer } from "../src/client/decisions.ts";
import { describeNews } from "../src/client/news.ts";
import type { BoardEvent, BoardView, Decision } from "../src/shared/board.ts";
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
  const dice = [1, 2] as const;

  test("put rolls and payouts of everyone into one line each", () => {
    const events: BoardEvent[] = [
      { type: "PAID_OUT", figure: 1, placement: 1, amount: 10 },
      { type: "PAID_OUT", figure: 0, placement: 2, amount: 6 },
      { type: "ROUND_STARTED", round: 2 },
      { type: "ROLLED", figure: 0, dice, picked: 2 },
      { type: "ROLLED", figure: 2, dice, picked: 1 },
    ];
    expect(describeNews(events, players)).toEqual([
      "Zahltag: Jonas 10, Mia 6",
      "Runde 2. Würfel raus, ihr Rüben!",
      "Gewürfelt: Mia 2, Baron 1",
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
      figures: players.map((_, figure) => ({
        pad: figure === 0 ? pad : 3,
        cash: 10 + figure,
        stepsLeft,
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
