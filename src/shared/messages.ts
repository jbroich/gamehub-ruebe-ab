// Everything that server and browser tell each other over the WebSocket.

import {
  decisionKinds,
  rules,
  tempoNames,
  type BoardEvent,
  type BoardView,
  type Choice,
  type DecisionKind,
  type Tempo,
} from "./board.ts";
import type { ContestView } from "./contest.ts";
import { gang } from "./gang.ts";
import type { Input, Pawn, PawnExtras } from "./movement.ts";

export interface PlayerView {
  name: string;
  /** Whether the server plays this figure, because too few people came. */
  bot: boolean;
  host: boolean;
  you: boolean;
  /** Whether the player ever opened the game. */
  joined: boolean;
  /** While a player is not, a bot plays the figure. */
  present: boolean;
  /** The seat in the game. Everyone has one, but only once the game runs. */
  figure?: number;
  /**
   * Which of the gang the figure is, by the position in `gang`. There are more
   * characters than figures in most games, so the two numbers are not the same.
   * Everyone has one once the game runs, before that whoever picked one.
   */
  character?: number;
}

export interface RankedPlayer {
  name: string;
  bot: boolean;
  you: boolean;
  figure: number;
  /** See `PlayerView.character`. */
  character: number;
  /** Including the awards, each of them counts as a turf. */
  turfCount: number;
  awardCount: number;
  cash: number;
  /** The same as in the lobby. Missing for bots, who do not count there. */
  placement?: number;
  /** Whoever never opened the game comes last, no matter what a bot won. */
  joined: boolean;
  /** False if the player left early or never joined. */
  finished: boolean;
}

export type RoundCount = (typeof rules.roundChoices)[number];

/** After this time, the first round begins even if somebody still reads. */
export const introLimitMs = 30_000;

/** What the game is about, before its first round. */
export interface IntroView {
  remainingMs: number;
  /** The figures of everybody who still reads. */
  unready: readonly number[];
}

export type PhaseView =
  | {
      name: "WAITING";
      rounds: RoundCount;
      tempo: Tempo;
      /** Whether this player may start right now. */
      canStart: boolean;
      /** Whether this player decides about all of that and when to start. */
      inCharge: boolean;
    }
  | {
      name: "PLAYING";
      board: BoardView;
      /** Only before the first round. The board waits for it. */
      intro?: IntroView;
      /** The minigame or duel the board waits for. */
      contest?: ContestView;
    }
  /** Best first. */
  | { name: "FINISHED"; ranking: RankedPlayer[]; board: BoardView }
  | { name: "ABORTED"; reason: string };

export interface View {
  /** Everyone the hub named, and the bots that fill up to four or six. */
  players: PlayerView[];
  phase: PhaseView;
}

/**
 * Everything in a view that is news. Time that passes is none, because pages
 * count on their own.
 */
export function withoutTime(view: View): string {
  return JSON.stringify(view, (key, value: unknown) =>
    key === "remainingMs" || key === "elapsedMs" ? undefined : value,
  );
}

/** All pawns after one step of a room. */
export interface Snapshot {
  type: "SNAPSHOT";
  /**
   * Inputs carry the number of the step they are meant for, so this is also the
   * number of the last input the server applied.
   */
  step: number;
  /** In the order of `ContestView.figures`. */
  pawns: PackedPawn[];
  /**
   * Which input of this page came closest to being late since the previous
   * snapshot, and which step the server had finished by then. The page learns
   * from it how far it has to be ahead. Missing if no input arrived.
   */
  arrival?: { input: number; step: number };
}

export type ServerMessage =
  /**
   * What the page has to show from now on, and what happened since the previous
   * message to it. The view already contains the outcome of the events. The
   * first view after a page was opened comes without any. Instead, it brings
   * everything from before in `past`, which is over and must not be shown again.
   */
  | {
      type: "VIEW";
      view: View;
      events: BoardEvent[];
      past?: readonly BoardEvent[];
    }
  /** Browsers do not show the protocol's own pings to the page. */
  | { type: "ALIVE" }
  | Snapshot;

export type ClientMessage =
  | { type: "START" }
  /** The position in `gang`, of a character nobody else picked. */
  | { type: "PICK_CHARACTER"; character: number }
  | { type: "SET_ROUNDS"; rounds: RoundCount }
  | { type: "SET_TEMPO"; tempo: Tempo }
  /** Answers `BoardView.decision` with one of its options. */
  | { type: "DECIDE"; kind: DecisionKind; choice: Choice }
  /** The player has read what the game or the next contest is about. */
  | { type: "READY" }
  /** The player tries it out on their own page, or is back from there. */
  | { type: "PRACTICE"; isPracticing: boolean }
  | InputMessage;

