import { describe, expect, test } from "vitest";
import { undercoverDemo } from "../src/client/minigames/undercover/demo.ts";
import {
  tellNews,
  undercover,
} from "../src/client/minigames/undercover/undercover.ts";
import type { FlatMoment } from "../src/client/minigames/frame/flat-picture.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { FakeSpeaker } from "./sound/fake-audio.ts";
import { undercover as server } from "../src/server/minigames/undercover.ts";
import {
  countBodies,
  createHiddenPawn,
  createUndercoverRules,
  undercover as rules,
  type UndercoverDetails,
  type UndercoverSecret,
} from "../src/shared/minigames/undercover.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { watchGame } from "./watch-game.ts";

const names = ["Mia", "Jonas", "Lena", "Tom"];
const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

/** One game among bots, with everything that its pages get to know. */
function record(seed: number) {
  const { rules: game, createBot } = server.create({
    figureCount: 4,
    random: createRandom(seed),
  });
  const bots = range(4).map((position) =>
    createBot({
      position,
      strength: "AVERAGE",
      random: createRandom(100 * seed + position),
    }),
  );
  const steps: {
    pawns: readonly Pawn[];
    details: UndercoverDetails;
    secrets: readonly unknown[];
  }[] = [];
  let { pawns } = game;
  for (let step = 1; !game.isOver; step++) {
    const seen = pawns;
    const wishes = bots.map((steer) => steer(seen, step));
    pawns = game.step(seen, wishes, step);
    steps.push({
      pawns,
      details: game.details as UndercoverDetails,
      secrets: range(4).map((at) => game.privateDetailsFor?.(at)),
    });
  }
  return steps;
}

/** Writes down everything that is painted, instead of painting it. */
function createPaper() {
  const texts: { text: string; x: number; y: number }[] = [];
  const strokes: string[] = [];
  const paper = new Proxy(
    {},
    {
      get: (_, name) =>
        name === "fillText"
          ? (text: string, x: number, y: number) => texts.push({ text, x, y })
          : (...values: unknown[]) =>
              strokes.push(`${String(name)} ${JSON.stringify(values)}`),
      set: (_, name, value) => {
        strokes.push(`${String(name)}=${String(value)}`);
        return true;
      },
    },
  ) as CanvasRenderingContext2D;
  return { paper, texts, strokes };
}

/** What the page of somebody shows in every step, own secrets included. */
function watch(steps: ReturnType<typeof record>, own: number) {
  const [first] = steps;
  if (!first) throw new Error("Nothing was played");
  const round = undercover.start(first.details, 4, first.secrets[own]);
  round.join?.(own);
  let before: Moment | undefined;
  return steps.map(({ pawns, details, secrets }, index) => {
    round.update(details, secrets[own]);
    const shown = round.arrange?.(pawns) ?? pawns;
    const moment: Moment = {
      phase: "PLAYING",
      startsIn: 0,
      step: index + 1,
      seenStep: index + 1,
      pawns: shown,
      winners: [],
    };
    const last = before ?? moment;
    before = moment;
    const speaker = new FakeSpeaker();
    round.sounds?.play(speaker, { now: moment, before: last, own });
    const { paper, texts, strokes } = createPaper();
    const contenders = names.map((name, position) => ({
      figure: position,
      name,
      character: position,
    })) as unknown as FlatMoment["contenders"];
    round.flatPicture.draw(paper, { ...moment, contenders, own });
    return {
      shown,
      texts,
      picture: JSON.stringify([texts, strokes]),
      sounds: JSON.stringify([speaker.played, speaker.kept]),
      // Everything the frame writes onto cards, above heads and at the top
      told: JSON.stringify([
        round.findHappenings?.(moment, last),
        round.tellNews?.(moment, names),
        round.readMeter(moment),
        ...range(4).map((position) => [
          round.readScore?.(position, moment),
          round.describePawn(position, moment),
          round.describeTag?.(position, moment),
        ]),
      ]),
    };
  });
}

