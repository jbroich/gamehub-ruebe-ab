import type { ComponentType } from "react";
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
  /** What is not obvious from the motto, in two or three short sentences. */
  readonly explanation: string;
  /** Empty if every team has its own. */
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

export interface KeyHelp {
  readonly keys: string;
  readonly meaning: string;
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
   * A few characters above the name of a figure, such as a bid that everybody
   * may see now. The flat picture has to write them itself.
   */
  describeTag?(position: number, moment: Moment): string;
  /**
   * What was just decided, such as who won a round. Nothing once it is no news
   * anymore. Without it, only those are news who are out.
   */
  tellNews?(moment: Moment, names: readonly string[]): string;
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

export interface OverlayProps {
  /** Read it with `useMoment` and `useGlance`. */
  readonly play: Play;
  readonly contenders: readonly Contender[];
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
