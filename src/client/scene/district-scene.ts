import { type Group, MathUtils, type Object3D, Vector3 } from "three";
import { district as pads } from "../../shared/map.ts";
import { boardScale } from "./board/looks.ts";
import type { Crowd } from "./district/crowd.ts";
import { buildDistrict } from "./district/district.ts";
import {
  createToneFinder,
  emphasis,
  findNeighborTone,
  skyTone,
  toneOfProps,
} from "./district/emphasis.ts";
import type { Mover } from "./district/life.ts";
import { heightOf } from "./district/pads.ts";
import { Pennants } from "./district/pennants.ts";
import { sky, skyReach } from "./district/sky.ts";
import { createFigure, type FigureName } from "./figures/cast.ts";
import type { Figure } from "./figures/figure.ts";
import { type HostAppearance, HostCorner } from "./host/host-corner.ts";
import { Backdrop } from "./ink/backdrop.ts";
import { Baker } from "./ink/baker.ts";
import { InkMaterials } from "./ink/ink-materials.ts";
import { type FrameStatistics, InkRenderer } from "./ink/ink-renderer.ts";
import type { Part } from "./ink/parts.ts";
import { palette } from "./ink/palette.ts";
import type { Tone } from "./ink/tone.ts";
import type { Pieces } from "./minigame/pieces.ts";
import { View } from "./view.ts";

/** Splits the map into cells, so that a close view leaves out the rest. */
export function districtCellOf({ x, z }: Vector3): string {
  // The town at the sides is only seen as a whole, or not at all.
  const column = Math.floor((MathUtils.clamp(x, -33, 37) + 70) / 9);
  const isSouthOfCanal = z > 10;
  return `${column} ${isSouthOfCanal}`;
}

/** Where someone stands who is on this pad. */
export function standingPlaceOn(pad: number): Vector3 {
  const place = pads[pad];
  if (!place) throw new Error(`There is no pad ${pad}`);
  return new Vector3(place.x, place.y + heightOf(place), place.z);
}

/** In the middle of a pad, but on the ground that it lies on. */
export function groundBelow(pad: number): Vector3 {
  const place = pads[pad];
  if (!place) throw new Error(`There is no pad ${pad}`);
  return new Vector3(place.x, place.y, place.z);
}

/** Whoever moves the gang and the camera, as long as a game is running. */
export interface Show {
  /**
   * Is called for every frame, before the camera moves. Also has to let time
   * pass for every figure.
   * @returns whether there is something new to draw.
   */
  advance(seconds: number, isCalm: boolean): boolean;
  /** Is called once the camera is where the next picture is taken. */
  followCamera(): void;
}

/** Everything a show needs. Tests bring one that draws nothing. */
export type Stage = Pick<
  DistrictScene,
  "view" | "forklift" | "show" | "gather" | "addProp" | "addCopy" | "addPieces"
> &
  Partial<Pick<DistrictScene, "putRims" | "showAsFree">> & {
    /** Whoever lives here and watches */
    readonly crowd: Pick<Crowd, "mood">;
  };

/** Of the light around a figure, see `InkRenderer` */
const rimWidths = { turn: 7, own: 4.6 };

/** All others are left for the pads, the gang and whatever belongs to them. */
const mostQuietThings = 170;

/**
 * Where the gang hangs around until a game places them. Whoever is not listed
 * only comes along for a game, because the approved views show these four.
 */
const hangouts = {
  KNARZ: 2,
  ZUNDER: 5,
  BARON: 58,
  SPLITTER: 42,
} satisfies Partial<Record<FigureName, number>>;
type Regular = keyof typeof hangouts;

/**
 * The whole district with the gang. It has no clock and never renders by
 * itself: whoever owns it passes the time and says when to draw. The same
 * steps therefore always lead to the same picture.
 */
