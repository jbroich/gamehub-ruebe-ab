import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import type { Look, OnionWatch } from "./onion-watch.ts";

const [width, height] = [900, 700];
const pixelsPerMeter = 220;
const middle = { x: width / 2, y: 330 };

const projection: Projection = {
  pixelsPerMeter,
  toX: (x) => middle.x + x * pixelsPerMeter * 1.1,
  toY: (z, above = 0) => middle.y + (z - above) * pixelsPerMeter,
};

/** How many drops fall from the eyes. */
const dropCounts: Readonly<Record<Look, number>> = {
  0: 0,
  1: 1,
  2: 3,
  3: 5,
  SHUT: 1,
  WEEPING: 12,
};

/** The table from above. What only the player knows is on the card below. */
export function createFlatOnionTears(watch: OnionWatch): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      drawKitchen(paper);
      const cuts = watch.listCuts(moment);
      const slices = cuts.filter((cut) => cut <= moment.seenStep).length;
      const ring = watch.findRing(moment);
      drawOnion(paper, slices);
      drawKnife(paper, ring);
      if (ring !== undefined) drawRing(paper, ring);
      for (const position of [0, 1] as const) {
        drawFlatPawn(paper, projection, moment, position, 0);
        const look = watch.findLook(position, moment);
        const x = projection.toX(moment.pawns[position]?.x ?? 0);
        drawTears(paper, x, dropCounts[look], moment.seenStep);
        const isShut = look === "SHUT" || look === "WEEPING";
        if (isShut) {
          const text = look === "SHUT" ? "Augen zu!" : "Heulsuse!";
          writeFlat(paper, text, { x, y: 560, size: 52, color: bone });
        }
      }
    },
  };
}

function drawKitchen(paper: CanvasRenderingContext2D): void {
  paper.fillStyle = "#2f5d5a";
  paper.fillRect(0, 0, width, height);
  paper.strokeStyle = "#244845";
  paper.lineWidth = 4;
  for (let line = 75; line < width; line += 75) {
    paper.strokeRect(line, -5, 0, height + 10);
    paper.strokeRect(-5, line, width + 10, 0);
  }
  paper.fillStyle = "#a86f36";
  paper.fillRect(middle.x - 105, 110, 210, 440);
  paper.strokeStyle = ink;
  paper.lineWidth = 8;
  paper.strokeRect(middle.x - 105, 110, 210, 440);
}

function drawOnion(paper: CanvasRenderingContext2D, slices: number): void {
  const radius = Math.max(20, 80 - 7 * slices);
  for (const [size, color] of [
    [radius, "#cf8a2e"],
    [radius * 0.75, "#f3e7c0"],
    [radius * 0.45, "#d9c98d"],
  ] as const) {
    drawRound(paper, middle.x, 250, size, color);
  }
  for (let slice = 0; slice < slices; slice++) {
    drawRound(
      paper,
      middle.x - 40 + (slice % 3) * 40,
      390 + slice * 14,
      30,
      "#f3e7c0",
    );
  }
}

/** @param ring How far it is closed. The knife is down as soon as it is. */
function drawKnife(paper: CanvasRenderingContext2D, ring = 0): void {
  paper.fillStyle = "#c3d2d6";
  paper.strokeStyle = ink;
  paper.lineWidth = 6;
  const y = 120 + 60 * ring + (ring === 1 ? 70 : 0);
  paper.fillRect(middle.x - 90, y, 180, 34);
  paper.strokeRect(middle.x - 90, y, 180, 34);
}

function drawRing(paper: CanvasRenderingContext2D, share: number): void {
  for (const [radius, color] of [
    [90, bone],
    [90 + 190 * (1 - share), acid],
  ] as const) {
    paper.beginPath();
    paper.arc(middle.x, 250, radius, 0, 2 * Math.PI);
    paper.strokeStyle = ink;
    paper.lineWidth = 18;
    paper.stroke();
    paper.strokeStyle = color;
    paper.lineWidth = 9;
    paper.stroke();
  }
}

function drawTears(
  paper: CanvasRenderingContext2D,
  x: number,
  count: number,
  step: number,
): void {
  for (let drop = 0; drop < count; drop++) {
    const age = ((step + drop * 7) % 30) / 30;
    const side = drop % 2 ? 1 : -1;
    const across = x + side * (24 + (drop % 5) * 14 * age);
    drawRound(paper, across, middle.y + 20 + age * 150, 9, "#7de8ff");
  }
}

function drawRound(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  paper.beginPath();
  paper.arc(x, y, radius, 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
  paper.strokeStyle = ink;
  paper.lineWidth = 4;
  paper.stroke();
}
