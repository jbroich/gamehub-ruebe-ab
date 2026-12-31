import type { ComponentType } from "react";
import type { MinigameRules } from "../../shared/minigames/rules.ts";
import type { Input, MovePawns, Pawn } from "../../shared/movement.ts";
import type { BuildScenery } from "../scene/minigame/minigame-scene.ts";
import type { Contender } from "./contender.ts";
import type { MinigameSounds } from "../sound/minigame-sounds.ts";
import type { FlatPicture } from "./frame/flat-picture.ts";
import type { Play } from "./frame/play.ts";
import type { Moment } from "./moment.ts";

/**
 * Everything a minigame brings to the browser: its texts and its scene. All the
 * rest, from the explanation to the ranking, is the same for every game and
 * comes from `frame/`. See docs/minigames.md.
 */
export interface Minigame {
  readonly title: string;
  /** One line below the title that says what to do. */
  readonly motto: string;
  /**
   * How somebody wins, in one sentence of at most 60 characters. It is the first
   * thing everybody reads.
   */
  readonly goal?: string;
  /** Shows how it is played, while the game is explained. */
  readonly demo?: Demo;
  /**
   * So much more is shown below the picture of the demo, as a share of its height,
   * if its caption would cover something that everybody has to see.
   */
  readonly roomForCaption?: number;
  /** What neither the goal nor the demo says, in one or two short sentences. */
  readonly explanation: string;
  /**
   * At most three, with two or three words each. Empty if every team has its own.
   */
  readonly keys: readonly KeyHelp[];
  /**
   * What the ranking says about whoever won, and about everybody else. If all are
   * equal, they count as winners unless there is a word for that.
   */
  readonly verdicts: {
    readonly winner: string;
    readonly others: string;
    readonly draw?: string;
  };
  /** What to say about those who are out from now on. */
  describeExit(names: readonly string[]): string;
  /**
   * `details` are those of the rules on the server, and so are the private ones.
   * Those are missing if this page only watches.
   */
  start(
    details: unknown,
    figureCount: number,
    privateDetails?: unknown,
  ): MinigameRound;
}

/**
 * An example that the page plays on its own, again and again, until everybody is
 * ready. It has rules of its own and always runs the same way, so it tells
 * nothing about the round that is about to begin.
 */
export interface Demo {
  /**
   * Is called whenever it starts from the beginning.
   * @param own The position of the own pawn, or -1. Whoever will steer the crane
   * wants to see how the crane is steered.
   */
  start(figureCount: number, own: number): DemoRound;
}

export interface DemoRound {
  readonly rules: MinigameRules;
  /** Whose keys are shown, by the position of the pawns. */
  readonly star: number;
  /** What everybody does in a step, in the order of the pawns. */
  steer(pawns: readonly Pawn[], step: number): Input[];
  /** In steps. After eight to fifteen seconds, it begins again. */
  readonly length: number;
  /** Two to four of them, one after the other. */
  readonly captions: readonly DemoCaption[];
}

export interface DemoCaption {
  /** From this step on, until the next one. */
  readonly from: number;
  /** What happens right now and why, in at most 45 characters. */
  readonly text: string;
}

export interface KeyHelp {
  /** Is drawn if `findKeyCaps` knows it, such as "S oder ↓". */
  readonly keys: string;
  readonly meaning: string;
  /**
   * Whether two directions at once are wrong. The stick on a phone then only
   * knows four of them, because no thumb is that exact.
   */
  readonly isStraight?: boolean;
  /** Only for these, if the keys depend on where somebody stands. */
  readonly positions?: readonly number[];
}

