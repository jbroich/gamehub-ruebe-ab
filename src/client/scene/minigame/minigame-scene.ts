import { Group, type Object3D, Vector3 } from "three";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import { characterNameOf, colorOf } from "../../characters.ts";
import type { FinaleMoment } from "../../minigames/finale/finale-moment.ts";
import type { Moment } from "../../minigames/moment.ts";
import {
  createFigure,
  figureDesigns,
  type FigureName,
} from "../figures/cast.ts";
import { type Coat, Coating } from "../figures/coating.ts";
import type { Figure } from "../figures/figure.ts";
import {
  actionOf,
  followPawn,
  type Performance,
} from "../figures/follow-pawn.ts";
import { FinaleStage } from "../finale/finale-stage.ts";
import { SlowMotion } from "../finale/slow-motion.ts";
import { Baker } from "../ink/baker.ts";
import { InkMaterials } from "../ink/ink-materials.ts";
import {
  type FrameStatistics,
  type Framing,
  InkRenderer,
} from "../ink/ink-renderer.ts";
import type { StageScene } from "../stage.ts";
import { Answers, type SceneFeedback } from "./answers.ts";
import type { Team } from "../../minigames/minigame.ts";
import { needsTeamRings } from "../../minigames/team-looks.ts";
import { Blows } from "./blows.ts";
import { emphasis } from "./emphasis.ts";
import { Footing } from "./footing.ts";
import { buildMarker } from "./marker.ts";
import {
  type ExtraRoom,
  MinigameCamera,
  type ScreenPlace,
  type Shot,
} from "./minigame-camera.ts";
import { minigameScale } from "./sizes.ts";
import { TeamSigns } from "./team-signs.ts";

/** What a minigame builds its scenery with. */
export interface Workshop {
  readonly baker: Baker;
  readonly materials: InkMaterials;
  readonly camera: MinigameCamera;
  /** Who takes part, in the order of the pawns. */
  readonly cast: readonly FigureName[];
  /** The position of the own pawn, or -1. */
  readonly own: number;
}

/** A figure that is out, and since when. */
export interface Exit {
  readonly figure: Figure;
  readonly position: number;
  readonly pawn: Pawn;
  /** Infinity if that happened before the page was opened. */
  readonly seconds: number;
}

/** What a minigame adds to the figures. Everything else is the same for all. */
export interface Scenery {
  readonly objects: readonly Object3D[];
  /** What the light has to cover, and how thick the lines are. */
  readonly framing: Framing;
  /** What the camera shows, and as a rate, how quickly it goes there. */
  shotFor(moment: Moment, own: number): Shot & { readonly pace: number };
  /**
   * By up to this angle, figures turn their faces to the camera while they look
   * to the side. Without it, two who face each other are only profiles.
   */
  readonly turnToCamera?: number;
  /**
   * What somebody does whose pawn alone does not tell. Nothing for everybody who
   * just walks, jumps and shoves. Is called for every frame.
   */
  performFor?(position: number, moment: Moment): Performance | undefined;
  /** How large the marker of the own pawn is, compared to a body. */
  readonly markerSize?: number;
  /**
   * For games with teams that already dress them, or that show in some other way
   * who belongs to whom. Everybody else gets a scarf in the colors of the team.
   */
  readonly hasOwnTeamWear?: boolean;
  /**
   * The same for the rings below everybody. Nobody gets one anyway if there is no
   * marker, such as on the seats of a van. If only some of them stand on the
   * ground, it may depend on the position.
   */
  hasOwnTeamRings?(position: number): boolean;
  /** What somebody is covered in, such as soot. Usually, nobody is. */
  coatFor?(position: number, moment: Moment): Coat | undefined;
  /** Moves everything except the figures. Is called for every frame. */
  advance(moment: Moment, seconds: number, isCalm: boolean): void;
  /**
   * Also moves a figure to places its pawn knows nothing about, because the rules
   * only know the outcome. If nothing but the action differs, `performFor` is
   * enough. Returns whether it did. Is called for every frame.
   */
  direct?(figure: Figure, position: number, moment: Moment): boolean;
  /**
   * For whatever somebody carries or wears. Is called for every frame, once the
   * figure is where it belongs and everything else has moved.
   */
  dress?(figure: Figure, position: number, moment: Moment): void;
  /**
   * By how many meters the name hangs higher than usual, for whoever holds
   * something above their head. Is called for every frame.
   */
  raiseTag?(position: number, moment: Moment): number;
  /**
   * How high the marker lies below a pawn. Without it, on whatever the pawn stands
   * on, or stood on before it jumped.
   */
  groundBelow?(pawn: Pawn, moment: Moment): number;
  /**
   * How somebody leaves who is out. Without it, they fall. Is called for every
   * frame until the end, and may hide the figure.
   */
  takeOut?(exit: Exit): void;
}

