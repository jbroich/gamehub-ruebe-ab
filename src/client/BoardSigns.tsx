import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import type {
  BoardEvent,
  BoardView,
  Choice,
  ItemKind,
} from "../shared/board.ts";
import { areaNames, type Area } from "../shared/map.ts";
import type { PlayerView } from "../shared/messages.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { askPlayer } from "./decisions.ts";
import { itemTexts } from "./items.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { StewHeadline } from "./StewHeadline.tsx";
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
  aimed,
  aimAt,
  choose,
}: {
  board: BoardView;
  players: PlayerView[];
  show: BoardShow;
  /** The position of the option that a click would choose. */
  aimed: number | undefined;
  aimAt: (option: number | undefined) => void;
  choose: (choice: Choice) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [bigNews, setBigNews] = useState<BoardEvent>();
  const { decision } = board;
  const options = decision ? askPlayer(decision, board, players).options : [];
  const marks = decision ? findMarks(decision, board) : [];
  const names = board.figures.map((_, figure) => nameOf(players, figure));
  useEffect(() => {
    if (!layer.current) return;
    const painter = new SignPainter(layer.current, show);
    show.onFrame = () => {
      painter.paint();
      setBigNews(findBigNews(show));
    };
    return () => {
      show.onFrame = undefined;
      painter.close();
    };
  }, [show]);

  /** Whose turn it is has to be clear at first sight. */
  const styleOfName = (figure: number) =>
    [
      "name",
      figure === board.you && "own",
      figure === board.turn?.figure && "turn",
    ]
      .filter(Boolean)
      .join(" ");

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
          className={styleOfName(figure)}
          data-name={figure}
          style={figureStyleOf(characterOf(players, figure))}
        >
          {name}
          <span />
        </p>
      ))}
      {marks.map(({ choice, option, pad }) => (
        <button
          key={`${option} ${pad}`}
          type="button"
          className={option === aimed ? "mark aimed" : "mark"}
          data-mark={pad}
          data-sound="own"
          tabIndex={-1}
          // Nothing that is hidden from screen readers may get the focus.
          onMouseDown={(event) => event.preventDefault()}
          onPointerEnter={() => aimAt(option)}
          onPointerLeave={() => aimAt(undefined)}
          onClick={() => choose(choice)}
        >
          <kbd>{option + 1}</kbd>
          {options[option]?.label}
        </button>
      ))}
      {Array.from({ length: mostPayments }, (_, index) => (
        <p key={index} className="payment" data-payment={index} />
      ))}
      {bigNews && (
        <Headline
          event={bigNews}
          names={names}
          players={players}
          you={board.you}
        />
      )}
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
function findBigNews({ running }: BoardShow): BoardEvent | undefined {
  return running.findLast(({ event }) => headlineTypes.has(event.type))?.event;
}

const headlineTypes: ReadonlySet<BoardEvent["type"]> = new Set([
  "TURN_STARTED",
  "DUEL_STARTED",
  "STEW_STARTED",
  "TEAMS_DRAWN",
  "STEW_LEFTOVERS",
  "MINIGAME_STARTED",
  "TRAPPED",
  "SWAPPED",
  "TOLL_PAID",
  "TURF_CLAIMED",
  "TURF_TAKEN_OVER",
  "TURF_TOO_EXPENSIVE",
  "DUEL_WON",
  "DUEL_DRAWN",
  "ITEM_BOUGHT",
  "THIRD_DIE_USED",
  "TURF_EXTENDED",
  "TURF_LOCKED",
  "CROWBAR_USED",
  "CART_RIDDEN",
  "GLUE_SPILLED",
  "GLUE_FELT",
  "TURF_BARRED",
] satisfies BoardEvent["type"][]);

function Headline({
  event,
  names,
  players,
  you,
}: {
  event: BoardEvent;
  names: readonly string[];
  players: readonly PlayerView[];
  you: number;
}) {
  switch (event.type) {
    case "TURN_STARTED": {
      const isOwn = event.figure === you;
      return (
        <p
          key={event.figure}
          className={isOwn ? "headline turn own" : "headline turn"}
          style={figureStyleOf(characterOf(players, event.figure))}
        >
          {isOwn ? "Du bist dran!" : names[event.figure]}
        </p>
      );
    }
    case "DUEL_STARTED":
      return (
        <p className="headline">
          {names[event.challenger]} gegen {names[event.opponent]}!
        </p>
      );
    case "STEW_STARTED":
    case "TEAMS_DRAWN":
      return <StewHeadline event={event} players={players} />;
    case "STEW_LEFTOVERS":
      return (
        <p className="headline item">
          <span>Eintopf ist alle!</span>
        </p>
      );
    case "MINIGAME_STARTED":
      return <p className="headline">Alle antreten!</p>;
    case "TRAPPED":
      return <p className="headline">Falle!</p>;
    case "SWAPPED":
      return (
        <p className="headline">
          {names[event.figure]} tauscht mit {names[event.other]}!
        </p>
      );
    case "TOLL_PAID":
      if (event.amount === 0) return null;
      return (
        <p className="headline item">
          <span>
            {event.amount} Wegzoll an{" "}
            {event.owner === you ? "dich" : names[event.owner]}
          </span>
        </p>
      );
    case "TURF_CLAIMED":
      return (
        <p className="headline item">
          <span>
            Neues Revier für{" "}
            {event.figure === you ? "dich" : names[event.figure]}!
          </span>
        </p>
      );
    case "TURF_TAKEN_OVER":
      return (
        <p className="headline">
          {event.previousOwner === you
            ? `${names[event.figure]} klaut dein Revier!`
            : `${names[event.figure]} klaut ein Revier von ${names[event.previousOwner]}!`}
        </p>
      );
    case "TURF_TOO_EXPENSIVE":
      return (
        <p className="headline item">
          <span>Zu teuer: {event.price} Kohle</span>
        </p>
      );
    case "DUEL_WON":
      return (
        <p className="headline item">
          <span>{names[event.winner]} gewinnt das Duell!</span>
        </p>
      );
    case "DUEL_DRAWN":
      return (
        <p className="headline item">
          <span>Unentschieden!</span>
        </p>
      );
    case "ITEM_BOUGHT":
      return <ItemHeadline item={event.item} />;
    case "THIRD_DIE_USED":
      return <ItemHeadline item="THIRD_DIE" />;
    case "TURF_EXTENDED":
      return (
        <p className="headline item">
          <span>Wachturm!</span>
        </p>
      );
    case "TURF_LOCKED":
      return <ItemHeadline item="PADLOCK" text="Abgesperrt!" />;
    case "TURF_BARRED":
      return <ItemHeadline item="PADLOCK" text="Schloss dran!" />;
    case "CROWBAR_USED":
      return (
        <ItemHeadline
          item="CROWBAR"
          text={event.hasBrokenLock ? "Schloss geknackt!" : "Brecheisen!"}
        />
      );
    case "CART_RIDDEN":
      return <ItemHeadline item="HAND_CART" />;
    case "GLUE_SPILLED":
      return (
        <ItemHeadline
          item="GLUE"
          text={`Kleister für ${names[event.other]}!`}
        />
      );
    case "GLUE_FELT":
      return <ItemHeadline item="GLUE" text="Klebt fest!" />;
    default:
      return null;
  }
}

/** Smaller than what hurts somebody, and with a picture of the item. */
function ItemHeadline({ item, text }: { item: ItemKind; text?: string }) {
  return (
    <p className="headline item">
      <ItemIcon item={item} />
      <span>{text ?? itemTexts[item].name}</span>
    </p>
  );
}
