import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import type { BoardView, Choice } from "../shared/board.ts";
import { gang } from "../shared/gang.ts";
import { areaNames, type Area } from "../shared/map.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import { askPlayer } from "./decisions.ts";
import { nameOf } from "./news.ts";
import type { BoardShow } from "./scene/board/board-show.ts";
import { findMarks } from "./scene/board/marks.ts";
import { SignPainter } from "./scene/board/sign-painter.ts";

/** Angles for every pixel the mouse moves */
const turnPerPixel = { sideways: 0.0035, upwards: 0.0025 };

/** The canal is no area of its own for anybody who looks at the map. */
const areas = (Object.keys(areaNames) as Area[]).filter(
  (area) => area !== "CANAL",
);
/** On payday, all six get something at once. */
const mostPayments = 12;

/**
 * Names, prices and options right where they belong in the scene. For eyes only:
 * the panels say the same to everyone who cannot see them.
 */
export function BoardSigns({
  board,
  players,
  show,
  choose,
}: {
  board: BoardView;
  players: PlayerView[];
  show: BoardShow;
  choose: (choice: Choice) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [headline, setHeadline] = useState<string>();
  const { decision } = board;
  const options = decision ? askPlayer(decision, board, players).options : [];
  const marks = decision ? findMarks(decision, board) : [];
  const names = board.figures.map((_, figure) => nameOf(players, figure));

  const latestNames = useRef(names);
  useEffect(() => {
    latestNames.current = names;
  });
  useEffect(() => {
    if (!layer.current) return;
    const painter = new SignPainter(layer.current, show);
    show.onFrame = () => {
      painter.paint();
      setHeadline(findHeadline(show, latestNames.current));
    };
    return () => {
      show.onFrame = undefined;
      painter.close();
    };
  }, [show]);

  return (
    <div
      ref={layer}
      className="signs"
      aria-hidden="true"
      {...useDrag(show, layer)}
    >
      {areas.map((area) => (
        <p key={area} className="area" data-area={area}>
          {areaNames[area]}
        </p>
      ))}
      {names.map((name, figure) => (
        <p
          key={figure}
          className={figure === board.you ? "name own" : "name"}
          data-name={figure}
          data-figure={gang[characterOf(players, figure)]?.id}
        >
          {name}
          <span />
        </p>
      ))}
      {marks.map(({ choice, option, pad }) => (
        <button
          key={`${option} ${pad}`}
          type="button"
          className="mark"
          data-mark={pad}
          tabIndex={-1}
          // Nothing that is hidden from screen readers may get the focus.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(choice)}
        >
          <kbd>{option + 1}</kbd>
          {options[option]?.label}
        </button>
      ))}
      {Array.from({ length: mostPayments }, (_, index) => (
        <p key={index} className="payment" data-payment={index} />
      ))}
      {headline && <p className="headline">{headline}</p>}
    </div>
  );
}

function useDrag(show: BoardShow, layer: RefObject<HTMLElement | null>) {
  const last = useRef<{ x: number; y: number }>(undefined);
  const stop = () => {
    last.current = undefined;
  };
  return {
    onPointerDown(event: PointerEvent) {
      // A press on an option is no attempt to look around.
      if (event.target !== layer.current) return;
      last.current = { x: event.clientX, y: event.clientY };
      layer.current?.setPointerCapture(event.pointerId);
    },
    onPointerMove({ clientX, clientY }: PointerEvent) {
      if (!last.current) return;
      const { x, y } = last.current;
      show.turnBy(
        (x - clientX) * turnPerPixel.sideways,
        (y - clientY) * turnPerPixel.upwards,
      );
      last.current = { x: clientX, y: clientY };
    },
    onPointerUp: stop,
    onPointerCancel: stop,
  };
}

/** What is so important that it has to stand across the picture. */
function findHeadline(
  { running }: BoardShow,
  names: readonly string[],
): string | undefined {
  for (const { event } of running) {
    switch (event.type) {
      case "DUEL_STARTED":
        return `${names[event.challenger]} gegen ${names[event.opponent]}!`;
      case "MINIGAME_STARTED":
        return "Alle antreten!";
      case "TRAPPED":
        return "Falle!";
      case "SWAPPED":
        return "Platztausch!";
    }
  }
  return undefined;
}
