import { Group, Vector3 } from "three";
import { district as pads } from "../../shared/map.ts";
import { buildDistrict } from "./district/district.ts";
import { padHeight } from "./district/pads.ts";
import { sky } from "./district/sky.ts";
import { buildFigure } from "./figures/build-figure.ts";
import { Figure, figureDesigns, type FigureName } from "./figures/figure.ts";
import { leap, standIn } from "./figures/poses.ts";
import { Backdrop } from "./ink/backdrop.ts";
import { Baker } from "./ink/baker.ts";
import { InkMaterials } from "./ink/ink-materials.ts";
import { type FrameStatistics, InkRenderer } from "./ink/ink-renderer.ts";
import { View } from "./view.ts";

/** Splits the map into cells, so that a close view leaves out the rest. */
export function districtCellOf({ x, z }: Vector3): string {
  const column = Math.floor((x + 70) / 9);
  const isSouthOfCanal = z > 10;
  return `${column} ${isSouthOfCanal}`;
}

/** Where someone stands who is on this pad. */
export function standingPlaceOn(pad: number): Vector3 {
  const place = pads[pad];
  if (!place) throw new Error(`There is no pad ${pad}`);
  return new Vector3(place.x, place.y + padHeight, place.z);
}

/** Where the gang hangs around until a game places them. */
const hangouts: Record<FigureName, number> = {
  KNARZ: 2,
  ZUNDER: 5,
  BARON: 58,
  SPLITTER: 42,
};

/**
 * The whole district with the gang. It has no clock and never renders by
 * itself: whoever owns it passes the time and says when to draw. The same
 * steps therefore always lead to the same picture.
 */
export class DistrictScene {
  readonly view = new View();
  readonly figures: Readonly<Record<FigureName, Figure>>;
  /** Stops everything that only moves for the atmosphere. */
  isCalm = false;

  readonly #renderer: InkRenderer;
  readonly #materials = new InkMaterials();
  readonly #backdrop: Backdrop;
  readonly #flames: Group;
  #time = 0;

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.#renderer = new InkRenderer(canvas, context);
    this.#backdrop = new Backdrop(this.view.camera, sky, this.#materials);
    const baker = new Baker();

    const district = buildDistrict();
    const streets = baker.bake(district.root, {
      without: district.flames,
      cellOf: districtCellOf,
    });
    this.#flames = this.#materials.createGroup(baker.bake(district.flames));
    district.flames.getWorldPosition(this.#flames.position);

    const createFigure = (name: FigureName): Figure => {
      const design = figureDesigns[name];
      const [standing, leaping] = [standIn(design.stance), leap].map((pose) =>
        this.#materials.createGroup(baker.bake(buildFigure(design, pose))),
      ) as [Group, Group];
      const figure = new Figure(design.size, {
        STANDING: standing,
        LEAPING: leaping,
      });
      figure.position.copy(standingPlaceOn(hangouts[name]));
      figure.heading = 0.1125;
      this.#renderer.add(figure.object);
      return figure;
    };
    this.figures = {
      KNARZ: createFigure("KNARZ"),
      ZUNDER: createFigure("ZUNDER"),
      BARON: createFigure("BARON"),
      SPLITTER: createFigure("SPLITTER"),
    };
    this.#renderer.add(
      this.#materials.createGroup(streets),
      this.#flames,
      this.#backdrop.mesh,
    );
    this.view.advance();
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
    // A calm view jumps to its goal instead of gliding there.
    let hasChanged = this.view.advance(this.isCalm ? undefined : seconds);
    for (const figure of Object.values(this.figures)) {
      hasChanged = figure.advance(seconds, this.isCalm) || hasChanged;
    }
    if (this.isCalm) return hasChanged;
    this.#flicker();
    return true;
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
