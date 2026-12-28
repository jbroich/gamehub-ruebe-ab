import {
  findGateStep,
  findNextGate,
  isHalting,
  isOnRotten,
  mole,
  readAccused,
  readPull,
  readSafe,
  type MoleDetails,
  type MolePrivateDetails,
  type PassedGate,
  type Side,
} from "../../shared/minigames/mole.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import { countSmallerTeam } from "../../shared/minigames/teams.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** How well somebody sees through the others, and hides from them. */
interface Instinct {
  /** How much of what somebody did is remembered against them. */
  readonly memory: number;
  /** How far off a suspicion is, at most. */
  readonly doubt: number;
  /** How often a mole waits until its pull makes the difference. */
  readonly patience: number;
  /** At how many of the gates a mole wants the safe to fall. */
  readonly greed: number;
}

const instincts: Record<BotStrength, Instinct> = {
  WEAK: { memory: 0.08, doubt: 3, patience: 0.45, greed: 0.75 },
  AVERAGE: { memory: 0.13, doubt: 2.6, patience: 0.8, greed: 0.85 },
  STRONG: { memory: 0.22, doubt: 2.5, patience: 0.95, greed: 0.9 },
};

/**
 * How much more likely a mole does something than one of the crew, as a
 * logarithm. Whoever was the first to pull to the wrong side cannot say that they
 * only followed somebody.
 */
const suspicious = {
  misled: 1.15,
  followed: 0.55,
  nothing: 0.25,
  right: -0.6,
  /** The rotten side keeps changing, so nobody honest always pulls to one side. */
  stubborn: 2.2,
};
/** Three times in a row may still be an accident. */
const mostRepeats = 3;
/** How often a pull is right, for one of the crew and for a mole. */
const reliability = { crew: 0.82, mole: 0.4 };
/** Nobody argues with their own eyes. */
const certainty = 5;
/** How long everybody waits for somebody else who knows better. */
const silence = { shortest: 28, longest: 55 };
/** Below that, somebody rather does nothing. */
const leastEvidence = 0.3;
/** Nobody looks at the others all the time. */
const glance = { shortest: 8, longest: 16 };
const firstGlance = { shortest: 9, longest: 24 };
/** When somebody points at somebody, after the safe is gone. */
const accusation = {
  shortest: 1 * stepsPerSecond,
  longest: 3.6 * stepsPerSecond,
  /** Then everybody has another look at whom the others point at. */
  again: 1.4 * stepsPerSecond,
  /** How much it counts that somebody else has the same suspicion. */
  sway: 0.35,
};

/**
 * Pulls away from the crack if it sees one, and otherwise with whomever it trusts.
 * Remembers who was wrong. As a mole, it does the same, except when it can make the safe fall.
 */
