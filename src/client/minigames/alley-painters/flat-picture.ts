import {
  alleyPainters as rules,
  findEmptySteps,
  findSmear,
} from "../../../shared/minigames/alley-painters.ts";
import { colorOf } from "../../characters.ts";
import type { Contender } from "../contender.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatInk as ink,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import type { PaintWatch } from "./paint-watch.ts";
import { findPattern, patternMeters, patternSize } from "./patterns.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.55;
/** So many pixels for every square of the alley. */
const cellPixels = 14;
const bareStone = "#5c566c";

/** Gassenmaler seen from above. */
export function createFlatAlleyPainters(watch: PaintWatch): FlatPicture {
  const { floor } = watch;
  const pixelsPerMeter = 452 / floor.halfWidth;
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.5 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  let painting: FlatPainting | undefined;

  return {
    width,
    height,
    draw(canvas, moment) {
      const { pawns, contenders } = moment;
      watch.follow(moment);
      painting ??= new FlatPainting(watch, contenders);
      painting.update();
      canvas.fillStyle = "#1c1826";
      canvas.fillRect(0, 0, width, height);
      const [left, top] = [
        paper.toX(-floor.halfWidth),
        paper.toY(-floor.halfDepth),
      ];
      const wide = 2 * floor.halfWidth * pixelsPerMeter;
      const deep = 2 * floor.halfDepth * depthScale * pixelsPerMeter;
      canvas.drawImage(painting.canvas, left, top, wide, deep);
      canvas.strokeStyle = ink;
      canvas.lineWidth = 8;
      canvas.strokeRect(left, top, wide, deep);
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        drawFlatPawn(canvas, paper, moment, position, 0);
        const pawn = pawns[position];
        if (!pawn) continue;
        const by = findSmear(pawn)?.by;
        const full = 1 - findEmptySteps(pawn) / rules.refillSteps;
        drawBucket(canvas, {
          x: paper.toX(pawn.x) + 0.62 * pixelsPerMeter,
          y: paper.toY(pawn.z),
          color: colorOf(contenders[position]?.character ?? 0),
          full: Math.max(0, full),
        });
        if (by === undefined) continue;
        // Covered in the paint of somebody else, from the head down.
        canvas.fillStyle = colorOf(contenders[by]?.character ?? 0);
        for (const [x, size] of [
          [-0.28, 0.2],
          [0, 0.27],
          [0.27, 0.18],
        ] as const) {
          canvas.beginPath();
          canvas.arc(
            paper.toX(pawn.x + x),
            paper.toY(pawn.z, 0.45),
            size * pixelsPerMeter,
            0,
            7,
          );
          canvas.fill();
        }
      }
    },
  };
}

function drawBucket(
  canvas: CanvasRenderingContext2D,
  options: { x: number; y: number; color: string; full: number },
): void {
  const { x, y, color, full } = options;
  const [wide, high] = [26, 26];
  canvas.fillStyle = "#8fa3a8";
  canvas.fillRect(x - wide / 2, y - high / 2, wide, high);
  canvas.fillStyle = color;
  canvas.fillRect(x - wide / 2, y + high / 2 - high * full, wide, high * full);
  canvas.strokeStyle = full < 1 ? ink : acid;
  canvas.lineWidth = 4;
  canvas.strokeRect(x - wide / 2, y - high / 2, wide, high);
}

/** The whole alley, of which only what has changed is ever drawn again. */
class FlatPainting {
  readonly canvas = document.createElement("canvas");
  readonly #watch: PaintWatch;
  readonly #context: CanvasRenderingContext2D;
  readonly #fillings: readonly (CanvasPattern | string)[];
  readonly #shown: Int8Array;
  #version = -1;

  constructor(watch: PaintWatch, contenders: readonly Contender[]) {
    this.#watch = watch;
    const { columns, rows, colors } = watch.floor;
    this.canvas.width = columns * cellPixels;
    this.canvas.height = rows * cellPixels;
    const context = this.canvas.getContext("2d");
    if (!context) throw new Error("The browser cannot draw on a canvas");
    this.#context = context;
    this.#shown = new Int8Array(colors.length).fill(-1);
    this.#fillings = [
      bareStone,
      ...contenders.map(({ character }, position) =>
        createFilling(context, colorOf(character), position),
      ),
    ];
  }

  update(): void {
    const { version, colors, columns } = this.#watch.floor;
    if (version === this.#version) return;
    this.#version = version;
    colors.forEach((color, index) => {
      if (this.#shown[index] === color) return;
      this.#shown[index] = color;
      this.#context.fillStyle = this.#fillings[color] ?? bareStone;
      this.#context.fillRect(
        (index % columns) * cellPixels,
        Math.floor(index / columns) * cellPixels,
        cellPixels,
        cellPixels,
      );
    });
  }
}

function createFilling(
  context: CanvasRenderingContext2D,
  color: string,
  position: number,
): CanvasPattern | string {
  const tile = document.createElement("canvas");
  const size = Math.round((patternMeters / rules.cell) * cellPixels);
  tile.width = tile.height = size;
  const paper = tile.getContext("2d");
  if (!paper) return color;
  paper.fillStyle = color;
  paper.fillRect(0, 0, size, size);
  paper.scale(size / patternSize, size / patternSize);
  paper.fillStyle = "#120d1860";
  paper.fill(new Path2D(findPattern(position)));
  return context.createPattern(tile, "repeat") ?? color;
}
