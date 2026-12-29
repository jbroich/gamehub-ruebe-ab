import { describe, expect, test } from "vitest";
import { findFacts } from "../../src/client/ending/facts.ts";
import { encourage } from "../../src/client/ending/LastRoundSign.tsx";
import {
  explainVictory,
  writeHeadline,
} from "../../src/client/ending/show-texts.ts";
import { listStandings } from "../../src/client/ending/standing.ts";
import { lines } from "../../src/client/host/lines.ts";
import { findShowRemark } from "../../src/client/host/use-host.ts";
import { writeScript } from "../../src/client/host/script.ts";
import { countAs } from "../../src/client/items.ts";
import { Match } from "../../src/server/match.ts";
import {
  awardKinds,
  type BoardEvent,
  type BoardView,
} from "../../src/shared/board.ts";
import type { PlayerView } from "../../src/shared/messages.ts";
import { createRandom } from "../../src/shared/random.ts";
import { startStandIn } from "../stand-in.ts";

const names = ["Mia", "Jonas", "Lena", "Tom", "Annegret", "Ben"];
const players: PlayerView[] = names.map((name, figure) => ({
  name,
  figure,
  bot: false,
  host: false,
  you: figure === 0,
  joined: true,
  present: true,
}));

/** @param holdings Bought turfs, gifts and cash, by the number of the figure. */
function rank(holdings: readonly (readonly [number, number, number])[]) {
  const most = Math.max(...holdings.map(([, gifts]) => gifts));
  const board: Pick<BoardView, "figures" | "turfs" | "awards"> = {
    figures: holdings.map(([, , cash]) => ({ pad: 0, cash })),
    turfs: holdings.flatMap(([bought], owner) =>
      Array.from({ length: bought }, (_, pad) => ({
        pad: owner * 20 + pad,
        owner,
        takeoverPrice: 12,
      })),
    ),
    awards: Array.from({ length: most }, (_, index) => ({
      award: "TRAPS",
      count: 1,
      figures: [...holdings.keys()].filter(
        (figure) => (holdings[figure]?.[1] ?? 0) > index,
      ),
    })),
  };
  return listStandings(board);
}

describe("the headline", () => {
  test("names whoever gets something, and why", () => {
    const step = {
      type: "AWARD_GIVEN",
      award: "TRAPS",
      figures: [1, 2],
      count: 1,
    } as const;
    expect(writeHeadline(step, players, [])).toEqual({
      title: "Jonas und Lena!",
      note: "1 Falle. Dafür gibt’s 1 Revier!",
    });
    const alone = { ...step, figures: [1], count: 3 };
    expect(writeHeadline(alone, players, [])).toEqual({
      title: "Jonas!",
      note: "3 Fallen. Dafür gibt’s 1 Revier!",
      figure: 1,
    });
  });

  test("says how a tie was decided, but only if there was one", () => {
    expect(
      explainVictory(
        rank([
          [3, 0, 5],
          [2, 0, 9],
        ]),
      ),
    ).toBe("3 Reviere");
    expect(
      explainVictory(
        rank([
          [2, 1, 5],
          [3, 0, 1],
        ]),
      ),
    ).toMatch(/geschenkt/);
    expect(
      explainVictory(
        rank([
          [3, 0, 5],
          [3, 0, 9],
        ]),
      ),
    ).toMatch(/9 zu 5/);
    expect(
      explainVictory(
        rank([
          [3, 0, 5],
          [3, 0, 5],
        ]),
      ),
    ).toMatch(/genau/);
  });

  test("counts in German", () => {
    for (const award of awardKinds) {
      expect(countAs(award, 1)).toMatch(/^1 \p{L}+$/u);
      expect(countAs(award, 0)).toBe(countAs(award, 2).replace("2", "0"));
    }
  });
});

test("before the last round, everybody hears what is still possible", () => {
  const standings = rank([
    [3, 0, 5],
    [2, 0, 9],
    [3, 0, 1],
  ]);
  expect(encourage(standings, 0)).toMatch(/^Noch ist nichts sicher/);
  expect(encourage(standings, 1)).toMatch(/^Dir fehlt 1 Revier\./);
  expect(encourage(standings, 2)).toMatch(/^Du bist ganz knapp dran/);
});

function playSession(figureCount: number, seed: number) {
  let now = 0;
  const match = new Match({
    playerIds: Array.from({ length: figureCount }, () => undefined),
    rounds: ([5, 8, 12] as const)[seed % 3] ?? 8,
    random: createRandom(seed),
    startContest: startStandIn,
    pace: 1,
    now,
  });
  const events: BoardEvent[] = [];
  while (!match.standings) {
    match.advance((now += 100));
    events.push(...match.takeEvents());
  }
  return { events, board: match.viewFor(0).board };
}

describe("one fact about everybody", () => {
  test("is there for everybody, short, and different from all others", () => {
    const all = new Set<string>();
    for (const figureCount of [2, 4, 6]) {
      for (let seed = 1; seed <= 30; seed++) {
        const facts = findFacts(
          playSession(figureCount, seed).events,
          figureCount,
        );
        expect(facts).toHaveLength(figureCount);
        expect(new Set(facts).size).toBe(figureCount);
        for (const fact of facts) {
          expect(fact.length).toBeLessThanOrEqual(60);
          all.add(fact.replace(/^\d+|^Einmal|^Einen?/, "#"));
        }
      }
    }
    expect(all.size).toBeGreaterThan(20);
  });

  test("really happened", () => {
    const events: BoardEvent[] = [
      { type: "TRAPPED", figure: 1, from: 1, to: 2 },
      { type: "TRAPPED", figure: 1, from: 1, to: 2 },
      {
        type: "TURF_TAKEN_OVER",
        figure: 0,
        previousOwner: 2,
        pad: 4,
        price: 12,
      },
      { type: "STEPPED", figure: 3, from: 0, to: 1 },
    ];
    expect(findFacts(events, 4)).toEqual([
      "Ein Revier geklaut und nicht mal rot geworden.",
      "2-mal in die Falle getappt. Plumps.",
      "Ein Revier geklaut bekommen. Tat gar nicht weh.",
      "Ein einziges Feld gelatscht. Schont die Schuhe.",
    ]);
  });

  test("agrees with what the server has counted", () => {
    const { events, board } = playSession(4, 3);
    findFacts(events, 4).forEach((fact, figure) => {
      const trapped = /^(\S+) in die Falle/.exec(fact)?.[1];
      if (!trapped) return;
      const count = trapped === "Einmal" ? 1 : parseInt(trapped);
      expect(count).toBe(board.tallies?.[figure]?.TRAPS);
    });
  });
});

describe("Kresse on the stage", () => {
  test("asks for exactly what is counted, and says something in every step", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { events } = playSession(6, seed);
      const performance = writeScript(events, { names, rounds: 8 });
      events.forEach((event, index) => {
        const said = findShowRemark(performance, events.slice(0, index + 1));
        if (
          event.type === "AWARD_ANNOUNCED" ||
          event.type === "AWARD_COUNTED"
        ) {
          expect(said?.text).toBe(lines.awardAnnounced[event.award][0]);
        }
        if (event.type === "WINNER_REVEALED") {
          expect(
            event.figures.some((figure) =>
              said?.text.includes(names[figure] ?? "?"),
            ) || event.figures.length > 1,
          ).toBe(true);
        }
        if (event.type === "PLACE_REVEALED") expect(said).toBeDefined();
      });
    }
  });

  test("has a question for every award", () => {
    for (const award of awardKinds) {
      expect(lines.awardAnnounced[award][0]).toMatch(/^Wer .+\?/);
    }
  });
});
