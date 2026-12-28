import { hasFallen } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import type { MarketWatch } from "./market-watch.ts";
import { describeTag } from "./words.ts";

const height = 620;
const pixelsPerMeter = 120;
const dockY = 380;
const mostToadsInPile = 30;

/** The dock from above. What is in the crate is on the slots below it. */
export function createFlatBlackMarket(
  watch: MarketWatch,
  figureCount: number,
): FlatPicture {
  const width = Math.max(4, figureCount) * 190;
  const projection: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter * 0.95,
    toY: (z) => 220 + z * pixelsPerMeter,
  };
  return {
    width,
    height,
    draw(paper, moment) {
      drawYard(paper, width);
      drawCrate(paper, width / 2, watch.findScene(moment) !== undefined);
      const purses = watch.readPurses(moment);
      for (const [position, pawn] of moment.pawns.entries()) {
        if (hasFallen(pawn)) continue;
        drawFlatPawn(paper, projection, moment, position, 0);
        const x = projection.toX(pawn.x);
        drawPile(paper, x, purses[position] ?? 0);
        const text = describeTag(watch, position, moment);
        writeFlat(paper, text, { x, y: 112, size: 46, color: acid });
      }
    },
  };
}

function drawYard(paper: CanvasRenderingContext2D, width: number): void {
  paper.fillStyle = "#6f7f86";
  paper.fillRect(0, 0, width, dockY);
  paper.fillStyle = "#2b4a58";
  paper.fillRect(0, dockY, width, height - dockY);
  for (let x = 0; x < width; x += 60) {
    paper.fillStyle = acid;
    paper.fillRect(x, dockY - 14, 30, 28);
    paper.fillStyle = ink;
    paper.fillRect(x + 30, dockY - 14, 30, 28);
  }
}

function drawCrate(
  paper: CanvasRenderingContext2D,
  middle: number,
  isOpen: boolean,
): void {
  const [size, top] = [150, dockY + 45];
  paper.fillStyle = isOpen ? "#3a2416" : "#c48a4a";
  paper.fillRect(middle - size / 2, top, size, size);
  paper.strokeStyle = ink;
  paper.lineWidth = 6;
  paper.strokeRect(middle - size / 2, top, size, size);
  if (isOpen) return;
  for (const row of [1, 2]) {
    paper.fillStyle = "#7d5226";
    paper.fillRect(middle - size / 2, top + (row * size) / 3 - 4, size, 8);
  }
}

function drawPile(
  paper: CanvasRenderingContext2D,
  middle: number,
  toads: number,
): void {
  paper.lineWidth = 2;
  paper.strokeStyle = ink;
  for (let toad = 0; toad < Math.min(toads, mostToadsInPile); toad++) {
    const [column, row] = [Math.floor(toad / 10), toad % 10];
    paper.fillStyle = row % 2 ? acid : bone;
    const left = middle - 50 + column * 36;
    paper.fillRect(left, dockY - 28 - row * 8, 30, 8);
    paper.strokeRect(left, dockY - 28 - row * 8, 30, 8);
  }
}
