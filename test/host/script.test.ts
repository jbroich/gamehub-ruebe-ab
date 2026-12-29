import { describe, expect, test } from "vitest";
import { announcements, lines } from "../../src/client/host/lines.ts";
import { minigames } from "../../src/client/minigames/list.ts";
import { Script, writeScript } from "../../src/client/host/script.ts";
import { Match } from "../../src/server/match.ts";
import { type BoardEvent, type Dice, rules } from "../../src/shared/board.ts";
import { createRandom } from "../../src/shared/random.ts";
import { startStandIn } from "../stand-in.ts";

const names = ["Mia", "Jonas", "Knarz", "Zunder", "Baron", "Locke"];

function listTexts(part: unknown): string[] {
  if (typeof part === "string") return [part];
  return Object.values(part as object).flatMap(listTexts);
}
const boardLines = listTexts(lines);
const allLines = [...boardLines, ...listTexts(announcements)];

/** Everything that happens while bots play a whole session. */
function playSession(figureCount: number, seed: number, rounds: 5 | 8 | 12) {
  let now = 0;
  const match = new Match({
    playerIds: Array.from({ length: figureCount }, () => undefined),
    rounds,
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
  return { events, cast: { names: names.slice(0, figureCount), rounds } };
}

const sessions = [4, 6].flatMap((figureCount) =>
  Array.from({ length: 12 }, (_, seed) =>
    playSession(figureCount, seed, rules.roundChoices[seed % 3] ?? 5),
  ),
);

describe("her lines", () => {
  test("are many, and all of them different", () => {
    expect(boardLines.length).toBeGreaterThan(120);
    expect(new Set(allLines).size).toBe(allLines.length);
  });

  test("are short, even with names in them", () => {
    const long = allLines
      .map((line) =>
        line
          .replaceAll(/\{(name|other)\}/g, "Splitter")
          .replaceAll("{round}", "12"),
      )
      .filter((line) => line.length > 60);
    expect(long).toEqual([]);
  });

  test("only have gaps that somebody fills", () => {
    for (const line of allLines) {
      expect(line.replaceAll(/\{(name|other|round)\}/g, "")).not.toMatch(
        /[{}]/,
      );
    }
  });

  test("announce every minigame there is, and nothing else", () => {
    expect(Object.keys(announcements).toSorted()).toEqual(
      Object.keys(minigames).toSorted(),
    );
  });
});

describe("a whole session", () => {
  test("sounds the same for whoever reloads the page in the middle", () => {
    for (const { events, cast } of sessions) {
      const all = writeScript(events, cast).remarks;
      const half = Math.floor(events.length / 2);
      // The rest comes over the network, as other objects with the same content.
      const later = [...events.slice(0, half), ...structuredClone(events)];
      const reloaded = later.toSpliced(half, half);
      const again = writeScript(reloaded, cast).remarks;
      expect([...again.values()]).toEqual([...all.values()]);
    }
  });

  test("never knows more than what has happened", () => {
    const { events, cast } = sessions[0] as (typeof sessions)[number];
    const all = writeScript(events, cast).remarks;
    events.forEach((event, index) => {
      // Everybody is paid in the same moment.
      if (event.type === "PAID_OUT") return;
      const known = writeScript(events.slice(0, index + 1), cast).remarks;
      expect(known.get(event)).toEqual(all.get(event));
    });
  });

  test("has no line twice, not even next to the winner", () => {
    for (const { events, cast } of sessions) {
      const script = new Script(cast);
      const said: string[] = [];
      events.forEach((event, index) => {
        const before = events[index - 1];
        if (event.type === "DUEL_WON") {
          said.push(script.judge([[event.winner], [event.loser]])?.text ?? "");
        }
        const later = events.slice(index + 1);
        if (event.type === "PAID_OUT" && before?.type !== "PAID_OUT") {
          const paid = [event, ...later]
            .filter((one) => one.type === "PAID_OUT")
            .slice(0, cast.names.length);
          const groups = [1, 2, 3, 4, 5, 6]
            .map((placement) =>
              paid
                .filter((one) => one.placement === placement)
                .map(({ figure }) => figure),
            )
            .filter(({ length }) => length > 0);
          const verdict = script.judge(groups);
          expect(verdict).toBeDefined();
          said.push(verdict?.text ?? "");
        }
        said.push(script.follow(event, later)?.text ?? "");
      });
      const spoken = said.filter(Boolean);
      expect(new Set(spoken).size).toBe(spoken.length);
    }
  });

  test("leaves room for others, but not when something big happens", () => {
    let remarkCount = 0;
    let eventCount = 0;
    for (const { events, cast } of sessions) {
      const { remarks } = writeScript(events, cast);
      remarkCount += remarks.size;
      eventCount += events.filter(
        ({ type }) => !["STEPPED", "PICKED", "ROUND_STARTED"].includes(type),
      ).length;
      const traps = events.filter(({ type }) => type === "TRAPPED");
      const heard = traps.filter((event) => remarks.has(event));
      expect(heard.length).toBe(Math.min(traps.length, lines.trap.length));
      const last = events.at(-1) as BoardEvent;
      expect(last.type).toBe("FINISHED");
      expect(remarks.has(last)).toBe(true);
    }
    const share = remarkCount / eventCount;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.5);
  });
});

test("she does not talk about everything somebody buys on the way", () => {
  let boughtCount = 0;
  let heardCount = 0;
  let stoleTowerCount = 0;
  for (const { events, cast } of sessions) {
    const { remarks } = writeScript(events, cast);
    let stolenBefore = 0;
    for (const event of events) {
      const isPurchase =
        event.type === "TURF_CLAIMED" || event.type === "TURF_TAKEN_OVER";
      if (!isPurchase || !event.isPassing) continue;
      if (event.type === "TURF_TAKEN_OVER" && event.isExtended) {
        // Nobody may miss that, wherever it happens, as long as she has a line.
        if (stolenBefore < lines.towerTaken.length) {
          expect(remarks.has(event)).toBe(true);
        }
        stolenBefore++;
        stoleTowerCount++;
        continue;
      }
      boughtCount++;
      if (remarks.has(event)) heardCount++;
    }
  }
  expect(heardCount).toBeGreaterThan(0);
  expect(heardCount).toBeLessThan(boughtCount / 3);
  expect(stoleTowerCount).toBeGreaterThan(0);
});

describe("single remarks", () => {
  const cast = { names: names.slice(0, 4), rounds: 5 };
  const tell = (...events: BoardEvent[]) => {
    const { remarks } = writeScript(events, cast);
    return events.map((event) => remarks.get(event));
  };
  const turn = (figure: number): BoardEvent => ({
    type: "TURN_STARTED",
    figure,
  });
  const round = (number: number): BoardEvent => ({
    type: "ROUND_STARTED",
    round: number,
  });
  const matches = (pool: readonly string[], text = "") =>
    pool.some((line) => {
      const parts = line.split(/\{\w+\}/).filter((part) => part.trim());
      return parts.every((part) => text.includes(part));
    });

  test.each([
    [1, lines.start],
    [2, lines.round],
    [4, lines.penultimate],
    [5, lines.last],
  ])("open round %i, before its first turn", (number, pool) => {
    const [first, second] = tell(round(number), turn(0));
    expect(matches(pool, first?.text)).toBe(true);
    expect(second).toBeUndefined();
  });

  test.each<[Dice, readonly string[] | undefined]>([
    [[6, 5], lines.goodRoll],
    [[1, 2], lines.badRoll],
    [[4, 4], lines.doubles],
    [[4, 3], undefined],
  ])("judge the dice %j", (dice, pool) => {
    const [remark] = tell({ type: "ROLLED", figure: 0, dice });
    if (pool) expect(matches(pool, remark?.text)).toBe(true);
    else expect(remark).toBeUndefined();
  });

  test("notice whoever gives away the last coin", () => {
    const [first, second] = tell(
      { type: "TURF_CLAIMED", figure: 1, pad: 9, price: 8 },
      { type: "TOLL_PAID", figure: 1, owner: 0, pad: 4, amount: 2 },
    );
    expect(matches(lines.claimed, first?.text)).toBe(true);
    expect(matches(lines.broke, second?.text)).toBe(true);
    expect(second?.text).toContain("Jonas");
  });

  test("celebrate whoever comes back from the last place", () => {
    const claim = (figure: number, pad: number): BoardEvent => ({
      type: "TURF_CLAIMED",
      figure,
      pad,
      price: 0,
    });
    const said = tell(
      claim(0, 1),
      claim(1, 2),
      claim(3, 3),
      round(3),
      claim(2, 4),
      claim(2, 5),
      round(4),
    );
    expect(matches(lines.comeback, said.at(-1)?.text)).toBe(true);
    expect(said.at(-1)?.text).toContain("Knarz");
  });

  test("bow to whoever beats all the others alone", () => {
    const script = new Script(cast);
    script.follow({ type: "STEW_STARTED", figure: 1 });
    const alone = script.judge([[1], [0, 2, 3]])?.text;
    expect(matches(lines.loneWinner, alone)).toBe(true);
    expect(alone).toContain("Jonas");
    const together = script.judge([[0, 2, 3], [1]])?.text;
    expect(matches(lines.winners, together)).toBe(true);
  });

  test("find something new to say when a duel comes back", () => {
    const script = new Script(cast);
    const start: BoardEvent = {
      type: "DUEL_STARTED",
      challenger: 0,
      opponent: 1,
    };
    script.follow(start);
    const first = script.announce("feint")?.text;
    for (let count = 0; count < 6; count++) script.follow(start);
    const second = script.announce("feint")?.text;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
  });
});