/** What the player does during one step. Pages send one for every step. */
export interface InputMessage extends Omit<Input, "seenPawns"> {
  type: "INPUT";
  step: number;
  seenStep: number;
}

/** How often the server sends a sign of life. */
export const aliveIntervalMs = 4000;
/** After this much silence, both sides consider the connection dead. */
export const silenceLimitMs = 10_000;

/** Snapshots are frequent, so they leave out the names of the values. */
type PackedPawn = [
  x: number,
  y: number,
  z: number,
  velocityX: number,
  velocityY: number,
  velocityZ: number,
  facingX: number,
  facingZ: number,
  staggerSteps: number,
  shoveCoolDownSteps: number,
  /** Whatever only some games need keeps its name. Most pawns have none of it. */
  extras?: PawnExtras,
];

export function packPawn(pawn: Pawn): PackedPawn {
  const {
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    staggerSteps,
    shoveCoolDownSteps,
    ...extras
  } = pawn;
  const packed: PackedPawn = [
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    staggerSteps,
    shoveCoolDownSteps,
  ];
  if (Object.values(extras).some((extra) => extra !== undefined)) {
    packed.push(extras);
  }
  return packed;
}

export function unpackPawn(packed: PackedPawn): Pawn {
  const [
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    staggerSteps,
    shoveCoolDownSteps,
    extras,
  ] = packed;
  return {
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    facingX,
    facingZ,
    staggerSteps,
    shoveCoolDownSteps,
    ...extras,
  };
}

/** Returns nothing if the text is no message a browser may send. */
export function parseClientMessage(text: string): ClientMessage | undefined {
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof message !== "object" || message === null) return undefined;
  const fields = message as Record<string, unknown>;
  const fieldCount = Object.keys(fields).length;
  switch (fields["type"]) {
    case "START":
      return fieldCount === 1 ? { type: "START" } : undefined;
    case "READY":
      return fieldCount === 1 ? { type: "READY" } : undefined;
    case "PRACTICE": {
      const { isPracticing } = fields;
      const isValid = fieldCount === 2 && typeof isPracticing === "boolean";
      return isValid ? { type: "PRACTICE", isPracticing } : undefined;
    }
    case "PICK_CHARACTER": {
      const { character } = fields;
      const isValid =
        fieldCount === 2 && isCount(character) && character in gang;
      return isValid ? { type: "PICK_CHARACTER", character } : undefined;
    }
    case "SET_ROUNDS": {
      const rounds = rules.roundChoices.find((one) => one === fields["rounds"]);
      const isValid = fieldCount === 2 && rounds !== undefined;
      return isValid ? { type: "SET_ROUNDS", rounds } : undefined;
    }
    case "SET_TEMPO": {
      const tempo = tempoNames.find((one) => one === fields["tempo"]);
      const isValid = fieldCount === 2 && tempo !== undefined;
      return isValid ? { type: "SET_TEMPO", tempo } : undefined;
    }
    case "DECIDE": {
      const { choice } = fields;
      const kind = decisionKinds.find((one) => one === fields["kind"]);
      const isValid =
        fieldCount === 3 &&
        kind !== undefined &&
        (choice === "PASS" || choice === "WITH_TOWER" || isCount(choice));
      return isValid ? { type: "DECIDE", kind, choice } : undefined;
    }
    case "INPUT": {
      const { step, seenStep, x, z, jump, shove } = fields;
      const isValid =
        fieldCount === 7 &&
        isCount(step) &&
        isMoment(seenStep) &&
        isDirection(x) &&
        isDirection(z) &&
        typeof jump === "boolean" &&
        typeof shove === "boolean";
      return isValid
        ? { type: "INPUT", step, seenStep, x, z, jump, shove }
        : undefined;
    }
    default:
      return undefined;
  }
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** Between two steps, there may be fractions. */
function isMoment(value: unknown): value is number {
  return (
    typeof value === "number" && value >= 0 && value <= Number.MAX_SAFE_INTEGER
  );
}

function isDirection(value: unknown): value is number {
  return typeof value === "number" && value >= -1 && value <= 1;
}
