import {
  type Crew,
  crosscut as rules,
  findTop,
  findTurn,
  readMallet,
  readSaw,
  type Saw,
} from "../../../shared/minigames/crosscut.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 1040;
const height = 620;
const pixelsPerMeter = 96;
const groundY = 500;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (_, up = 0) => groundY - up * pixelsPerMeter,
};

/** Baumsäge from the front, because the pumpkins go up. */
export function createFlatCrosscut(crews: readonly Crew[]): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { pawns } = moment;
      canvas.fillStyle = "#5c3c50";
      canvas.fillRect(0, 0, width, height);
      canvas.fillStyle = "#53505f";
      canvas.fillRect(0, groundY, width, height);
      canvas.strokeStyle = "#e8321e";
      canvas.lineWidth = 5;
      const finish = paper.toY(0, findTop(1));
      drawLine(canvas, 20, finish, width - 20, finish);
      crews.forEach((crew, team) => {
        const x = (team === 0 ? -1 : 1) * rules.stationX;
        const saw = readSaw(pawns, crew);
        drawStation(canvas, x, saw);
        const top = pawns[crew.top ?? -1];
        if (top) drawWedge(canvas, x, saw, readMallet(top).litSteps > 0);
      });
      // Shown on the ground they stand on. What is below 0 would be out.
      const shown = pawns.map((pawn, position) => {
        const crew = crews.find(({ top }) => top === position);
        if (!crew) return { ...pawn, y: 0.4, ride: undefined };
        const y = findTop(readSaw(pawns, crew).depth);
        return { ...pawn, y: y + 0.4, ride: undefined };
      });
      for (const position of pawns.keys()) {
        const view = { ...moment, pawns: shown };
        drawFlatPawn(canvas, paper, view, position, 0);
      }
    },
  };
}

function drawStation(
  canvas: CanvasRenderingContext2D,
  x: number,
  saw: Saw,
): void {
  const middle = paper.toX(x);
  const top = paper.toY(0, findTop(saw.depth));
  const size = rules.pumpkinHeight * pixelsPerMeter;
  canvas.strokeStyle = ink;
  canvas.lineWidth = 5;
  canvas.fillStyle = "#ee8230";
  canvas.beginPath();
  canvas.ellipse(middle, top + size / 2, 88, size / 2, 0, 0, Math.PI * 2);
  canvas.fill();
  canvas.stroke();
  const sawY = paper.toY(0, rules.sawY);
  const shift = saw.blade * 26;
  canvas.lineWidth = 12;
  canvas.strokeStyle = saw.jamSteps > 0 || saw.bend > 0.25 ? "#e8321e" : bone;
  drawLine(canvas, middle + shift - 124, sawY, middle + shift + 124, sawY);
  canvas.fillStyle = acid;
  // The handle of whoever has to pull next.
  const handleX = middle + shift + (findTurn(saw) === "LEFT" ? -124 : 124);
  canvas.fillRect(handleX - 8, sawY - 26, 16, 52);
  if (saw.jamSteps > 0) {
    const place = { x: middle, y: sawY - 40, size: 44, color: acid };
    writeFlat(canvas, "KLEMMT", place);
  }
}

/** What the third one hits, as soon as it is lit. */
function drawWedge(
  canvas: CanvasRenderingContext2D,
  x: number,
  { depth }: Saw,
  isLit: boolean,
): void {
  const [middle, top] = [paper.toX(x + 0.42), paper.toY(0, findTop(depth))];
  canvas.fillStyle = isLit ? acid : "#6d6a78";
  canvas.strokeStyle = ink;
  canvas.lineWidth = 4;
  canvas.beginPath();
  canvas.moveTo(middle - 18, top - 26);
  canvas.lineTo(middle + 18, top - 26);
  canvas.lineTo(middle, top + 30);
  canvas.closePath();
  canvas.fill();
  canvas.stroke();
  if (!isLit) return;
  const place = { x: middle, y: top + 74, size: 36, color: acid };
  writeFlat(canvas, "SCHLAG!", place);
}
