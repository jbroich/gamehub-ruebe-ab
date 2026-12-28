import {
  findBayCenter,
  findBayOf,
  placeCount,
  shelfHalfWidth,
  stocktaking,
} from "../../../shared/minigames/stocktaking.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import { drawFlatGood } from "./flat-goods.ts";
import type { Stock } from "./stock.ts";

const { bayCount, bayWidth, boardCount, placesPerBoard, halfDepth } =
  stocktaking;
const pixelsPerMeter = 76;
const depthScale = 0.8;
const heightScale = 0.7;
const margin = 0.3 * pixelsPerMeter;
const width = Math.round(2 * (shelfHalfWidth * pixelsPerMeter + margin));

/** Seen from the front, unlike the floor below it. */
const boardSize = 132;
const shelfTop = 96;
const shelfBottom = shelfTop + boardCount * boardSize;
/** Room for the heads in the last row and their names. */
const floorTop = shelfBottom + 88;
const height = Math.round(
  floorTop + 2 * halfDepth * depthScale * pixelsPerMeter + margin,
);

const projection: Projection = {
  pixelsPerMeter,
  toX: (x) => margin + (x + shelfHalfWidth) * pixelsPerMeter,
  toY: (z, above = 0) =>
    floorTop +
    ((z + halfDepth) * depthScale - above * heightScale) * pixelsPerMeter,
};
const { toX, toY } = projection;

/** Inventur: the shelf from the front, the floor from above. */
export function createFlatStocktaking(stock: Stock): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      paper.fillStyle = "#4a4355";
      paper.fillRect(0, 0, width, height);
      drawFloor(paper, stock, moment);
      drawShelf(paper, stock, moment);
      const positions = [...moment.pawns.keys()].toSorted(
        (one, other) =>
          (moment.pawns[one]?.z ?? 0) - (moment.pawns[other]?.z ?? 0),
      );
      for (const position of positions) {
        drawFlatPawn(paper, projection, moment, position, 0);
      }
    },
  };
}

function drawFloor(
  paper: CanvasRenderingContext2D,
  stock: Stock,
  { seenStep }: FlatMoment,
): void {
  const [place] = stock.solutionAt(seenStep)?.places ?? [];
  const rightBay = place === undefined ? undefined : findBayOf(place);
  for (let bay = 0; bay < bayCount; bay++) {
    const center = toX(findBayCenter(bay));
    const left = center - (bayWidth * pixelsPerMeter) / 2;
    const depth = toY(halfDepth) - toY(-halfDepth);
    paper.fillStyle =
      bay === rightBay ? "#b89a1c" : bay % 2 ? "#5d5570" : "#6a617e";
    paper.fillRect(left, toY(-halfDepth), bayWidth * pixelsPerMeter, depth);
    writeFlat(paper, String(bay + 1), {
      x: center,
      y: toY(0) + 50,
      size: 130,
      color: "#8b82a0",
    });
  }
  paper.strokeStyle = flatAcid;
  paper.lineWidth = 6;
  for (let line = 0; line <= bayCount; line++) {
    const x = toX(-shelfHalfWidth + line * bayWidth);
    drawLine(paper, x, toY(-halfDepth), x, toY(halfDepth));
  }
}

function drawShelf(
  paper: CanvasRenderingContext2D,
  stock: Stock,
  { seenStep, phase }: FlatMoment,
): void {
  const left = toX(-shelfHalfWidth);
  const wide = 2 * shelfHalfWidth * pixelsPerMeter;
  const high = shelfBottom - shelfTop;
  paper.fillStyle = "#2b2236";
  paper.fillRect(left, shelfTop, wide, high);
  const isWaiting = phase === "EXPLAINING" || phase === "COUNTDOWN";
  const { openShare, shelf } = isWaiting
    ? { openShare: 0, shelf: undefined }
    : stock.viewAt(seenStep);
  const solution = stock.solutionAt(seenStep);
  const cell = (bayWidth * pixelsPerMeter) / placesPerBoard;
  const size = Math.min(boardSize, cell) - 12;
  for (let place = 0; place < placeCount; place++) {
    const inBay = place % (boardCount * placesPerBoard);
    const board = Math.floor(inBay / placesPerBoard);
    const column = findBayOf(place) * placesPerBoard + (inBay % placesPerBoard);
    const x = left + column * cell + (cell - size) / 2;
    const y = shelfBottom - board * boardSize - size - 5;
    const index = solution?.places.indexOf(place) ?? -1;
    const lost =
      solution?.change === "MISSING" ? solution.before[index] : undefined;
    const good = shelf?.[place];
    if (good) drawFlatGood(paper, good, { x, y, size });
    else if (lost && openShare > 0) {
      paper.globalAlpha = 0.55;
      drawFlatGood(paper, lost, { x, y, size });
      paper.globalAlpha = 1;
    }
    if (index < 0 || openShare === 0) continue;
    paper.beginPath();
    paper.arc(x + size / 2, y + size / 2, size * 0.62, 0, 2 * Math.PI);
    paper.strokeStyle = "#e5341c";
    paper.lineWidth = 9;
    paper.stroke();
  }
  drawFrame(paper, left, wide);
  const shutter = high * (1 - openShare);
  if (shutter === 0) return;
  paper.fillStyle = "#8f9da6";
  paper.fillRect(left, shelfTop, wide, shutter);
  paper.strokeStyle = "#6b7a86";
  paper.lineWidth = 5;
  for (let y = shelfTop + shutter - 12; y > shelfTop; y -= 29) {
    drawLine(paper, left, y, left + wide, y);
  }
  paper.strokeStyle = flatInk;
  paper.lineWidth = 6;
  paper.strokeRect(left, shelfTop, wide, shutter);
}

function drawFrame(
  paper: CanvasRenderingContext2D,
  left: number,
  wide: number,
): void {
  paper.lineWidth = 8;
  paper.strokeStyle = "#ef7d1a";
  for (let board = 0; board <= boardCount; board++) {
    const y = shelfTop + board * boardSize;
    drawLine(paper, left, y, left + wide, y);
  }
  paper.strokeStyle = "#2f6f9a";
  paper.lineWidth = 12;
  for (let bay = 0; bay <= bayCount; bay++) {
    const x = left + bay * bayWidth * pixelsPerMeter;
    drawLine(paper, x, shelfTop - 4, x, shelfBottom + 4);
  }
}
