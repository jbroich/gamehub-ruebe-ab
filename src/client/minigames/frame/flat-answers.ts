import {
  type AnswerKind,
  answerLooks,
  arrowCorners,
  bounceArrow,
  findContact,
  poseAnswer,
} from "../answer-looks.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import { flatInk, type Projection } from "./flat-picture.ts";

interface Answer {
  readonly kind: AnswerKind;
  readonly x: number;
  readonly y: number;
  readonly isOwn: boolean;
  readonly startedAt: number;
}

/** Compared to a meter, because the flat picture is seen from further away. */
const size = 1.5;
const ownSize = 1.3;

/**
 * The same answers as in the scene, on paper. Knows where the figures are from
 * whoever has drawn them.
 */
export class FlatAnswers {
  #answers: readonly Answer[] = [];

  /** Has to be called for every frame, once everything else is on the paper. */
  draw(
    paper: CanvasRenderingContext2D,
    projection: Projection,
    shown: {
      readonly happenings: readonly Happening[];
      readonly target: ScenePlace | undefined;
      readonly own: number;
      readonly ownColor: string;
      /** Where a figure is on the paper. */
      readonly findFigure: (
        position: number,
      ) => { readonly x: number; readonly y: number } | undefined;
    },
    now: number,
  ): void {
    const { happenings, target, own, ownColor, findFigure } = shown;
    const { pixelsPerMeter } = projection;
    const findBlow = (position?: number, by?: number) => {
      const figure = position === undefined ? undefined : findFigure(position);
      const shover = by === undefined ? undefined : findFigure(by);
      if (!figure || !shover) return figure;
      const toMeters = ({ x, y }: { x: number; y: number }) => ({
        x: x / pixelsPerMeter,
        z: y / pixelsPerMeter,
      });
      const { x, z } = findContact(toMeters(figure), toMeters(shover));
      return { x: x * pixelsPerMeter, y: z * pixelsPerMeter };
    };
    const fresh = happenings.flatMap(({ kind, position, by, at }) => {
      const place = at
        ? { x: projection.toX(at[0]), y: projection.toY(at[2], at[1]) }
        : findBlow(position, by);
      if (!place) return [];
      const isOwn = position === own;
      return [{ kind, x: place.x, y: place.y, isOwn, startedAt: now }];
    });
    const isVisible = ({ kind, startedAt }: Answer) =>
      now - startedAt < answerLooks[kind].seconds * 1000;
    this.#answers = [...this.#answers, ...fresh].filter(isVisible);
    for (const { kind, x, y, isOwn, startedAt } of this.#answers) {
      const { layers, seconds } = answerLooks[kind];
      const share = (now - startedAt) / 1000 / seconds;
      const { scale, rise, turn } = poseAnswer(kind, share);
      const growth = scale * size * (isOwn ? ownSize : 1) * pixelsPerMeter;
      paper.save();
      paper.translate(x, y - rise * pixelsPerMeter);
      paper.rotate(-turn);
      layers.forEach(({ corners, color }, layer) =>
        paint(paper, corners, growth, color, layer === 0),
      );
      paper.restore();
    }
    if (!target) return;
    const [x, height, z] = target;
    paper.save();
    paper.translate(
      projection.toX(x),
      projection.toY(z, height) -
        (0.3 + bounceArrow(now / 1000)) * pixelsPerMeter,
    );
    paint(paper, arrowCorners, 1.1 * pixelsPerMeter, ownColor, true);
    paper.restore();
  }
}

function paint(
  paper: CanvasRenderingContext2D,
  corners: readonly (readonly [x: number, y: number])[],
  scale: number,
  color: string,
  hasEdge: boolean,
): void {
  paper.beginPath();
  // On paper, y points down.
  for (const [x, y] of corners) paper.lineTo(x * scale, -y * scale);
  paper.closePath();
  if (hasEdge) {
    paper.lineJoin = "round";
    paper.lineWidth = 8;
    paper.strokeStyle = flatInk;
    paper.stroke();
  }
  paper.fillStyle = color;
  paper.fill();
}
