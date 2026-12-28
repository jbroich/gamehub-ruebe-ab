import { describe, expect, test } from "vitest";
import {
  creakSteps,
  MoleWatch,
} from "../../src/client/minigames/mole/mole-watch.ts";
import { createMoleSounds } from "../../src/client/minigames/mole/sounds.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { MinigameListener } from "../../src/client/sound/minigame-sounds.ts";
import {
  createMolePawns,
  createMoleRules,
  findGateStep,
  mole,
  type MoleDetails,
  type MolePrivateDetails,
  type PassedGate,
} from "../../src/shared/minigames/mole.ts";
import { idle, type Input, stepMs } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { FakeSpeaker } from "./fake-audio.ts";
import { listenToGame } from "./listen-to-game.ts";

const everybody = [0, 1, 2, 3];

/** The same whoever the mole is: pulling to the right, and later pointing. */
function steer(position: number, step: number, details: MoleDetails): Input {
  if (details.accusingAt === undefined) {
    return { ...idle, x: position === 3 && step % 90 < 40 ? -1 : 1 };
  }
  const isPressing = (step + 7 * position) % 40 < 5;
  return { ...idle, x: isPressing ? 1 : 0 };
}

/**
 * Plays by the real rules with everybody on a page of their own, and one who only
 * watches. The first number the rules draw decides who the mole is, and all others
 * where the floor is rotten.
 */
function playInOneRoom(firstNumber: number) {
  const others = createRandom(3);
  let isFirst = true;
  const random = () => {
    if (!isFirst) return others();
    isFirst = false;
    return firstNumber;
  };
  const rules = createMoleRules({ figureCount: 4, random });
  const moles = everybody.filter((at) => rules.privateDetailsFor(at).isMole);
  const pages = [...everybody, -1].map((own) => {
    const readOwn = () => (own < 0 ? undefined : rules.privateDetailsFor(own));
    const watch = new MoleWatch(rules.details, readOwn());
    watch.join(own);
    const speaker = new FakeSpeaker();
    const listener = new MinigameListener({
      speaker,
      game: createMoleSounds(watch),
      own,
      characters: everybody,
    });
    return { own, watch, readOwn, speaker, listener };
  });
  let { pawns } = rules;
  let revealedAt = Infinity;
  /** By the page, and then by the step. */
  const heard = pages.map((): unknown[] => []);
  for (let step = 1; !rules.isOver; step++) {
    const inputs = everybody.map((at) => steer(at, step, rules.details));
    pawns = rules.step(pawns, inputs, step);
    if (rules.details.verdict) revealedAt = Math.min(revealedAt, step);
    const moment: Moment = {
      phase: "PLAYING",
      startsIn: 0,
      step,
      seenStep: step,
      pawns,
      winners: [],
    };
    for (const [index, page] of pages.entries()) {
      const { own, watch, readOwn, speaker, listener } = page;
      // Everybody reads their note again, at a time of their own.
      const isReading = step % 100 > 20 * index && step % 100 < 20 * index + 15;
      const keys = inputs.map((input, at) =>
        at === own && isReading ? { ...input, z: -1 } : input,
      );
      watch.note(keys, step);
      watch.update(rules.details, readOwn());
      listener.hear(moment, step * stepMs);
      listener.step(index % 4);
      heard[index]?.push({
        played: speaker.played.splice(0),
        kept: speaker.kept.splice(0),
      });
    }
  }
  return { moles, heard, revealedAt };
}

