import {
  type Gloss,
  type Hazard,
  iceRamp,
  type Kicker,
  placeOf,
} from "../../../shared/minigames/ice-ramp.ts";
import {
  readTray,
  trayRide,
  type TrayRun,
  wayOf,
} from "../../../shared/minigames/tray-ride.ts";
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

const pixelsPerMeter = 46;
const visibleWidth = 24;
const visibleWay = 19.5;
/** So much of it lies behind the middle of the gang. */
const behind = 8.4;
const width = visibleWidth * pixelsPerMeter;
const height = visibleWay * pixelsPerMeter * 0.8;
const depthScale = height / (visibleWay * pixelsPerMeter);

/** Schlittenfahrt seen from above, with the way down at the top. */
export function createFlatTrayRide(run: TrayRun): FlatPicture {
  const { ramp } = run;
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, step, own } = moment;
      const ways = pawns.map(wayOf);
      const middle = (Math.max(...ways) + Math.min(...ways)) / 2;
      const mine = ways[own] ?? middle;
      const focus = Math.min(
        iceRamp.length + 2,
        Math.min(mine + 4, Math.max(mine - 5, middle)),
      );
      const left = 0.75 * ramp.centerAt(focus + 3) - visibleWidth / 2;
      const top = focus - behind + visibleWay;
      const toY = (z: number, above = 0) =>
        (top + z) * depthScale * pixelsPerMeter - above * 0.6 * pixelsPerMeter;
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => (x - left) * pixelsPerMeter,
        toY,
      };
      drawRamp(paper, sheet, run, top);
      const isVisible = ({ way }: { way: number }) =>
        way > top - visibleWay - 3 && way < top + 3;
      for (const gloss of ramp.glosses.filter(isVisible)) {
        drawGloss(paper, sheet, gloss);
      }
      for (const kicker of ramp.kickers.filter(isVisible)) {
        drawPlanks(paper, sheet, kicker);
      }
      for (const hazard of ramp.hazards.filter(isVisible)) {
        drawHazard(paper, sheet, run, hazard, step);
      }
      const boxes = iceRamp.length + iceRamp.runOut + 2;
      if (boxes < top + 4) drawBoxes(paper, sheet, ramp.halfWidth, boxes);
      const order = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of order)
        drawTray(paper, sheet, moment, run, position);
    },
  };
}

function drawRamp(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { ramp }: TrayRun,
  top: number,
): void {
  paper.fillStyle = "#2f5f70";
  paper.fillRect(0, 0, width, height);
  const ways = Array.from({ length: 23 }, (_, line) => top + 1 - line);
  const trace = (side: number) =>
    ways.map((way) => [
      toX(ramp.centerAt(way) + side * ramp.halfWidth),
      toY(-way),
    ]);
  const outline = [...trace(-1), ...trace(1).toReversed()];
  paper.beginPath();
  for (const [x = 0, y = 0] of outline) paper.lineTo(x, y);
  paper.closePath();
  paper.fillStyle = "#7cc6de";
  paper.fill();
  paper.lineWidth = 22;
  paper.strokeStyle = "#e6f5f0";
  paper.stroke();
  paper.strokeStyle = "#4fa3c4";
  paper.lineWidth = 3;
  // Without any lines, nobody would see how fast it goes.
  for (let way = Math.floor(top / 2) * 2; way > top - visibleWay; way -= 2) {
    const middle = ramp.centerAt(way);
    const aside = ramp.halfWidth * (way % 4 === 0 ? 0.5 : -0.4);
    const y = toY(-way);
    drawLine(paper, toX(middle + aside - 1), y, toX(middle + aside + 1), y + 8);
  }
  for (const [way, color] of [
    [1, flatBone],
    [iceRamp.length, flatAcid],
  ] as const) {
    const middle = ramp.centerAt(way);
    paper.strokeStyle = color;
    paper.lineWidth = 14;
    const [from, to] = [middle - ramp.halfWidth, middle + ramp.halfWidth];
    drawLine(paper, toX(from), toY(-way), toX(to), toY(-way));
  }
}

/** Whatever stops everybody in the end. */
function drawBoxes(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  reach: number,
  way: number,
): void {
  const count = 8;
  const halfWidth = reach / count;
  for (let box = 0; box < 2 * count; box++) {
    const x = ((box % count) * 2 + 1) * halfWidth - reach;
    const place = { way: way + 1.4 * Math.floor(box / count), x };
    const size = { halfWidth: 0.92 * halfWidth, halfDepth: 0.6 };
    drawBox(
      paper,
      sheet,
      { ...place, ...size },
      box % 3 ? "#8a6238" : "#a3764a",
    );
  }
}

