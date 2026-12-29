import {
  findInsect,
  type Insect,
  insects,
} from "../../../shared/minigames/cake-guests.ts";
import {
  type Cake,
  findStands,
  flySwatter,
  readSwatter,
} from "../../../shared/minigames/fly-swatter.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 64;
const depthScale = 0.86;
const margin = { side: 2.5, back: 2.4, front: 1.5 };

/** Fliegenklatsche seen from above. */
export function createFlatFlySwatter(cake: Cake): FlatPicture {
  const { halfWidth, halfDepth } = cake;
  const sheet: Projection = {
    pixelsPerMeter,
    toX: (x) => (x + halfWidth + margin.side) * pixelsPerMeter,
    toY: (z, height = 0) =>
      ((z + halfDepth + margin.back) * depthScale - 0.6 * height) *
      pixelsPerMeter,
  };
  const width = 2 * (halfWidth + margin.side) * pixelsPerMeter;
  const height = sheet.toY(halfDepth + margin.front);
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step, seenStep } = moment;
      paper.fillStyle = "#a86f36";
      paper.fillRect(0, 0, width, height);
      drawEllipse(paper, sheet, halfWidth + 0.75, halfDepth + 0.75, "#c9dcdc");
      drawEllipse(paper, sheet, halfWidth + 0.45, halfDepth + 0.45, "#e88a8a");
      drawEllipse(paper, sheet, halfWidth + 0.2, halfDepth + 0.2, "#fbeed6");
      const { details } = cake;
      for (const { x, z, step: since } of details.holes) {
        if (since > step) continue;
        drawDot(paper, sheet, x, z, 0.72, "#a9682f");
      }
      for (const { x, z, step: since } of details.kills) {
        if (since > step) continue;
        drawDot(paper, sheet, x, z, 0.2, "#93a03c");
      }
      for (const insect of details.insects) {
        drawInsect(paper, sheet, insect, seenStep);
      }
      pawns.forEach((_, position) => {
        drawSwatter(paper, sheet, cake, moment, position);
      });
    },
  };
}

function drawEllipse(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  halfWidth: number,
  halfDepth: number,
  color: string,
): void {
  paper.beginPath();
  const radii = [
    halfWidth * pixelsPerMeter,
    halfDepth * depthScale * pixelsPerMeter,
  ] as const;
  paper.ellipse(toX(0), toY(0), ...radii, 0, 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
  paper.lineWidth = 4;
  paper.strokeStyle = flatInk;
  paper.stroke();
}

function drawDot(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  x: number,
  z: number,
  radius: number,
  color: string,
  height = 0,
): void {
  paper.beginPath();
  paper.arc(toX(x), toY(z, height), radius * pixelsPerMeter, 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
}

/** Small and dark, fat and blue, or long and striped. */
function drawInsect(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  insect: Insect,
  step: number,
): void {
  const place = findInsect(insect, step);
  if (!place) return;
  const { kind, id } = insect;
  const isWasp = kind === "WASP";
  const size = insects[kind].radius * pixelsPerMeter;
  paper.save();
  paper.translate(sheet.toX(place.x), sheet.toY(place.z, place.y));
  paper.rotate(id * 2.4 + (isWasp ? 0.4 * Math.sin(step * 0.3) : 0));
  const wing = place.isFlying && Math.floor(step) % 2 ? 0.7 : 1.1;
  paper.lineWidth = 3;
  paper.strokeStyle = flatInk;
  paper.fillStyle = "#c9dcdc";
  for (const side of [-1, 1]) {
    paper.beginPath();
    const place = [-0.3 * size, side * 0.6 * size] as const;
    paper.ellipse(...place, 0.75 * size, 0.3 * size, side * wing, 0, 7);
    paper.fill();
    paper.stroke();
  }
  const [long, wide] = isWasp ? [1.35, 0.42] : [1, 0.7];
  paper.beginPath();
  paper.ellipse(0, 0, long * size, wide * size, 0, 0, 2 * Math.PI);
  const colors = { FLY: "#3a3340", BLUEBOTTLE: "#1f86b0", WASP: flatAcid };
  paper.fillStyle = colors[kind];
  paper.fill();
  paper.stroke();
  if (isWasp) {
    paper.lineWidth = 6;
    for (const x of [-0.8, -0.3, 0.2]) {
      drawLine(paper, x * size, -0.36 * size, x * size, 0.36 * size);
    }
  }
  paper.restore();
}

function drawSwatter(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  cake: Cake,
  moment: FlatMoment,
  position: number,
): void {
  const pawn = moment.pawns[position];
  const contender = moment.contenders[position];
  const stand = findStands(cake.details.figureCount)[position];
  if (!pawn || !contender || !stand) return;
  const { strike, outcome, swollen, cream } = readSwatter(pawn);
  const isDown = strike >= flySwatter.strike.falls;
  const color = colorOf(contender.character);
  const { toX, toY } = sheet;
  const radius = flySwatter.reach * pixelsPerMeter;
  const [x, y] = [toX(pawn.x), toY(pawn.z)];
  paper.strokeStyle = flatInk;
  paper.lineWidth = 10;
  drawLine(paper, toX(stand.x), toY(stand.z), x, y);
  paper.strokeStyle = "#d9b679";
  paper.lineWidth = 5;
  drawLine(paper, toX(stand.x), toY(stand.z), x, y);
  paper.beginPath();
  paper.ellipse(x, y, radius, radius * depthScale, 0, 0, 2 * Math.PI);
  paper.lineWidth = isDown ? 14 : 8;
  paper.strokeStyle = flatInk;
  paper.stroke();
  paper.lineWidth = isDown ? 9 : 4;
  paper.strokeStyle = color;
  paper.stroke();
  if (isDown) {
    paper.lineWidth = 4;
    for (const line of [-0.5, 0, 0.5]) {
      const [aside, long] = [line * radius, 0.85 * radius];
      drawLine(paper, x + aside, y - 0.8 * long, x + aside, y + 0.8 * long);
      drawLine(paper, x - long, y + 0.8 * aside, x + long, y + 0.8 * aside);
    }
  }
  // Everybody is drawn where they stand, and looks at their swatter.
  const way = Math.hypot(pawn.x - stand.x, pawn.z - stand.z) || 1;
  const isBusy = outcome === "MISS" || outcome === "STUNG" || swollen > 0;
  const holder: Pawn = {
    ...pawn,
    ...stand,
    facingX: (pawn.x - stand.x) / way,
    facingZ: (pawn.z - stand.z) / way,
    staggerSteps: isBusy ? 1 : 0,
  };
  const pawns = moment.pawns.map((one, index) =>
    index === position ? holder : one,
  );
  drawFlatPawn(paper, sheet, { ...moment, pawns }, position, 0);
  if (swollen > 0)
    drawDot(paper, sheet, stand.x + 0.45, stand.z, 0.4, "#f0675a");
  if (cream > 0) drawDot(paper, sheet, stand.x, stand.z, 0.3, "#fff6e2");
}