describe("in one room", () => {
  const rounds = [0.1, 0.3, 0.6, 0.9].map(playInOneRoom);
  const [first] = rounds as [ReturnType<typeof playInOneRoom>];

  test("everybody is the mole once, and the safe is gone every time", () => {
    expect(rounds.map(({ moles }) => moles)).toEqual([[0], [1], [2], [3]]);
    for (const { revealedAt } of rounds) {
      expect(revealedAt).toBe(first.revealedAt);
    }
    // There was enough to hear, or all of this would prove nothing.
    const names = new Set(
      JSON.stringify(first.heard[0]).match(/Maulwurf \w+/g),
    );
    expect(names.size).toBeGreaterThan(6);
  });

  test("all pages sound the same, whoever is the mole", () => {
    const [reference = []] = first.heard;
    const untilReveal = first.revealedAt - 1;
    for (const { heard } of rounds) {
      for (const page of heard) {
        expect(page.slice(0, untilReveal)).toEqual(
          reference.slice(0, untilReveal),
        );
      }
    }
  });

  test("only the reveal tells who it was, and to everybody", () => {
    const at = first.revealedAt - 1;
    const reveals = rounds.map(({ heard }) => {
      for (const page of heard) expect(page[at]).toEqual(heard[0]?.[at]);
      return JSON.stringify(heard[0]?.[at]);
    });
    expect(reveals[0]).toContain("Maulwurf earth breaks open");
    expect(new Set(reveals).size).toBe(4);
  });
});

const quiet: MoleDetails = { figureCount: 4, gates: [] };

function open(details: MoleDetails = quiet, own?: MolePrivateDetails) {
  const watch = new MoleWatch(details, own);
  const show = listenToGame(createMoleSounds(watch), createMolePawns(4));
  /** Without the steps, which go on all the time. */
  const listen = (step: number) =>
    show({ step })
      .names.map((name) => name.replace("Maulwurf ", ""))
      .filter((name) => name !== "steps");
  return { watch, listen };
}

const passAt = (gate: number, isCrash: boolean): PassedGate => ({
  step: findGateStep(gate),
  rotten: 1,
  isCrash,
  pulls: [1, 1, 1, 1],
});

test("planks creak at every gate, whatever the page already knows", () => {
  const at = findGateStep(0);
  const news = [undefined, passAt(0, false), passAt(0, true)];
  const heard = news.map((gate) => {
    const { watch, listen } = open();
    listen(at - 1);
    if (gate) watch.update({ ...quiet, gates: [gate] });
    return Array.from({ length: creakSteps }, (_, step) => listen(at + step));
  });
  expect(heard[0]?.flat()).toEqual(["planks creak"]);
  expect(heard[1]).toEqual(heard[0]);
  expect(heard[2]).toEqual(heard[0]);
});

test("the planks hold, or the safe crashes, or it is gone", () => {
  const { watch, listen } = open();
  const gates: PassedGate[] = [];
  const pass = (isCrash: boolean, isLast = false) => {
    const gate = passAt(gates.length, isCrash);
    gates.push(gate);
    const accusingAt = gate.step + mole.shockSteps;
    const end = isLast && { accusingAt };
    watch.update({ ...quiet, gates: [...gates], ...end });
    listen(gate.step + creakSteps - 1);
    return listen(gate.step + creakSteps);
  };
  expect(pass(false)).toEqual([]);
  expect(pass(true)).toEqual(["crash", "door of the safe"]);
  expect(pass(true)).toEqual(["crash", "door of the safe"]);
  expect(pass(true, true)).toEqual(["floor gives way", "impact"]);
  // Whoever comes later has missed all of that.
  const later = open({ ...quiet, gates });
  later.listen(findGateStep(3) + 20);
  expect(later.listen(findGateStep(3) + 21)).toEqual([]);
});

test("the end of the accusation is counted down", () => {
  const gates = [0, 1, 2].map((gate) => passAt(gate, true));
  const accusingAt = findGateStep(2) + mole.shockSteps;
  const { listen } = open({ ...quiet, gates, accusingAt });
  const ticks: number[] = [];
  for (let step = accusingAt; step < accusingAt + mole.accusingSteps; step++) {
    if (listen(step).includes("clock")) ticks.push(step - accusingAt);
  }
  const { accusingSteps } = mole;
  const last = [accusingSteps - 90, accusingSteps - 60, accusingSteps - 30];
  expect(ticks).toEqual(last);
});

test("a safe that arrives is put down before the earth breaks open", () => {
  const { watch, listen } = open();
  listen(800);
  const verdict = { step: 802, moles: [2], accused: [], hasCrewWon: true };
  watch.update({ ...quiet, verdict });
  expect(listen(801)).toEqual([]);
  expect(listen(802)).toEqual(["safe is put down", "earth breaks open"]);
  expect(listen(803)).toEqual([]);
});
