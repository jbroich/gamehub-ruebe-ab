import { feelsGag, type GagKind } from "../../../shared/gags.ts";
import { type GagDrop, gagRain } from "../../../shared/minigames/gag-rain.ts";
import { bodyRadius, hasFallen } from "../../../shared/movement.ts";
import {
  findDrawnPicture,
  flatAcid,
  flatBone,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  writeFlat,
} from "./flat-picture.ts";

const colors: Readonly<Record<GagKind, string>> = {
  GLOVE: "#e5341c",
  BUCKET: "#8fa3a8",
  BEANS: "#a8e04a",
  CHILI: "#ff6a1a",
  MANURE: "#8a5f35",
};
const words: Readonly<Record<GagKind, string>> = {
  GLOVE: "Handschuh",
  BUCKET: "Eimer",
  BEANS: "Bohnen",
  CHILI: "Chili",
  MANURE: "Dünger",
};

/** Shows gags on top of the picture of a game, seen from above. */
export function drawGagsOnTop(
  picture: FlatPicture,
  readDrops: () => readonly GagDrop[],
): FlatPicture {
  return {
    width: picture.width,
    height: picture.height,
    draw(paper, moment) {
      picture.draw(paper, moment);
      paper.save();
      drawDrops(paper, readDrops(), moment);
      drawEffects(paper, moment);
      paper.restore();
    },
  };
}

function drawDrops(
  paper: CanvasRenderingContext2D,
  drops: readonly GagDrop[],
  { step, pawns }: FlatMoment,
): void {
  const drawn = findDrawnPicture(paper);
  if (!drawn) return;
  const { toX, toY, pixelsPerMeter } = drawn.projection;
  for (const { id, kind, x, z, landsAt, leavesAt, takenAt } of drops) {
    const isGone =
      takenAt !== undefined ||
      step >= leavesAt ||
      pawns.some(({ gag }) => gag?.id === id);
    if (isGone) continue;
    const left = Math.max(0, landsAt - step) / gagRain.fallSteps;
    const radius = 0.4 * pixelsPerMeter;
    fillCircle(paper, toX(x), toY(z), radius * (1.3 - left), "#0008");
    const y = toY(z) - left * 4 * pixelsPerMeter;
    fillCircle(paper, toX(x), y, radius + 5, flatAcid);
    fillCircle(paper, toX(x), y, radius, colors[kind]);
    if (left > 0) continue;
    const place = { x: toX(x), y: y - radius - 10 };
    writeFlat(paper, words[kind], { ...place, size: 22, color: flatAcid });
  }
}

function drawEffects(
  paper: CanvasRenderingContext2D,
  { pawns }: FlatMoment,
): void {
  const drawn = findDrawnPicture(paper);
  if (!drawn) return;
  const radius = bodyRadius * drawn.projection.pixelsPerMeter;
  for (const [position, pawn] of pawns.entries()) {
    const figure = drawn.figures.get(position);
    if (!figure || !pawn.gag || hasFallen(pawn)) continue;
    const { kind, stepsLeft } = pawn.gag;
    const { x, y } = figure;
    if (stepsLeft === undefined) {
      fillCircle(paper, x + radius * 0.9, y, radius * 0.5 + 4, flatInk);
      fillCircle(paper, x + radius * 0.9, y, radius * 0.5, colors[kind]);
    } else if (feelsGag(pawn, "BUCKET")) {
      fillCircle(paper, x, y, radius * 0.85, flatInk);
      fillCircle(paper, x, y, radius * 0.75, colors.BUCKET);
      writeFlat(paper, "?", { x, y: y + 12, size: 34, color: flatBone });
    } else {
      paper.beginPath();
      const reach = kind === "BEANS" || kind === "MANURE" ? 1.8 : 1.3;
      paper.arc(x, y, radius * reach, 0, 2 * Math.PI);
      paper.lineWidth = 9;
      paper.strokeStyle = colors[kind];
      paper.stroke();
    }
  }
}

function fillCircle(
  paper: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  paper.beginPath();
  paper.arc(x, y, Math.max(0, radius), 0, 2 * Math.PI);
  paper.fillStyle = color;
  paper.fill();
}
