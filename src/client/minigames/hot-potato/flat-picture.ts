import {
  findGlow,
  type PotatoYard,
} from "../../../shared/minigames/hot-potato.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";
import { countBeats, findPotatoPlace } from "./flight.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.55;
/** So long, the mash lies around, in steps. */
const mashSteps = 90;
const glows = ["#9a6a3a", "#c9742a", "#ef7d1a", "#ffb02a", "#fff0a8"];

/** From earth to embers, by how hot it is. */
export function findGlowColor(glow: number): string {
  const last = glows.length - 1;
  return glows[Math.min(last, Math.floor(glow * last + 0.001))] ?? "";
}

/** Heiße Knolle seen from above. */
export function createFlatHotPotato(yard: PotatoYard): FlatPicture {
  const { halfWidth, halfDepth, obstacles } = yard.plan;
  const pixelsPerMeter = 440 / (halfWidth + 0.4);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.5 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };

  function fillBall(
    canvas: CanvasRenderingContext2D,
    [x, y]: readonly [number, number],
    radius: number,
    color: string,
  ): void {
    canvas.beginPath();
    canvas.arc(x, y, radius, 0, 2 * Math.PI);
    canvas.fillStyle = color;
    canvas.fill();
  }

  function drawYard(canvas: CanvasRenderingContext2D, step: number): void {
    canvas.fillStyle = "#4a3324";
    canvas.fillRect(0, 0, width, height);
    const [left, top] = [paper.toX(-halfWidth), paper.toY(-halfDepth)];
    const [wide, deep] = [
      2 * halfWidth * pixelsPerMeter,
      2 * halfDepth * depthScale * pixelsPerMeter,
    ];
    canvas.fillStyle = "#a5764a";
    canvas.fillRect(left, top, wide, deep);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 6;
    canvas.strokeRect(left, top, wide, deep);
    obstacles.forEach((one, index) => {
      const [x, y] = [
        paper.toX(one.x - one.halfWidth),
        paper.toY(one.z - one.halfDepth, one.height),
      ];
      const across = 2 * one.halfWidth * pixelsPerMeter;
      const down =
        (2 * one.halfDepth * depthScale + one.height * heightScale) *
        pixelsPerMeter;
      const isFire = index === 0;
      canvas.fillStyle = isFire ? "#5a4a44" : "#d9bd86";
      canvas.fillRect(x, y, across, down);
      canvas.lineWidth = 4;
      canvas.strokeRect(x, y, across, down);
      if (!isFire) return;
      const flicker = 1 + 0.12 * Math.sin(step * 0.6);
      const place = [paper.toX(one.x), y + down * 0.4] as const;
      fillBall(canvas, place, across * 0.36 * flicker, "#ef7d1a");
      fillBall(canvas, place, across * 0.2 * flicker, acid);
    });
  }

  function drawMash(canvas: CanvasRenderingContext2D, step: number): void {
    for (const { burst } of yard.details.potatoes) {
      const age = burst ? step - burst.step : -1;
      const place = burst && mashPlaces.get(burst.step);
      if (!place || age < 0 || age > mashSteps) continue;
      const [x, y] = [paper.toX(place.x), paper.toY(place.z)];
      const reach = pixelsPerMeter * Math.min(1, age / 5);
      for (let blob = 0; blob < 9; blob++) {
        const angle = (blob / 9) * 2 * Math.PI;
        const far = reach * (0.7 + 0.5 * (blob % 3));
        const spot = [
          x + Math.cos(angle) * far,
          y + Math.sin(angle) * far * depthScale,
        ] as const;
        fillBall(canvas, spot, 10 + 5 * (blob % 3), "#f2d978");
      }
      fillBall(canvas, [x, y], reach * 0.6, "#f2d978");
    }
  }
  /** Where somebody was when it burst, because they fly up from there. */
  const mashPlaces = new Map<number, { x: number; z: number }>();

  function rememberBursts(pawns: readonly Pawn[], step: number): void {
    for (const { burst } of yard.details.potatoes) {
      if (!burst || burst.step > step || mashPlaces.has(burst.step)) continue;
      const pawn = pawns[burst.position];
      if (pawn) mashPlaces.set(burst.step, { x: pawn.x, z: pawn.z });
    }
  }

  function drawPotatoes(
    canvas: CanvasRenderingContext2D,
    pawns: readonly Pawn[],
    step: number,
  ): void {
    for (const potato of yard.details.potatoes) {
      const place = findPotatoPlace(potato, step);
      if (place.kind === "GONE") continue;
      const to = pawns[place.kind === "HELD" ? place.by : place.to];
      const from = place.kind === "FLYING" ? pawns[place.from ?? -1] : to;
      const share = place.kind === "FLYING" ? place.share : 1;
      if (!to) continue;
      const { x, z, y } = from ?? { x: 0, z: 0, y: 0 };
      const arc = 4 * share * (1 - share) * (from ? 0.7 : 3.4);
      const glow = findGlow(potato, step);
      const beat = 0.5 + 0.5 * Math.sin(countBeats(potato, step) * 2 * Math.PI);
      const center = [
        paper.toX(x + (to.x - x) * share),
        paper.toY(z + (to.z - z) * share, y + (to.y - y) * share + 1.5 + arc),
      ] as const;
      const size = pixelsPerMeter * (0.34 + 0.12 * glow + 0.06 * beat * glow);
      fillBall(canvas, center, size * (1.25 + 0.5 * glow * beat), "#ff9a1f66");
      fillBall(canvas, center, size + 4, ink);
      fillBall(canvas, center, size, findGlowColor(glow));
      const shine = [center[0] - size / 3, center[1] - size / 3] as const;
      fillBall(canvas, shine, size / 5, bone);
    }
  }

  return {
    width,
    height,
    draw(canvas, moment) {
      const { seenStep, pawns } = moment;
      rememberBursts(pawns, seenStep);
      drawYard(canvas, seenStep);
      drawMash(canvas, seenStep);
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
      drawPotatoes(canvas, pawns, seenStep);
    },
  };
}