export type BuildScenery = (workshop: Workshop) => Scenery;

export interface MinigameSceneOptions {
  /** Who takes part, by the position in `gang`, in the order of the pawns. */
  readonly characters: readonly number[];
  /** The position of the own pawn, or -1. */
  readonly own: number;
  /** From top to bottom, in degrees. */
  readonly fieldOfView: number;
  readonly build: BuildScenery;
  readonly readMoment: () => Moment;
  /**
   * Is called for every frame and every figure, for labels in HTML. Without a
   * place, there is nobody to label. The place is only valid during the call.
   */
  readonly placeTag?: (position: number, place?: ScreenPlace) => void;
  /** Who plays together, if that is no secret. */
  readonly teams?: readonly Team[];
  /** What everybody has to notice, such as who has just been hit. */
  readonly feedback?: SceneFeedback;
  /** See `MinigameCamera`. */
  readonly room?: ExtraRoom;
  /** Is called whenever somebody puts a foot down, so that it can be heard. */
  readonly onStep?: (position: number) => void;
  /**
   * How the end goes on, once the game is decided. Without it, the scene stays
   * where the game was, which is all that single pictures need.
   */
  readonly readFinale?: () => FinaleMoment | undefined;
}

/** So much air is between a head and the label above it. */
const tagDistance = 0.16;
/** A pawn that has fallen this deep did not do that just now. */
const longGone = -10;

/** How far above the ground a label hangs. */
function tagHeightOf(name: FigureName): number {
  const { crown, size } = figureDesigns[name];
  const top = (crown.at[1] + crown.length) * size;
  return top * minigameScale[name] + tagDistance;
}

/**
 * The scene of any minigame: the figures that follow their pawns, the camera,
 * the marker of the own figure and the scenery the game brings along.
 */
export class MinigameScene implements StageScene {
  isCalm = false;
  readonly camera: MinigameCamera;
  readonly figures: readonly Figure[];

  readonly #renderer: InkRenderer;
  readonly #ownsRenderer: boolean;
  /** Everything to be seen, so that two scenes can take turns. */
  readonly #everything = new Group();
  readonly #materials = new InkMaterials();
  readonly #options: MinigameSceneOptions;
  readonly #scenery: Scenery;
  readonly #coatings: readonly Coating[];
  readonly #marker: Group;
  readonly #footing = new Footing();
  readonly #answers: Answers;
  readonly #teamSigns: TeamSigns | undefined;
  readonly #blows: Blows;
  readonly #finale: FinaleStage | undefined;
  readonly #slowMotion = new SlowMotion();
  #isOnStage = false;
  readonly #tagHeights: readonly number[];
  /** Since when somebody is out, by position. */
  readonly #secondsOut: (number | undefined)[];
  readonly #tagPosition = new Vector3();
  readonly #place: ScreenPlace = { x: 0, y: 0 };