export class DistrictScene {
  readonly view = new View();
  readonly figures: Readonly<Record<Regular, Figure>>;
  /** Parks in the market until a show needs it. */
  readonly forklift: Group;
  readonly crowd: Crowd;
  /** Stops everything that only moves for the atmosphere. */
  isCalm = false;
  /** Without one, everybody just hangs around. */
  show: Show | undefined;

  readonly #renderer: InkRenderer;
  readonly #materials = new InkMaterials();
  readonly #backdrop: Backdrop;
  readonly #baker = new Baker({ quietThings: mostQuietThings });
  readonly #flames: Group;
  /** The numbers in the picture that get a rim, see `InkRenderer`. */
  readonly #rims = new Map<Figure, number>();
  readonly #moving: { readonly prop: Group; readonly mover: Mover }[];
  readonly #pennants = new Pennants();
  /** Kresse, as soon as somebody has invited her. */
  #corner: HostCorner | undefined;
  #time = 0;

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.#renderer = new InkRenderer(canvas, context);
    this.#renderer.softenLines(mostQuietThings, emphasis.quietLines);
    const toneOf = createToneFinder();
    this.#backdrop = new Backdrop(
      this.view.camera,
      sky,
      this.#materials,
      skyReach,
      skyTone,
    );

    const district = buildDistrict();
    const { movers } = district;
    const streets = this.#baker.bake(district.root, {
      without: [
        district.flames,
        district.forklift,
        ...movers.map(({ object }) => object),
      ],
      cellOf: districtCellOf,
      toneOf,
    });
    this.#flames = this.addProp(district.flames, toneOf);
    this.forklift = this.addProp(district.forklift, toneOf);
    this.#moving = movers.map((mover) => ({
      prop: this.addProp(mover.object, toneOf),
      mover,
    }));

    this.crowd = district.crowd;
    for (const pieces of this.crowd.pieces) {
      const { x, z } = this.crowd.placeOf(pieces) ?? { x: 0, z: 0 };
      const tone = findNeighborTone(x, z);
      this.addPieces(pieces, () => tone);
    }
    this.crowd.limitToAreas();

    this.addPieces(this.#pennants.pieces, toneOfProps);

    const placeFigure = (name: Regular): Figure => {
      const figure = this.#createFigure(name);
      figure.place(standingPlaceOn(hangouts[name]), 0.1125);
      return figure;
    };
    this.figures = {
      KNARZ: placeFigure("KNARZ"),
      ZUNDER: placeFigure("ZUNDER"),
      BARON: placeFigure("BARON"),
      SPLITTER: placeFigure("SPLITTER"),
    };
    this.#renderer.add(
      this.#materials.createGroup(streets),
      this.#backdrop.mesh,
    );
    this.view.advance();
  }

  /**
   * Brings those on the stage who play, by the number of the figure. The others
   * disappear.
   */
  gather(names: readonly FigureName[]): Figure[] {
    const waiting = new Map<string, Figure>(Object.entries(this.figures));
    const gang = names.map((name) => {
      const figure = waiting.get(name) ?? this.#createFigure(name);
      waiting.delete(name);
      return figure;
    });
    for (const { object } of waiting.values()) object.visible = false;
    return gang;
  }

  #createFigure(name: FigureName): Figure {
    const figure = createFigure(name, this.#baker, this.#materials, boardScale);
    this.#renderer.add(figure.object);
    // The figure was the last thing that got a number.
    this.#rims.set(figure, this.#baker.latestNumber);
    return figure;
  }

  /**
   * Lets two figures stand out: whoever has the turn, in the yellow that says so
   * on the page, too, and the own one, in the same white as in every minigame.
   */
  putRims({ turn, own }: { turn?: Figure; own?: Figure }): void {
    const numberOf = (figure?: Figure) => figure && this.#rims.get(figure);
    this.#renderer.putRims([
      { number: numberOf(turn), color: palette.acid, width: rimWidths.turn },
      {
        number: turn === own ? undefined : numberOf(own),
        color: palette.bone,
        width: rimWidths.own,
      },
    ]);
  }

  /** Whether a turf has the white flag that says that it is still to be had. */
  showAsFree(pad: number, isFree: boolean): void {
    this.#pennants.show(pad, isFree);
  }

  /**
   * Adds something that moves on its own. It appears where it was built.
   * @param toneOf How far something steps back behind everything else.
   */
  addProp(built: Object3D, toneOf?: (part: Part) => Tone | undefined): Group {
    const batches = this.#baker.bake(built, toneOf && { toneOf });
    const prop = this.#materials.createGroup(batches);
    built.matrixWorld.decompose(prop.position, prop.quaternion, prop.scale);
    this.#renderer.add(prop);
    return prop;
  }

  /** Adds the same thing once more, which costs next to no memory. */
  addCopy(prop: Group): Group {
    const copy = prop.clone();
    this.#renderer.add(copy);
    return copy;
  }

  /** Adds many small things at once, see `Pieces`. */
  addPieces(pieces: Pieces, toneOf?: (part: Part) => Tone | undefined): void {
    pieces.bake(this.#baker, this.#materials, toneOf);
    this.#renderer.add(pieces.object);
  }

  /** Builds Kresse, so that nobody has to wait once she wants to talk. */
  inviteHost(): void {
    if (this.#corner) return;
    this.#corner = new HostCorner(this.#baker, this.#materials);
    this.#renderer.add(this.#corner.host.object);
  }

  /** Lets her lean into the picture, or leave it. */
  showHost(appearance: HostAppearance | undefined): void {
    if (appearance) this.inviteHost();
    this.#corner?.show(appearance);
  }

  /** Loads the shaders, so that the first frame does not block the page. */
  async prepare(): Promise<void> {
    await this.#renderer.compile(this.view.camera);
  }

  /** Sets how many pixels are rendered. */
  resize(width: number, height: number): void {
    this.view.setAspect(width / height);
    this.#renderer.resize(width, height, this.view.lineHeightAt(height));
  }

  /** Lets time pass. Returns whether there is something new to draw. */
  advance(seconds: number): boolean {
    this.#time += seconds;
    let hasChanged = this.show
      ? this.show.advance(seconds, this.isCalm)
      : this.#letGangWait(seconds);
    // A calm view jumps to its goal instead of gliding there.
    if (this.view.advance(this.isCalm ? undefined : seconds)) hasChanged = true;
    const { camera } = this.view;
    if (this.#corner?.advance(seconds, this.isCalm, camera)) hasChanged = true;
    this.show?.followCamera();
    if (this.isCalm) return hasChanged;
    this.#flicker();
    this.crowd.advance(seconds);
    for (const { prop, mover } of this.#moving) mover.move(prop, this.#time);
    return true;
  }

  #letGangWait(seconds: number): boolean {
    let hasChanged = false;
    for (const figure of Object.values(this.figures)) {
      if (figure.advance(seconds, this.isCalm)) hasChanged = true;
    }
    return hasChanged;
  }

  #flicker(): void {
    const time = this.#time;
    this.#flames.scale.set(
      1 + 0.07 * Math.sin(time * 13),
      1 + 0.13 * Math.sin(time * 9.3) + 0.06 * Math.sin(time * 21),
      1,
    );
  }

  render(): FrameStatistics {
    const { camera, framing, skyDrop } = this.view;
    // On the map, everything is far away, and all of it matters.
    const { x, z } = framing.center;
    this.#materials.focus.value.set(x, z, 1 - this.view.overview);
    this.#renderer.frame(framing);
    this.#backdrop.follow(camera, skyDrop);
    return this.#renderer.render(camera);
  }

  /** Frees everything. The canvas cannot be used again afterwards. */
  dispose(): void {
    this.#materials.dispose();
    this.#backdrop.dispose();
    this.#renderer.dispose();
  }
}