/** One round of a minigame, as this page knows it. */
export interface MinigameRound {
  /** The same function as on the server, to predict the own pawn. */
  readonly move: MovePawns;
  /**
   * What somebody most likely does in the next step, by nothing but their pawn.
   * With it, all pawns are shown where the own one is, a bit ahead of the
   * server, and not in the past. Games with vehicles need that: see
   * `Prediction`, and `unpackKeys` for a good guess.
   */
  readonly guessInput?: (pawn: Pawn) => Input;
  /** Where everybody stands before the server opens the room. */
  readonly waitingPawns: readonly Pawn[];
  /**
   * Says once at the beginning who plays on this page, or -1 if somebody only
   * watches. For games in which a page already knows what its own figure did
   * before the server says so.
   */
  join?(own: number): void;
  /** The details may change while the game runs. */
  update(details: unknown, privateDetails?: unknown): void;
  /**
   * The others are shown in the past. If something carries them that is shown
   * where the own pawn needs it, this moves them along.
   */
  adjust?(pawn: Pawn, seenStep: number, step: number): Pawn;
  /**
   * Has the last word about where everybody is shown. A page corrects every pawn
   * on its own, so whoever shares a vehicle has to be put back onto it.
   */
  arrange?(pawns: readonly Pawn[]): readonly Pawn[];
  /** What matters most, as large as the time in the approved picture. */
  readMeter(moment: Moment): Meter;
  /** Only for games with teams. Without them, everybody plays alone. */
  readonly teams?: readonly Team[];
  /** A few words about how somebody is doing. */
  describePawn(position: number, moment: Moment): string;
  /**
   * For whatever a card says better with signs than with words, such as what
   * somebody did in every round so far. Comes right below those words.
   */
  readonly CardNote?: ComponentType<CardNoteProps>;
  /**
   * A few characters above the name of a figure, such as a bid that everybody
   * may see now. The flat picture has to write them itself.
   */
  describeTag?(position: number, moment: Moment): string;
  /**
   * How somebody is doing, as a number. The frame writes it onto their card, and
   * whenever it changes, everybody sees and hears by how much. In a game with
   * teams, it is the one of the whole team.
   */
  readScore?(position: number, moment: Moment): Score | undefined;
  /**
   * What has happened between two moments, for everything that nobody must miss:
   * taking something, bringing it home, being hit. Is called once per frame, and
   * every happening may only be told once. What changes the score is announced
   * anyway.
   */
  findHappenings?(moment: Moment, before: Moment): readonly Happening[];
  /**
   * Where the player should go next. The frame points there in the beginning, and
   * whenever somebody seems to be lost.
   */
  findTarget?(own: number, moment: Moment): ScenePlace | undefined;
  /**
   * What was just decided, such as who won a round. Nothing once it is no news
   * anymore. Without it, only those are news who are out.
   */
  tellNews?(moment: Moment, names: readonly string[]): string;
  /**
   * Only for duels, which consist of rounds: what everybody reads between two of
   * them, and after the last one. Nothing while a round is running.
   */
  readBreak?(moment: Moment, names: readonly string[]): RoundBreak | undefined;
  /** Whether it can be over any moment. From then on, the music gets urgent. */
  isDecisive?(moment: Moment): boolean;
  /**
   * Whatever else has to be read, such as a choice between several things. Lies
   * above the scene and above the flat picture, so neither has to show it.
   */
  readonly Overlay?: ComponentType<OverlayProps>;
  /** Scenes are large, so they are only loaded when their game begins. */
  loadScenery(): Promise<SceneryPlan>;
  /** For browsers and computers that cannot show the scene. */
  readonly flatPicture: FlatPicture;
  /** What can be heard besides what the frame brings for every game. */
  readonly sounds?: MinigameSounds;
}

export interface Score {
  readonly value: number;
  /** Whoever gets there has won, if there is such a number. */
  readonly goal?: number;
  /** How it is written, such as "12 %". Without it, it is just the number. */
  readonly text?: string;
  /** For blisters and mistakes: whoever has the fewest is ahead. */
  readonly isLowBest?: boolean;
}

/** What everybody reads as long as nobody plays. Every text is a short one. */
export interface RoundBreak {
  /**
   * START before the first round, RESULT for how a round has ended, NEXT shortly
   * before another one begins, and END if there is no other one.
   */
  readonly kind: "START" | "RESULT" | "NEXT" | "END";
  /** Such as "Punkt für Mia!" or "Runde 3". */
  readonly title: string;
  /** Why, in one sentence. */
  readonly reason: string;
  /** What that means for the rest of the duel. */
  readonly outlook?: string | undefined;
  /** For whom it is good, by the position of the pawns. */
  readonly winner?: number | undefined;
  /** Whether the next round is the last one for sure. */
  readonly isDecisive?: boolean | undefined;
}

export type ScenePlace = readonly [x: number, y: number, z: number];

export interface Happening {
  /**
   * TAKE for having something new in one's hands, BRING for leaving it where it
   * counts, HIT for being hit, LOSE for losing something, WARN for what is about
   * to happen.
   */
  readonly kind: "TAKE" | "BRING" | "HIT" | "LOSE" | "WARN";
  /** Who did it, or whom it happened to, by the position of the pawns. */
  readonly position?: number;
  /** For a HIT: by whom, so that the star appears where both of them touch. */
  readonly by?: number;
  /** Where it happened, if not right at that figure. */
  readonly at?: ScenePlace;
  /** What flies up there, in a few characters, such as "Klemmt!" */
  readonly text?: string;
}

export interface OverlayProps {
  /** Read it with `useMoment` and `useGlance`. */
  readonly play: Play;
  readonly contenders: readonly Contender[];
}

export interface CardNoteProps {
  /** Read it with `useMoment` and `useGlance`. */
  readonly play: Play;
  readonly position: number;
}

/** Two of these play against each other, and they may differ in size. */
export interface Team {
  readonly name: string;
  /** What this side has to do, in one sentence for whoever is on it. */
  readonly task: string;
  readonly keys: readonly KeyHelp[];
  /** Who belongs to it, by the position of the pawns. */
  readonly positions: readonly number[];
  /** If not everybody on this side does the same. Then `keys` stay empty. */
  readonly jobs?: readonly Job[];
}

/** What one or more members of a team have to do. */
export interface Job {
  /** Where they are, such as "Am Steuer". */
  readonly name: string;
  readonly task: string;
  readonly keys: readonly KeyHelp[];
  readonly positions: readonly number[];
}

export interface Meter {
  readonly value: string;
  readonly caption: string;
}

export interface SceneryPlan {
  readonly build: BuildScenery;
  /** From top to bottom, in degrees. */
  readonly fieldOfView: number;
}
