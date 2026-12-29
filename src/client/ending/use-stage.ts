import { useEffect, useRef, useState, type RefObject } from "react";
import {
  findFeet,
  findShot,
  layOutStage,
  placeInLine,
  type StageLayout,
} from "./stage-layout.ts";
import type { ShowReader } from "./show-reader.ts";
import type { StageMoment } from "./stage-moment.ts";

/**
 * Follows the show. What moves all the time goes straight into the style of
 * `sheet`, in meters: `--x0` and `--y0` are the feet of figure 0, and `--shot-x`,
 * `--shot-y` and `--meter` say what is to be seen of the stage.
 * @param mostTurfs See `layOutStage`.
 * @param hear Is called for every frame.
 * @returns everything else. Only changes if there is something new to read.
 */
export function useStage(
  reader: ShowReader,
  mostTurfs: number,
  sheet: RefObject<HTMLElement | null>,
  hear: (moment: StageMoment) => void,
): StageMoment {
  const [moment, setMoment] = useState(() => reader.read());
  const latest = useRef({ mostTurfs, hear });
  useEffect(() => {
    latest.current = { mostTurfs, hear };
  });
  useEffect(() => {
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let described = "";
    const show = (): void => {
      reader.isCalm = reducedMotion.matches;
      const now = reader.read();
      const element = sheet.current;
      if (element) {
        const { clientWidth, clientHeight } = element;
        const aspect = clientWidth / Math.max(1, clientHeight);
        const { mostTurfs } = latest.current;
        const layout = layOutStage(now.actors.length, mostTurfs, aspect);
        placeEverything(element, now, layout, aspect);
      }
      latest.current.hear(now);
      const description = describe(now);
      if (description === described) return;
      described = description;
      setMoment(now);
    };
    show();
    let frame = requestAnimationFrame(function next() {
      frame = requestAnimationFrame(next);
      show();
    });
    return () => cancelAnimationFrame(frame);
  }, [reader, sheet]);
  return moment;
}

function placeEverything(
  { style, clientHeight }: HTMLElement,
  moment: StageMoment,
  layout: StageLayout,
  aspect: number,
): void {
  const { actors } = moment;
  const put = (name: string, value: number) =>
    style.setProperty(name, value.toFixed(3));
  actors.forEach((actor, figure) => {
    put(`--x${figure}`, placeInLine(actor.slot, actors.length, layout));
    put(`--y${figure}`, findFeet(actor, layout));
  });
  const shot = findShot(moment, layout, aspect);
  put("--shot-x", shot.x);
  put("--shot-y", shot.y);
  put("--spacing", layout.spacing);
  put("--crate", layout.crateHeight);
  style.setProperty("--meter", `${(clientHeight / shot.height).toFixed(2)}px`);
}

/** Without everything that glides. */
function describe({ step, actors, isDark, flight }: StageMoment): string {
  const parts = actors.map(
    ({ boughtCount, giftCount, mood, isLit, count, hasStopped, placement }) => [
      boughtCount,
      giftCount,
      mood,
      isLit,
      count,
      hasStopped,
      placement,
    ],
  );
  return JSON.stringify([step, parts, isDark, flight !== undefined]);
}
