import {
  type Chains,
  crateChain as rules,
  type GoodsKind,
} from "../../../shared/minigames/crate-chain.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import { findArrival, listGoods, listLoad } from "./shown-chains.ts";

const pixelsPerMeter = 70;
const left = -7.4;
const width = 15 * pixelsPerMeter;
const height = 8.6 * pixelsPerMeter;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => (x - left) * pixelsPerMeter,
  // Heights matter more than depth here, because everything flies.
  toY: (z, up = 0) => height * 0.62 + (z * 0.9 - up * 0.85) * pixelsPerMeter,
};

const colors: Readonly<Record<GoodsKind, string>> = {
  CRATE: "#c48a4a",
  MELON: "#4c7a28",
  FISH: "#8fb8c4",
};

/** Kistenkette from the side, with one row above the other. */
export function createFlatCrateChain(chains: Chains): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { own, pawns } = moment;
      canvas.fillStyle = "#4b7a86";
      canvas.fillRect(0, 0, width, height);
      const front = chains.findRow(0);
      for (const row of [1, 0] as const) {
        const team = row === front ? 0 : 1;
        const { y, z } = rules.rows[row];
        canvas.fillStyle = row === 0 ? "#3f6975" : "#8fa09a";
        const top = paper.toY(z - 0.8, y);
        canvas.fillRect(0, top, width, paper.toY(z + 0.8, y) - top);
        drawTruck(canvas, chains, team, listLoad(chains, team, moment));
        pawns.forEach((_, position) => {
          if (chains.findPlace(position).team !== team) return;
          drawFlatPawn(canvas, paper, moment, position, y);
        });
      }
      for (const { kind, place, holder } of listGoods(chains, moment, own)) {
        const pawn = holder === undefined ? undefined : pawns[holder];
        const x = pawn ? pawn.x + 0.5 * pawn.facingX : place.x;
        drawGoods(canvas, kind, paper.toX(x), paper.toY(place.z, place.y));
      }
      const arrival =
        own < 0 ? undefined : findArrival(chains, own, own, moment);
      const pawn = pawns[own];
      if (!arrival || !pawn) return;
      const y = pawn.y + rules.handHeight;
      const center = [paper.toX(pawn.x), paper.toY(pawn.z, y)] as const;
      const reach = 44 + 7 * Math.max(0, arrival.remaining);
      for (const [radius, color] of [
        [44, bone],
        [reach, acid],
      ] as const) {
        canvas.beginPath();
        canvas.arc(...center, radius, 0, 2 * Math.PI);
        canvas.lineWidth = 6;
        canvas.strokeStyle = color;
        canvas.stroke();
      }
    },
  };
}

function drawTruck(
  canvas: CanvasRenderingContext2D,
  chains: Chains,
  team: 0 | 1,
  load: readonly GoodsKind[],
): void {
  const { x, z } = chains.findEnd(team, chains.length);
  const bottom = paper.toY(z, rules.truckHeight - 0.2);
  const start = paper.toX(x - 0.6);
  canvas.fillStyle = team === 0 ? "#2c93b8" : "#c9402a";
  canvas.lineWidth = 5;
  canvas.strokeStyle = ink;
  canvas.fillRect(start, bottom, width - start, 40);
  canvas.strokeRect(start, bottom, width - start, 40);
  load.forEach((kind, index) => {
    const column = index % 5;
    const layer = Math.floor(index / 5);
    drawGoods(canvas, kind, start + 26 + column * 42, bottom - 22 - layer * 38);
  });
  writeFlat(canvas, `${load.length}/${chains.fullTruck}`, {
    x: start + 90,
    y: bottom + 32,
    size: 30,
    color: bone,
  });
}

function drawGoods(
  canvas: CanvasRenderingContext2D,
  kind: GoodsKind,
  x: number,
  y: number,
): void {
  canvas.beginPath();
  if (kind === "CRATE") canvas.rect(x - 19, y - 17, 38, 34);
  else if (kind === "MELON") canvas.arc(x, y, 19, 0, 2 * Math.PI);
  else {
    canvas.ellipse(x, y, 25, 11, 0, 0, 2 * Math.PI);
    canvas.moveTo(x - 20, y);
    canvas.lineTo(x - 36, y - 12);
    canvas.lineTo(x - 36, y + 12);
  }
  canvas.closePath();
  canvas.fillStyle = colors[kind];
  canvas.fill();
  canvas.lineWidth = 4;
  canvas.strokeStyle = ink;
  canvas.stroke();
}
