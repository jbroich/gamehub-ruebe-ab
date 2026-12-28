import {
  type Canal,
  type Hazard,
  smugglerBoat,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";

const pixelsPerMeter = 62;
const depthScale = 0.78;
const visibleWay = 18;
/** So much of it lies behind the own boat. */
const behind = 5.5;
const margin = 1;

const width = visibleWay * pixelsPerMeter;
const height = toY(smugglerBoat.halfDepth + margin);

function toY(z: number, above = 0): number {
  const ground = (z + smugglerBoat.halfDepth + margin) * depthScale;
  return (ground - above * 0.7) * pixelsPerMeter;
}

const paints = ["#d8b25a", "#5d5478"] as const;

/** Schmugglerboot seen from above. */
export function createFlatSmugglerBoat(canal: Canal): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, own, step } = moment;
      const { crews } = canal.details;
      const boats = crews.map(([lead = -1]) => pawns[lead]);
      const team = crews.findIndex((crew) => crew.includes(own));
      const first = Math.max(...pawns.map(({ x }) => x));
      const left = (boats[team]?.x ?? first - 2) - behind;
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => (x - left) * pixelsPerMeter,
        toY,
      };
      drawWater(paper, sheet, left);
      for (const boat of boats) if (boat) drawTrail(paper, sheet, boat);
      drawGate(paper, sheet, canal.readLock(pawns));
      boats.forEach((boat, number) => {
        if (!boat) return;
        const { oars, pulls } = canal.readBoat(pawns, number);
        drawBoat(paper, sheet, boat, paints[number] ?? flatBone);
        drawOars(paper, sheet, boat, oars, pulls);
      });
      for (const hazard of canal.hazardsAt(step)) {
        if (hazard.x > left - 5 && hazard.x < left + visibleWay + 5) {
          drawHazard(paper, sheet, hazard);
        }
      }
      for (const position of pawns.keys()) {
        drawFlatPawn(paper, sheet, moment, position, 0);
      }
    },
  };
}

function drawWater(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  left: number,
): void {
  const { halfDepth, length } = smugglerBoat;
  paper.fillStyle = "#566e6e";
  paper.fillRect(0, 0, width, height);
  paper.fillStyle = "#1c4a61";
  const [back, front] = [toY(-halfDepth), toY(halfDepth)];
  paper.fillRect(0, back, width, front - back);
  paper.strokeStyle = "#3a7f98";
  paper.lineWidth = 4;
  for (let x = Math.ceil(left); x < left + visibleWay; x++) {
    const y = toY(((x * 37) % 97) / 10 - 4.8);
    drawLine(paper, toX(x), y, toX(x + 0.7), y);
  }
  paper.strokeStyle = flatAcid;
  paper.lineWidth = 12;
  drawLine(paper, toX(length), back, toX(length), front);
}

/** Where the water comes along behind a boat. */
function drawTrail(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { x, z, velocityX }: Pawn,
): void {
  if (velocityX < 1) return;
  const { to, halfWidth } = smugglerBoat.wake;
  paper.strokeStyle = "#6fa9b8";
  paper.lineWidth = 5;
  for (let behind = 2.4; behind < to; behind += 1.5) {
    const tip = [toX(x - behind), toY(z)] as const;
    for (const side of [-1, 1]) {
      const end = toY(z + side * halfWidth);
      drawLine(paper, ...tip, toX(x - behind - 0.7), end);
    }
  }
}

/** Both leaves turn away from the boats while it opens. */
function drawGate(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  share: number,
): void {
  const { halfDepth, lock } = smugglerBoat;
  const angle = (share * Math.PI) / 2;
  paper.strokeStyle = share < 1 ? "#cf9450" : "#8a6238";
  paper.lineWidth = 14;
  for (const side of [-1, 1]) {
    const x = lock.x + halfDepth * Math.sin(angle);
    const z = side * halfDepth * (1 - Math.cos(angle));
    drawLine(paper, toX(lock.x), toY(side * halfDepth), toX(x), toY(z));
  }
}

/** Lets `draw` work as if the boat looked to the right. */
function drawTurned(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { x, z, facingX, facingZ }: Pawn,
  draw: () => void,
): void {
  paper.save();
  paper.translate(toX(x), toY(z));
  paper.scale(1, depthScale);
  paper.rotate(Math.atan2(facingZ, facingX));
  draw();
  paper.restore();
}

function drawBoat(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  boat: Pawn,
  color: string,
): void {
  drawTurned(paper, sheet, boat, () => {
    paper.beginPath();
    const [long, wide] = [1.85 * pixelsPerMeter, 0.75 * pixelsPerMeter];
    paper.moveTo(long, 0);
    paper.quadraticCurveTo(long * 0.4, wide * 1.4, -long, wide * 0.6);
    paper.lineTo(-long, -wide * 0.6);
    paper.quadraticCurveTo(long * 0.4, -wide * 1.4, long, 0);
    paper.fillStyle = color;
    paper.fill();
    paper.lineWidth = 5;
    paper.strokeStyle = flatInk;
    paper.stroke();
  });
}

function drawOars(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  boat: Pawn,
  oars: readonly [number, number],
  pulls: readonly [boolean, boolean],
): void {
  drawTurned(paper, sheet, boat, () => {
    oars.forEach((oar, index) => {
      const side = index === 0 ? -1 : 1;
      const from = (index === 0 ? 0.42 : -0.43) * pixelsPerMeter;
      const edge = side * 0.6 * pixelsPerMeter;
      const reach = 1.5 * pixelsPerMeter;
      paper.lineWidth = pulls[index] ? 14 : 8;
      paper.strokeStyle = pulls[index] ? flatBone : "#c48a4a";
      drawLine(
        paper,
        from,
        edge,
        from - Math.sin(oar * 0.9) * reach,
        edge + side * Math.cos(oar * 0.9) * reach,
      );
    });
  });
}

function drawHazard(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { kind, x, z, halfWidth, halfDepth }: Hazard,
): void {
  paper.lineWidth = 5;
  paper.strokeStyle = flatInk;
  if (kind === "BUOY") {
    paper.beginPath();
    paper.arc(toX(x), toY(z), halfWidth * pixelsPerMeter, 0, 2 * Math.PI);
    paper.fillStyle = "#c9402a";
    paper.fill();
    paper.stroke();
    return;
  }
  const [left, right] = [toX(x - halfWidth), toX(x + halfWidth)];
  const [back, front] = [toY(z - halfDepth), toY(z + halfDepth)];
  paper.beginPath();
  paper.moveTo(left, (back + front) / 2);
  paper.lineTo(left + pixelsPerMeter, back);
  paper.lineTo(right, back);
  paper.lineTo(right, front);
  paper.lineTo(left + pixelsPerMeter, front);
  paper.closePath();
  paper.fillStyle = "#7a2f26";
  paper.fill();
  paper.stroke();
}