/** Without any outline, or it would look like something to avoid. */
function drawGloss(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  { way, x }: Gloss,
): void {
  const { halfWidth, length } = iceRamp.gloss;
  const [left, right] = [toX(x - halfWidth), toX(x + halfWidth)];
  const [top, bottom] = [toY(-way - length / 2), toY(-way + length / 2)];
  paper.fillStyle = "#c9fbff";
  paper.fillRect(left, top, right - left, bottom - top);
  paper.strokeStyle = "#1d86b0";
  paper.lineWidth = 7;
  for (const share of [0.12, 0.42, 0.72]) {
    const tip = top + share * (bottom - top);
    drawLine(paper, left + 12, tip + 20, toX(x), tip);
    drawLine(paper, toX(x), tip, right - 12, tip + 20);
  }
}

function drawPlanks(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  { way, x, halfWidth }: Kicker,
): void {
  const halfDepth = iceRamp.kicker.length / 2;
  const box = { way: way - halfDepth, x, halfWidth, halfDepth };
  drawBox(paper, sheet, box, flatAcid);
}

function drawHazard(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  { ramp }: TrayRun,
  hazard: Hazard,
  step: number,
): void {
  const { way } = hazard;
  const x = placeOf(hazard, step);
  if (hazard.kind === "GAP") {
    const { length } = iceRamp.gap;
    const hole = {
      way: way + length / 2,
      x: ramp.centerAt(way),
      halfWidth: ramp.halfWidth,
      halfDepth: length / 2,
    };
    drawBox(paper, sheet, hole, flatInk);
    drawPlanks(paper, sheet, hazard);
    return;
  }
  if (hazard.kind === "HAM") {
    const { radius } = iceRamp.ham;
    const place = [sheet.toX(x), sheet.toY(-way)] as const;
    paper.beginPath();
    paper.arc(...place, (radius + 0.05) * pixelsPerMeter, 0, 2 * Math.PI);
    paper.fillStyle = "#b8402e";
    paper.fill();
    paper.lineWidth = 5;
    paper.strokeStyle = flatInk;
    paper.stroke();
    return;
  }
  const isBlock = hazard.kind === "BLOCK";
  const halfWidth = isBlock ? iceRamp.block : hazard.halfWidth;
  const halfDepth = isBlock ? iceRamp.block : iceRamp.forklift.halfDepth;
  const color = isBlock ? "#e9fffb" : "#ef7d1a";
  drawBox(paper, sheet, { way, x, halfWidth, halfDepth }, color);
}

function drawBox(
  paper: CanvasRenderingContext2D,
  { toX, toY }: Projection,
  box: { way: number; x: number; halfWidth: number; halfDepth: number },
  color: string,
): void {
  const { way, x, halfWidth, halfDepth } = box;
  const [left, back] = [toX(x - halfWidth), toY(-way - halfDepth)];
  const across = 2 * halfWidth * pixelsPerMeter;
  const deep = toY(-way + halfDepth) - back;
  paper.fillStyle = color;
  paper.fillRect(left, back, across, deep);
  paper.lineWidth = 4;
  paper.strokeStyle = flatInk;
  paper.strokeRect(left, back, across, deep);
}

function drawTray(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  moment: FlatMoment,
  { ramp }: TrayRun,
  position: number,
): void {
  const pawn = moment.pawns[position];
  if (!pawn) return;
  const { crash, trick } = readTray(pawn);
  // Heights count from the ice, and the ice is everywhere on the paper.
  const y = pawn.y - ramp.floorAt(wayOf(pawn));
  const [long, wide] = [1.4 * pixelsPerMeter, 1.05 * pixelsPerMeter];
  paper.save();
  const ahead = crash ? 1.2 : 0;
  paper.translate(sheet.toX(pawn.x), sheet.toY(pawn.z - ahead, y));
  const around = (2 * Math.PI * trick) / trayRide.trick.steps;
  const turn = crash ? pawn.staggerSteps / 4 : around;
  paper.rotate(Math.atan2(pawn.facingX, -pawn.facingZ) + turn);
  paper.fillStyle = "#4c4656";
  paper.fillRect(-wide / 2, -long / 2, wide, long);
  paper.lineWidth = 4;
  paper.strokeStyle = flatBone;
  paper.strokeRect(-wide / 2, -long / 2, wide, long);
  paper.restore();
  const pawns = moment.pawns.map((one, index) =>
    index === position ? { ...one, y: Math.max(0, y) } : one,
  );
  drawFlatPawn(paper, sheet, { ...moment, pawns }, position, 0);
}
