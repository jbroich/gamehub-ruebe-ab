import { useEffect, useRef } from "react";
import type { Contender } from "../contender.ts";
import type { FlatMoment } from "./flat-picture.ts";
import type { Play } from "./play.ts";

/** The view from above, for whoever cannot see the scene. */
export function FlatView({
  play,
  contenders,
}: {
  play: Play;
  contenders: readonly Contender[];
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
    return play.subscribe(() => {
      const { moment, own } = play;
      const contenders = latest.current;
      const shown: FlatMoment = { ...moment, contenders, own };
      flatPicture.draw(paper, shown);
    });
  }, [play, flatPicture]);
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
