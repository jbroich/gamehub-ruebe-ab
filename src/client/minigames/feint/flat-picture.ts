import { feint } from "../../../shared/minigames/feint.ts";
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
import { findAdvance } from "./choreography.ts";
import type { FeintWatch } from "./feint-watch.ts";
import { moveWords } from "./words.ts";

const [width, height] = [900, 700];
const pixelsPerMeter = 170;
const ropes = { left: 90, top: 150, right: width - 90, bottom: height - 90 };

const projection: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z, above = 0) => height / 2 + 30 + (z - above) * pixelsPerMeter,
};

/** The ring from above. Teeth and moves are on the cards next to it. */
export function createFlatFeint(watch: FeintWatch): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      drawRing(paper);
      const scene = watch.findScene(moment);
      const pawns = moment.pawns.map((pawn, position) => {
        const part = scene?.choreography.parts[position === 0 ? 0 : 1];
        const advance = part ? findAdvance(part, scene.seconds) : 0;
        const side = position === 0 ? -1 : 1;
        return { ...pawn, x: side * (feint.homeX - advance) };
      });
      for (const { at, target, loss, isBlocked } of scene?.choreography
        .impacts ?? []) {
        const age = (scene?.seconds ?? 0) - at;
        const x = projection.toX(pawns[target]?.x ?? 0);
        const reach = 90 + 30 * loss;
        const color = isBlocked ? "#2c93b8" : "#e5341c";
        if (age >= 0 && age < 0.25) drawBlast(paper, x, reach, color);
      }
      for (const position of pawns.keys()) {
        drawFlatPawn(paper, projection, { ...moment, pawns }, position, 0);
        const move = scene?.exchange.moves[position === 0 ? 0 : 1];
        if (!move) continue;
        const word = move === "NOTHING" ? "Zzz" : `${moveWords[move].name}!`;
        const x = projection.toX(pawns[position]?.x ?? 0);
        const y = projection.toY(0) + 160;
        writeFlat(paper, word, { x, y, size: 52, color: acid });
      }
    },
  };
}

function drawRing(paper: CanvasRenderingContext2D): void {
  paper.fillStyle = "#36606e";
  paper.fillRect(0, 0, width, height);
  const { left, top, right, bottom } = ropes;
  paper.fillStyle = "#c48a4a";
  paper.fillRect(left, top, right - left, bottom - top);
  paper.strokeStyle = "#7d5226";
  paper.lineWidth = 4;
  for (let y = top + 52; y < bottom; y += 52) {
    drawLine(paper, left, y, right, y);
  }
  paper.beginPath();
  paper.arc(width / 2, projection.toY(0), 150, 0, 2 * Math.PI);
  paper.strokeStyle = bone;
  paper.lineWidth = 9;
  paper.stroke();
  for (const [distance, color] of [
    [0, "#e5341c"],
    [16, bone],
  ] as const) {
    paper.strokeStyle = color;
    paper.lineWidth = 9;
    paper.strokeRect(
      left - distance,
      top - distance,
      right - left + 2 * distance,
      bottom - top + 2 * distance,
    );
  }
  paper.fillStyle = ink;
  for (const x of [left - 8, right + 8]) {
    for (const y of [top - 8, bottom + 8]) {
      paper.fillRect(x - 20, y - 20, 40, 40);
    }
  }
}

function drawBlast(
  paper: CanvasRenderingContext2D,
  x: number,
  reach: number,
  color: string,
): void {
  const tips = 9;
  paper.beginPath();
  for (let corner = 0; corner < 2 * tips; corner++) {
    const angle = (corner * Math.PI) / tips;
    const distance = corner % 2 ? reach * 0.6 : reach * 1.3;
    paper.lineTo(
      x + Math.cos(angle) * distance,
      projection.toY(0) + Math.sin(angle) * distance,
    );
  }
  paper.closePath();
  paper.fillStyle = color;
  paper.fill();
}