export function createMoleBot(
  observe: () => Observation<MoleDetails, MolePrivateDetails>,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { memory, doubt, patience, greed } = instincts[strength];
  /** By position, how likely somebody is a mole. A logarithm as well. */
  const suspicions: number[] = [];
  /** Who began to pull to the left and to the right in front of this gate. */
  let leaders: Partial<Record<Side, number>> = {};
  /** Where everybody pulled last, and how many times in a row. */
  const habits: { side: Side; count: number }[] = [];
  let guess = 0;
  let guessesAt = Infinity;
  let seenGates = 0;
  let pull: Side = 0;
  let looksAt = findGateStep(0) - mole.gateSteps;
  let wantsHarm = false;
  let target = -1;
  let accusesAt = 0;

  const others = (pawns: readonly Pawn[]) =>
    [...pawns.keys()].filter((other) => other !== position);

  function begin(details: MoleDetails): void {
    const { figureCount } = details;
    const moles = countSmallerTeam(figureCount);
    const first = Math.log(moles / (figureCount - 1 - moles || 1));
    for (let other = 0; other < figureCount; other++) {
      suspicions.push(first + doubt * (random() + random() - 1));
    }
  }

  function remember({ rotten, pulls }: PassedGate): void {
    for (const [other, side] of pulls.entries()) {
      const isWrong = side !== 0 && side === rotten;
      const hint = isWrong
        ? leaders[side] === other
          ? suspicious.misled
          : suspicious.followed
        : side === 0
          ? suspicious.nothing
          : suspicious.right;
      const { side: latest, count } = habits[other] ?? { side: 0, count: 0 };
      const repeats = side === 0 ? 0 : side === latest ? count + 1 : 1;
      habits[other] = { side, count: repeats };
      const stubborn = repeats > mostRepeats ? suspicious.stubborn : 0;
      suspicions[other] = (suspicions[other] ?? 0) + memory * (hint + stubborn);
    }
  }

  /** On which side the floor is rotten, by everything that can be seen. */
  function judge(
    pawns: readonly Pawn[],
    { isMole, partners, crack }: MolePrivateDetails,
    step: number,
  ): number {
    if (crack.side !== 0) return certainty * crack.side;
    // Whoever is the first to pull to a side may be the one who sees it. All the
    // others only follow somebody.
    let evidence = 0;
    for (const side of [-1, 1] as const) {
      const leader = leaders[side];
      const pawn = pawns[leader ?? -1];
      if (leader === undefined || leader === position || !pawn) continue;
      if (partners.includes(leader)) continue;
      const guilt = isMole ? 0 : chanceOf(suspicions[leader] ?? 0);
      const isRight = guilt * reliability.mole + (1 - guilt) * reliability.crew;
      const isStillPulling = readPull(pawn) === side;
      evidence -= side * logitOf(isRight) * (isStillPulling ? 1 : 0.4);
    }
    // If nobody knows anything, somebody has to guess.
    if (evidence === 0 && step > guessesAt) return guess;
    return evidence;
  }

  function choosePull(
    pawns: readonly Pawn[],
    secrets: MolePrivateDetails,
    step: number,
  ): Side {
    const evidence = judge(pawns, secrets, step);
    const honest = Math.abs(evidence) < leastEvidence ? 0 : signOf(-evidence);
    if (!secrets.isMole || !wantsHarm) return honest;
    const harm = signOf(evidence);
    if (random() >= patience) return harm;
    // Doing nothing is hard to blame anybody for, so that comes first. And if the
    // safe holds anyway, a mole had better be a great help.
    const ways: readonly Side[] = [0, harm];
    const enough = ways.find((way) =>
      isOnRotten(predict(pawns, way, step), harm),
    );
    return enough ?? honest;
  }

  /** Where the safe is at the next gate if nobody changes their mind. */
  function predict(
    pawns: readonly Pawn[],
    ownPull: Side,
    step: number,
  ): number {
    const sum = others(pawns).reduce((total, other) => {
      const pawn = pawns[other];
      return total + (pawn ? readPull(pawn) : 0);
    }, ownPull);
    const seconds = (findGateStep(findNextGate(step)) - step) / stepsPerSecond;
    const way = (sum / pawns.length) * mole.speed * seconds;
    const { x } = readSafe(pawns);
    return Math.min(mole.reach, Math.max(-mole.reach, x + way));
  }

  function accuse(
    pawns: readonly Pawn[],
    { isMole, partners }: MolePrivateDetails,
  ): number {
    const guilt = others(pawns)
      .filter((other) => !partners.includes(other))
      .map((other) => {
        const pointing = others(pawns).filter((one) => {
          const pawn = pawns[one];
          return pawn !== undefined && readAccused(pawn) === other;
        });
        const trust = pointing.map((one) =>
          isMole ? 1 : 1 - chanceOf(suspicions[one] ?? 0),
        );
        const sway = trust.reduce((sum, one) => sum + one, 0);
        const own = suspicions[other] ?? 0;
        return { other, guilt: own + accusation.sway * sway };
      });
    return guilt.toSorted((one, two) => two.guilt - one.guilt)[0]?.other ?? -1;
  }

  function point(
    pawns: readonly Pawn[],
    secrets: MolePrivateDetails,
    step: number,
  ): Input {
    if (step >= accusesAt) {
      target = accuse(pawns, secrets);
      accusesAt = step + accusation.again;
    }
    const own = pawns[position];
    // Every further one needs the key to be up in between.
    if (!own || target < 0 || readPull(own) !== 0) return idle;
    const accused = readAccused(own);
    if (accused === target) return idle;
    const from = accused < 0 ? position : accused;
    const ahead = (target - from + pawns.length) % pawns.length;
    return { ...idle, x: ahead <= pawns.length / 2 ? 1 : -1 };
  }

  return (pawns, step) => {
    const { details, privateDetails } = observe();
    const { gates, accusingAt, verdict } = details;
    if (suspicions.length === 0) begin(details);
    if (verdict) return idle;
    for (const gate of gates.slice(seenGates)) {
      // Whoever fails in practice only has to find the keys.
      if (gate !== gates[0]) remember(gate);
    }
    if (gates.length !== seenGates) {
      seenGates = gates.length;
      leaders = {};
      pull = 0;
      const { shortest, longest } = firstGlance;
      const movesOn = step + mole.haltSteps;
      looksAt = movesOn + drawInteger(random, shortest, longest);
      wantsHarm = random() < greed;
      guess = random() < 0.5 ? -1 : 1;
      guessesAt =
        movesOn + drawInteger(random, silence.shortest, silence.longest);
      if (accusingAt !== undefined) {
        const { shortest, longest } = accusation;
        accusesAt = accusingAt + drawInteger(random, shortest, longest);
      }
    }
    if (accusingAt !== undefined) {
      return step < accusingAt ? idle : point(pawns, privateDetails, step);
    }
    for (const other of others(pawns)) {
      const pawn = pawns[other];
      // Until the safe moves on, some still hold the key from before.
      const side = pawn && !isHalting(step) ? readPull(pawn) : 0;
      if (side !== 0) leaders[side] ??= other;
    }
    if (step >= looksAt) {
      pull = choosePull(pawns, privateDetails, step);
      looksAt = step + drawInteger(random, glance.shortest, glance.longest);
    }
    return { ...idle, x: pull };
  };
}

function logitOf(chance: number): number {
  return Math.log(chance / (1 - chance));
}

function chanceOf(logit: number): number {
  return 1 / (1 + Math.exp(-logit));
}

function signOf(value: number): Side {
  return value === 0 ? 0 : value < 0 ? -1 : 1;
}
