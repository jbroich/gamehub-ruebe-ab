import { useEffect, useRef } from "react";
import type { Contender } from "../contender.ts";
import { colorOf } from "../../characters.ts";
import { FlatAnswers } from "./flat-answers.ts";
import { findDrawnPicture, type FlatMoment } from "./flat-picture.ts";
import type { Places } from "./places.ts";
import type { Play } from "./play.ts";

/** The view from above, for whoever cannot see the scene. */
export function FlatView({
  play,
  contenders,
  places,
}: {
  play: Play;
  contenders: readonly Contender[];
  places: Places;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(contenders);
  useEffect(() => {
    latest.current = contenders;
  });
  const { flatPicture } = play.round;
  useEffect(() => {
    const paper = canvas.current?.getContext("2d");
    if (!paper) return;
    const answers = new FlatAnswers();
    const sheet = paper.canvas;
    /** From the paper to the picture, which is the window or a television. */
    const findPlace = (x: number, y: number) => {
      const { left, top, width, height } = sheet.getBoundingClientRect();
      const picture =
        sheet.parentElement?.getBoundingClientRect() ?? new DOMRect();
      // On a phone, the picture does not fill the whole paper.
      const scale = Math.min(width / sheet.width, height / sheet.height);
      return {
        x:
          (left - picture.left + width / 2 + (x - sheet.width / 2) * scale) /
          picture.width,
        y:
          (top - picture.top + height / 2 + (y - sheet.height / 2) * scale) /
          picture.height,
      };
    };
    return play.subscribe(() => {
      const { moment, own } = play;
      const contenders = latest.current;
      const { teams } = play.round;
      const shown: FlatMoment = { ...moment, contenders, own, teams };
      flatPicture.draw(paper, shown);
      const drawn = findDrawnPicture(paper);
      if (!drawn) return;
      const { projection, figures } = drawn;
      const { happenings, target, now } = play.feedback;
      const findFigure = (position: number) => figures.get(position);
      const ownColor = colorOf(contenders[own]?.character ?? 0);
      const answered = { happenings, target, own, ownColor, findFigure };
      answers.draw(paper, projection, answered, now);
      for (const [position, { x, y }] of figures) {
        const head = y - 0.5 * projection.pixelsPerMeter;
        places.putHead(position, findPlace(x, head));
      }
      places.find = ([x, height, z]) =>
        findPlace(projection.toX(x), projection.toY(z, height));
    });
  }, [play, flatPicture, places]);
  return (
    <canvas
      ref={canvas}
      className="flat-view"
      width={flatPicture.width}
      height={flatPicture.height}
      aria-hidden="true"
    />
  );
}