  /**
   * @param renderer Shared with other scenes, of which only one may be visible.
   * Whoever brings one also frees it.
   */
  constructor(
    canvas: HTMLCanvasElement,
    context: WebGL2RenderingContext,
    options: MinigameSceneOptions,
    renderer?: InkRenderer,
  ) {
    this.#options = options;
    this.#renderer = renderer ?? new InkRenderer(canvas, context);
    this.#ownsRenderer = renderer === undefined;
    this.camera = new MinigameCamera(options.fieldOfView);
    if (options.room) this.camera.room = options.room;
    const cast = options.characters.map(characterNameOf);
    const baker = new Baker();
    const materials = this.#materials;
    const { camera } = this;
    const { own } = options;
    const workshop = { baker, materials, camera, cast, own };
    this.#scenery = options.build(workshop);
    // Only some minigames have scenery that steps back.
    if (baker.quietThings > 0) {
      this.#renderer.softenLines(baker.quietThings, emphasis.quietLines);
    }
    this.figures = cast.map((name, position) =>
      createFigure(
        name,
        baker,
        materials,
        minigameScale[name],
        position === own,
      ),
    );
    this.#coatings = this.figures.map(
      (figure) => new Coating(figure, materials),
    );
    const { onStep } = options;
    if (onStep) {
      for (const [position, figure] of this.figures.entries()) {
        figure.onStep = () => onStep(position);
      }
    }
    this.#tagHeights = cast.map(tagHeightOf);
    this.#secondsOut = cast.map(() => undefined);
    const ownColor = colorOf(options.characters[options.own] ?? 0);
    const { teams } = options;
    const hasTeamRings = teams !== undefined && needsTeamRings(teams);
    this.#marker = buildMarker(workshop, ownColor, hasTeamRings);
    this.#marker.visible = false;
    this.#blows = new Blows(workshop, cast);
    const { markerSize = 1 } = this.#scenery;
    this.#marker.scale.set(markerSize, 1, markerSize);
    this.#answers = new Answers(workshop, ownColor);
    if (teams) {
      const { hasOwnTeamWear } = this.#scenery;
      const teamOf = (position: number) =>
        teams.findIndex(({ positions }) => positions.includes(position));
      this.#teamSigns = new TeamSigns(workshop, teamOf, {
        hasScarves: !hasOwnTeamWear,
        ringSizeOf: (position) =>
          !hasTeamRings || this.#scenery.hasOwnTeamRings?.(position)
            ? 0
            : markerSize,
      });
      this.#everything.add(this.#teamSigns.object);
    }
    if (options.readFinale) {
      // Now, because nobody wants to wait for it once somebody has won.
      this.#finale = new FinaleStage({
        baker,
        materials,
        cast,
        figures: this.figures,
        ...(teams && { teams }),
      });
      this.#everything.add(this.#finale.object);
    }
    this.#everything.add(
      this.#answers.object,
      ...this.#scenery.objects,
      ...this.figures.map(({ object }) => object),
      this.#marker,
      this.#blows.object,
    );
    this.#renderer.add(this.#everything);
    this.advance(0);
  }

  get isVisible(): boolean {
    return this.#everything.visible;
  }

  set isVisible(isVisible: boolean) {
    this.#everything.visible = isVisible;
  }

  async prepare(): Promise<void> {
    await this.#renderer.compile(this.camera.camera);
  }

  resize(width: number, height: number): void {
    this.camera.setAspect(width / height);
    this.#finale?.camera.setAspect(width / height);
    this.#renderer.resize(width, height, this.camera.lineHeightAt(height));
  }

  advance(seconds: number): boolean {
    const { readMoment, readFinale } = this.#options;
    const finale = readFinale?.();
    if (finale && this.#finale?.isOpenAt(finale)) {
      this.#enterStage(this.#finale);
      this.#finale.advance(finale, seconds, this.isCalm);
      this.#placeStageTags(this.#finale);
      return true;
    }
    if (!finale) this.#advanceGame(readMoment(), seconds);
    else {
      const slowed = this.#slowMotion.follow(readMoment(), seconds);
      this.#advanceGame(slowed.moment, slowed.elapsed);
    }
    return true;
  }

  /** Whoever was in the game goes on, everything else is out of sight. */
  #enterStage(stage: FinaleStage): void {
    if (this.#isOnStage) return;
    this.#isOnStage = true;
    for (const object of this.#everything.children) object.visible = false;
    for (const { object } of this.figures) object.visible = true;
    stage.object.visible = true;
  }

  #advanceGame(shown: Moment, seconds: number): void {
    const { own } = this.#options;
    const moment = this.#footing.follow(shown);
    this.#blows.follow(moment.pawns, seconds);
    for (const position of this.figures.keys()) {
      this.#moveFigure(position, moment, seconds);
    }
    this.#scenery.advance(moment, seconds, this.isCalm);
    this.figures.forEach((figure, position) =>
      this.#scenery.dress?.(figure, position, moment),
    );
    this.#teamSigns?.advance(
      moment,
      this.figures,
      (position) => this.#findGround(position, moment),
      seconds,
    );
    this.#moveMarker(moment);
    const shot = this.#scenery.shotFor(moment, own);
    this.camera.show(shot);
    this.camera.advance(seconds, this.isCalm ? Infinity : shot.pace);
    this.#answers.advance(
      this.#options.feedback ?? { happenings: [], target: undefined },
      this.figures,
      seconds,
      this.isCalm,
    );
    this.#placeTags(moment);
  }

  #moveFigure(position: number, moment: Moment, seconds: number): void {
    const figure = this.figures[position];
    const pawn = moment.pawns[position];
    if (!figure || !pawn) return;
    if (this.#scenery.direct?.(figure, position, moment)) {
      figure.advance(seconds, this.isCalm);
      return;
    }
    const isResting = moment.phase === "RANKING" && actionOf(pawn) === "STAND";
    const performance = isResting
      ? undefined
      : this.#scenery.performFor?.(position, moment);
    // The figure turns first and leans then, whatever direction it looks in.
    figure.object.rotation.order = "ZYX";
    figure.object.rotation.z = performance?.tilt ?? 0;
    if (isResting) {
      figure.position.set(pawn.x, pawn.y, pawn.z);
      // Towards the camera, because this is what everybody was fighting for.
      figure.heading = 0;
      figure.speed = 0;
      figure.perform(moment.winners.includes(position) ? "CHEER" : "SULK");
    } else {
      const { turnToCamera } = this.#scenery;
      const { action, seconds: since, heading } = performance ?? {};
      followPawn(figure, pawn, turnToCamera, action, since);
      if (heading !== undefined) figure.heading = heading;
      if (!hasFallen(pawn)) this.#blows.lean(position, figure);
    }
    if (hasFallen(pawn)) {
      const before = this.#secondsOut[position];
      const now = before ?? (pawn.y < longGone ? Infinity : 0);
      this.#secondsOut[position] = now + seconds;
      this.#scenery.takeOut?.({ figure, position, pawn, seconds: now });
    } else {
      this.#secondsOut[position] = undefined;
      figure.object.visible = true;
    }
    this.#coatings[position]?.show(this.#scenery.coatFor?.(position, moment));
    figure.advance(seconds, this.isCalm);
  }

  #moveMarker(moment: Moment): void {
    const { own } = this.#options;
    const pawn = moment.pawns[own];
    this.#marker.visible = pawn !== undefined && !hasFallen(pawn);
    if (!pawn) return;
    this.#marker.position.set(pawn.x, this.#findGround(own, moment), pawn.z);
  }

  /** How high whatever is painted below the feet of somebody lies. */
  #findGround(position: number, moment: Moment): number {
    const pawn = moment.pawns[position];
    return (
      (pawn && this.#scenery.groundBelow?.(pawn, moment)) ??
      this.#footing.groundOf(position)
    );
  }

  /** Everybody is to be seen there, also whoever was out for long. */
  #placeStageTags(stage: FinaleStage): void {
    const { placeTag } = this.#options;
    if (!placeTag) return;
    for (const [position, height] of this.#tagHeights.entries()) {
      const figure = this.figures[position];
      if (!figure) continue;
      this.#tagPosition.copy(figure.position);
      this.#tagPosition.y += height;
      const isAhead = stage.camera.project(this.#tagPosition, this.#place);
      // The coins start there, so the place matters even without a name.
      if (isAhead) placeTag(position, this.#place);
      if (!isAhead || stage.isOnTop(position)) placeTag(position);
    }
  }

  #placeTags(moment: Moment): void {
    const { placeTag } = this.#options;
    if (!placeTag) return;
    for (const [position, height] of this.#tagHeights.entries()) {
      const pawn = moment.pawns[position];
      if (!pawn || hasFallen(pawn)) {
        placeTag(position);
        continue;
      }
      this.#tagPosition.copy(this.figures[position]?.position ?? pawn);
      const raised = this.#scenery.raiseTag?.(position, moment) ?? 0;
      this.#tagPosition.y += height + raised;
      const isAhead = this.camera.project(this.#tagPosition, this.#place);
      placeTag(position, isAhead ? this.#place : undefined);
    }
  }

  render(): FrameStatistics {
    const { framing, camera } =
      this.#isOnStage && this.#finale
        ? this.#finale
        : { framing: this.#scenery.framing, camera: this.camera };
    this.#renderer.frame(framing);
    return this.#renderer.render(camera.camera);
  }

  dispose(): void {
    this.#renderer.remove(this.#everything);
    this.#materials.dispose();
    if (this.#ownsRenderer) this.#renderer.dispose();
  }
}
