import {
  dropLock,
  findFoot,
  findHookX,
  windAt,
  type Yard,
} from "../../../shared/minigames/crate-craze.ts";
import { type Seat } from "../../../shared/minigames/balance.ts";
import {
  crateSizes,
  palletHalfWidth,
  type CrateKind,
} from "../../../shared/minigames/crate-tower.ts";
import { bodyRadius, stepsPerSecond } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import { viewSite } from "./site-view.ts";
import { topple } from "./topple.ts";

const width = 960;
const height = 600;
const groundHeight = 34;
/** Next to the outermost towers, in meters. */
const margin = 1.5;
/** From the highest hook up to the name of whoever hangs there. */
const headroom = 3;
/** Without any towers, the picture still shows this much. */
const lowestSky = 5.4;
const longestFall = 1.4 * stepsPerSecond;

const crateColors: Readonly<Record<CrateKind, readonly [string, string]>> = {
  FLAT: ["#d59a56", "#6b9a35"],
  USUAL: ["#c48a4a", "#8f5c2c"],
  TALL: ["#c9402a", "#7d2016"],
};

/** Stapelwahn from the front. The picture shrinks while the towers grow. */
export function createFlatCrateCraze(yard: Yard): FlatPicture {
  const { figureCount } = yard;
  const feet = Array.from({ length: figureCount }, (_, position) =>
    findFoot(position, figureCount),
  );
  const halfWidth = (feet.at(-1)?.x ?? 0) + margin;

  return {
    width,
    height,
    draw(paper, moment) {
      const { own, step, seenStep, pawns } = moment;
      const towers = feet.map(({ x }, position) => {
        const shown = position === own ? step : seenStep;
        return { x, shown, ...viewSite(yard, position, shown) };
      });
      const highest = Math.max(...towers.map(({ hookY }) => hookY));
      const pixelsPerMeter = Math.min(
        width / (2 * halfWidth),
        (height - groundHeight) / Math.max(lowestSky, highest + headroom),
      );
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => width / 2 + x * pixelsPerMeter,
        // Pawns stand on their feet here, and nobody sees how far away they are.
        toY: (_, y = 0) => height - groundHeight - y * pixelsPerMeter,
      };
      drawQuay(paper, sheet, windAt(yard.gusts, Math.round(step)), step);
      for (const { x, shown, site, shape, hookY } of towers) {
        drawPallet(paper, sheet, x);
        site.tower.crates.forEach(({ kind }, index) => {
          const seat = shape.seats[index];
          if (seat) drawCrate(paper, sheet, kind, seat, x);
        });
        const { collapse } = site;
        const age = collapse ? shown - collapse.step : Infinity;
        if (collapse && age < longestFall) {
          for (const { kind, placeAt } of topple(collapse)) {
            const seat = placeAt(age / stepsPerSecond);
            if (seat.y > 0) drawCrate(paper, sheet, kind, seat, x);
          }
        }
        const pawn = pawns[towers.findIndex((tower) => tower.x === x)];
        const kind = yard.kinds[site.number];
        if (!pawn || !kind || site.phase === "DONE") continue;
        const isFalling = site.phase === "FALLING" || pawn.staggerSteps > 0;
        const isWaiting = site.phase === "WAITING" && !isFalling;
        const crateHeight = crateSizes[kind].height;
        const seat = isWaiting
          ? { x: findHookX(site, shown, 0), y: hookY }
          : { x: pawn.x - x, y: pawn.y - crateHeight };
        const isLeaving = isFalling && pawn.staggerSteps < dropLock;
        if (!isLeaving) drawRopes(paper, sheet, x, { ...seat, angle: 0 }, kind);
        drawCrate(paper, sheet, kind, { ...seat, angle: 0 }, x);
      }
      drawPawns(paper, sheet, moment);
    },
  };
}

/** The circle of a pawn is where its body is, so it stands on its lower edge. */
function drawPawns(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  moment: FlatMoment,
): void {
  const lifted: Projection = {
    ...sheet,
    toY: (z, y = 0) => sheet.toY(z, y + bodyRadius),
  };
  moment.pawns.forEach((pawn, position) => {
    drawFlatPawn(paper, lifted, moment, position, pawn.y);
  });
}

function drawQuay(
  paper: CanvasRenderingContext2D,
  { toY, pixelsPerMeter }: Projection,
  wind: number,
  step: number,
): void {
  const ground = toY(0);
  paper.fillStyle = "#2a5366";
  paper.fillRect(0, 0, width, height);
  // A line for every meter, to compare the towers.
  paper.lineWidth = 2;
  paper.strokeStyle = "#1f4152";
  for (let y = 1; toY(0, y) > 0; y++) {
    drawLine(paper, 0, toY(0, y), width, toY(0, y));
  }
  paper.fillStyle = "#4a7570";
  paper.fillRect(0, ground, width, height);
  if (wind <= 0) return;
  paper.lineWidth = 3;
  paper.strokeStyle = flatBone;
  for (let streak = 0; streak < 16; streak++) {
    const y = ((streak * 157) % 100) / 100;
    const moved = streak * 211 + step * (14 + (streak % 5) * 3);
    const x = (moved % (width + 200)) - 200;
    const length = wind * pixelsPerMeter * (1 + (streak % 3) * 0.5);
    drawLine(paper, x, y * ground, x + length, y * ground);
  }
}

function drawPallet(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  x: number,
): void {
  paper.fillStyle = "#a86f36";
  const left = toX(x - palletHalfWidth);
  const size = 2 * palletHalfWidth * pixelsPerMeter;
  paper.fillRect(left, toY(0), size, 0.16 * pixelsPerMeter);
}

function drawRopes(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  foot: number,
  { x, y }: Seat,
  kind: CrateKind,
): void {
  const { halfWidth, height: crateHeight } = crateSizes[kind];
  const top = y + crateHeight;
  const knot = top + 2.2;
  paper.lineWidth = 3;
  paper.strokeStyle = flatInk;
  for (const side of [-1, 1]) {
    const corner = foot + x + side * halfWidth;
    drawLine(paper, toX(corner), toY(0, top), toX(foot + x), toY(0, knot));
  }
  drawLine(paper, toX(foot + x), toY(0, knot), toX(foot), 0);
}

function drawCrate(
  paper: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  kind: CrateKind,
  { x, y, angle }: Seat,
  foot: number,
): void {
  const { halfWidth, height: crateHeight } = crateSizes[kind];
  const [color, goods] = crateColors[kind];
  const size = 2 * halfWidth * pixelsPerMeter;
  const tall = crateHeight * pixelsPerMeter;
  paper.save();
  paper.translate(toX(foot + x), toY(0, y));
  paper.rotate(angle);
  paper.fillStyle = color;
  paper.fillRect(-size / 2, -tall, size, tall);
  paper.fillStyle = goods;
  paper.fillRect(-size / 2, -0.55 * tall, size, 0.1 * tall);
  paper.lineWidth = 3;
  paper.strokeStyle = flatInk;
  paper.strokeRect(-size / 2, -tall, size, tall);
  if (kind === "TALL") {
    paper.fillStyle = flatAcid;
    paper.fillRect(-size / 8, -0.85 * tall, size / 4, 0.2 * tall);
  }
  paper.restore();
}