describe("the page of one player", () => {
  const steps = record(3);
  const pages = range(4).map((own) => watch(steps, own));
  const onlooker = watch(steps, -1);
  const isHidden = (details: UndercoverDetails, position: number) =>
    !details.unmasked.some((one) => one.position === position);

  test("shows where the others are only if they have no mask", () => {
    let hidden = 0;
    steps.forEach(({ details, pawns }, index) => {
      for (const own of range(4)) {
        const shown = pages[own]?.[index]?.shown ?? [];
        for (const other of range(4)) {
          if (other === own || !isHidden(details, other)) continue;
          expect(shown[other]).toEqual(createHiddenPawn(other));
          hidden++;
        }
        // And the crowd is the same for all of them.
        expect(shown.slice(4)).toEqual(pawns.slice(4));
      }
    });
    expect(hidden).toBeGreaterThan(5000);
  });

  test("shows the own body as the own pawn, all the time", () => {
    steps.forEach(({ secrets, pawns }, index) => {
      for (const own of range(4)) {
        const { body } = secrets[own] as UndercoverSecret;
        const { x, z } = pawns[4 + body] as Pawn;
        expect(pages[own]?.[index]?.shown[own]).toMatchObject({ x, z });
      }
    });
  });

  test("tells and sounds the same as for whoever only watches", () => {
    steps.forEach((_, index) => {
      for (const page of pages) {
        expect(page[index]?.told).toBe(onlooker[index]?.told);
        // Whoever sits in the same room hears nothing about the own body.
        expect(page[index]?.sounds).toBe(onlooker[index]?.sounds);
      }
    });
  });

  test("writes nobody's name onto the flat picture who has a mask", () => {
    let own = 0;
    steps.forEach(({ details }, index) => {
      for (const page of [...pages, onlooker]) {
        const texts = page?.[index]?.texts ?? [];
        own += texts.filter(({ text }) => text === "du").length;
        for (const position of range(4)) {
          if (!isHidden(details, position)) continue;
          const name = names[position] ?? "";
          expect(texts.some(({ text }) => text.includes(name))).toBe(false);
        }
      }
      expect(onlooker[index]?.texts.map(({ text }) => text)).not.toContain(
        "du",
      );
    });
    expect(own).toBeGreaterThan(2000);
  });

  test("draws the same crowd for everybody, apart from the own marks", () => {
    let compared = 0;
    steps.forEach((_, index) => {
      const read = (page: ReturnType<typeof watch> | undefined) =>
        JSON.parse(page?.[index]?.picture ?? "[]") as unknown[][];
      const [, all = []] = read(onlooker);
      for (const page of pages) {
        const isMarked = page[index]?.texts.some(({ text }) => text === "du");
        if (!isMarked) continue;
        // The own marks come last, so everything before them has to be equal.
        const [, strokes = []] = read(page);
        expect(strokes.length).toBeGreaterThan(all.length);
        expect(strokes.slice(0, all.length)).toEqual(all);
        compared++;
      }
    });
    expect(compared).toBeGreaterThan(2000);
  });
});

test.each([2, 4, 6])("a page tells every blow once (%i)", (figureCount) => {
  const { happenings, details, ranking, scores } = watchGame(
    server,
    undercover,
    { figureCount, seed: 2 },
  );
  const { blows } = details as UndercoverDetails;
  const textsOf = (word: string) =>
    happenings.filter(({ text }) => text === word).length;
  const hits = blows.filter(({ victim }) => victim !== undefined).length;
  expect(textsOf("Erwischt!")).toBe(hits);
  expect(textsOf("Daneben!")).toBe(blows.length - hits);
  const values = scores.map((score) => score?.value ?? 0);
  const best = Math.max(...values);
  expect(ranking[0]).toEqual(
    [...values.keys()].filter((position) => values[position] === best),
  );
});

test("the news say who, but never where", () => {
  const details: UndercoverDetails = {
    figureCount: 4,
    looks: [],
    blows: [
      { step: 90, by: 0, body: 5, victim: 2 },
      { step: 300, by: 3, body: 9 },
    ],
    unmasked: [],
    scores: [1, 0, 0, -1],
  };
  expect(tellNews(details, 89, names)).toBe("");
  expect(tellNews(details, 95, names)).toBe("Mia erwischt Lena!");
  expect(tellNews(details, 250, names)).toBe("");
  expect(tellNews(details, 301, names)).toBe("Tom haut eine echte Kartoffel!");
  expect(tellNews(details, rules.duration, names)).toBe("Masken runter!");
});

test("the example finds somebody, and then hits the wrong one", () => {
  for (const count of [2, 3, 4, 5, 6]) {
    for (const own of range(count)) {
      const { rules, steer, length, star } = undercoverDemo.start(count, own);
      let { pawns } = rules;
      for (let step = 1; step <= length; step++) {
        pawns = rules.step(pawns, steer(pawns, step), step);
      }
      const { blows } = rules.details as UndercoverDetails;
      const victim = (star + 1) % count;
      expect(blows).toMatchObject([{ by: star, victim }, { by: star }]);
      expect(blows[1]?.victim).toBeUndefined();
      expect(length - (blows[1]?.step ?? 0)).toBeGreaterThan(45);
    }
  }
}, 30_000);

test("before the room opens, there is nobody to be seen", () => {
  const { details } = createUndercoverRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const round = undercover.start(details, 4);
  expect(round.waitingPawns).toHaveLength(4);
  expect(round.guessInput?.(createHiddenPawn(0))).toEqual(idle);
  expect(countBodies(4)).toBeGreaterThan(4 * 4);
});
