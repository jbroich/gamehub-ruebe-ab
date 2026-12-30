import { findFrame } from "../touch/visible-area.ts";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type AwardKind,
  type BoardView,
  countTurfs,
  rules,
  type ShowEvent,
  type ShowView,
} from "../../shared/board.ts";
import type { ClientMessage, PlayerView } from "../../shared/messages.ts";
import { characterNameOf, characterOf, figureStyleOf } from "../characters.ts";
import { HostOnBoard } from "../host/HostOnBoard.tsx";
import type { Remark } from "../host/script.ts";
import { countAs } from "../items.ts";
import {
  closingMs,
  openingMs,
  type Shutter,
} from "../minigames/frame/lesson.ts";
import "../minigames/frame/lesson.css";
import { ShutterDoor } from "../minigames/frame/ShutterDoor.tsx";
import { nameOf } from "../news.ts";
import type { ShowScene } from "../scene/show/show-scene.ts";
import { choose } from "../sound/effects/house.ts";
import { pageSound } from "../sound/page-sound.ts";
import { FlatGang } from "./FlatGang.tsx";
import { TurfIcon } from "./TurfIcon.tsx";
import "./show.css";
import { ShowReader } from "./show-reader.ts";
import { ShowStage } from "./ShowStage.tsx";
import { writeHeadline } from "./show-texts.ts";
import { type ActorMoment, beats, type StageMoment } from "./stage-moment.ts";
import { listStandings } from "./standing.ts";
import { useShowSound } from "./use-show-sound.ts";
import { useStage } from "./use-stage.ts";

/** If the final page is wider, nothing next to it could be recognized. */
const mostCovered = 0.7;
/** Nobody waits longer than this for the scene. Until then, a shutter is shut. */
const longestWaitMs = 2500;

/**
 * Everything after the last round: Kresse, the gang on their turfs, the awards,
 * the winner, and the page that stays in the end.
 */
export function EndShow({
  board,
  players,
  receivedAt,
  remark,
  isHostQuiet,
  send,
  children,
}: {
  /** Without a show, it is over. */
  board: BoardView;
  players: readonly PlayerView[];
  receivedAt: number;
  /** What Kresse says about this step. */
  remark: Remark | undefined;
  /** Whether nobody wants to hear her. What she says still has to be read. */
  isHostQuiet: boolean;
  send: (message: ClientMessage) => void;
  /** The final page, once there is one. The stage makes room for it. */
  children?: ReactNode;
}) {
  const [reader] = useState(() => new ShowReader(board, receivedAt));
  useEffect(
    () => reader.follow(board, receivedAt),
    [reader, board, receivedAt],
  );
  const [{ characters, boughtCounts }] = useState(() => ({
    characters: board.figures.map((_, figure) => characterOf(players, figure)),
    boughtCounts: board.figures.map((_, figure) =>
      countTurfs(board.turfs, figure),
    ),
  }));
  const mostTurfs = Math.max(...boughtCounts);
  const cast = useMemo(() => characters.map(characterNameOf), [characters]);
  const hear = useShowSound(reader, cast, board.show === undefined);
  const sheet = useRef<HTMLDivElement>(null);
  const moment = useStage(reader, mostTurfs + rules.awardCount, sheet, hear);
  const [scene, setScene] = useState<ShowScene>();
  const [isFlat, setIsFlat] = useState(false);
  const hasOpened = useWait(scene !== undefined || isFlat);
  const { show } = board;
  const page = useRef<HTMLDivElement>(null);
  useRoomFor(page, reader, show === undefined);
  const isBeginning =
    moment.step.type === "SHOW_STARTED" && moment.share < beats.start.opensAt;
  const shutter = useShutter(hasOpened && !isBeginning);
  const host = (place: "SHOW" | "ENDING") => (
    <HostOnBoard
      remark={remark}
      scene={scene}
      place={place}
      isQuiet={isHostQuiet}
    />
  );
  return (
    <div
      ref={sheet}
      className="end-show"
      data-step={show?.step.type ?? "FINISHED"}
      data-crowd={board.figures.length > 4 ? "large" : "small"}
      role={show && "main"}
    >
      {!isFlat && (
        <ShowStage
          options={{
            characters,
            boughtCounts,
            mostGifts: rules.awardCount,
            readMoment: () => reader.read(),
          }}
          onReady={setScene}
          onTrouble={() => {
            setScene(undefined);
            setIsFlat(true);
          }}
        />
      )}
      {!scene && <FlatGang moment={moment} characters={characters} />}
      {show && (
        <>
          <Darkness moment={moment} />
          <Cards board={board} players={players} moment={moment} />
        </>
      )}
      <ShutterDoor shutter={shutter} title="Feierabend!" />
      {show && (
        <Sign step={show.step} board={board} players={players}>
          {host("SHOW")}
        </Sign>
      )}
      {show && (
        <GoOn show={show} you={board.you} players={players} send={send} />
      )}
      {!show && (
        <div ref={page} className="ending">
          {children}
        </div>
      )}
      {!show && host("ENDING")}
    </div>
  );
}

/** Keeps the gang out from behind the final page, if there is room next to it. */
function useRoomFor(
  page: RefObject<HTMLDivElement | null>,
  reader: ShowReader,
  isOver: boolean,
): void {
  useEffect(() => {
    const element = page.current?.firstElementChild;
    if (!isOver || !element) return;
    const measure = () => {
      const { right } = element.getBoundingClientRect();
      const frame = findFrame();
      const share = (right - frame.left) / frame.width;
      reader.makeRoom(share < mostCovered ? share : 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(document.documentElement);
    observer.observe(element);
    return () => observer.disconnect();
  }, [page, reader, isOver]);
}

/** Whether it is there, or has taken too long. */
function useWait(isThere: boolean): boolean {
  const [isTooLate, setIsTooLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsTooLate(true), longestWaitMs);
    return () => clearTimeout(timer);
  }, []);
  return isThere || isTooLate;
}

/** Comes down in front of the board, and goes up once the stage is ready. */
function useShutter(isStageReady: boolean): Shutter {
  const [shutter, setShutter] = useState<Shutter>("CLOSING");
  useEffect(() => {
    if (shutter === "CLOSING") {
      const timer = setTimeout(() => setShutter("CLOSED"), closingMs);
      return () => clearTimeout(timer);
    }
    if (shutter === "CLOSED" && isStageReady) setShutter("OPENING");
    if (shutter === "OPENING") {
      const timer = setTimeout(() => setShutter("OPEN"), openingMs);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [shutter, isStageReady]);
  return shutter;
}

/** What this is about, in the only place where there is something to read. */
function Sign({
  step,
  board,
  players,
  children,
}: {
  step: ShowEvent;
  board: BoardView;
  players: readonly PlayerView[];
  /** Kresse, with what she says. */
  children: ReactNode;
}) {
  const isOver = step.type === "WINNER_REVEALED";
  const { title, note, figure } = writeHeadline(
    step,
    players,
    isOver ? listStandings(board) : [],
  );
  const isAboutNothingNew = step.type === "AWARD_COUNTED";
  const style = {
    "--length": title.length,
    ...(figure !== undefined && figureStyleOf(characterOf(players, figure))),
  } as CSSProperties;
  return (
    <header className="show-sign">
      {children}
      {/* The same title stays, everything else hits the wall once more. */}
      <div
        key={isAboutNothingNew ? "AWARD_ANNOUNCED" : JSON.stringify(step)}
        role="status"
        className={figure === undefined ? "" : "named"}
        style={style}
      >
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </div>
    </header>
  );
}

/** A plate below everybody, with their name and what is to be known of them. */
function Cards({
  board,
  players,
  moment,
}: {
  board: BoardView;
  players: readonly PlayerView[];
  moment: StageMoment;
}) {
  const { step, actors } = moment;
  // Who reads it out begins on the left as well.
  const order = [...actors.keys()].sort(
    (one, other) => (actors[one]?.slot ?? 0) - (actors[other]?.slot ?? 0),
  );
  const { show: { counts = [] } = {} } = board;
  const most = Math.max(1, ...counts);
  return (
    <ol className="show-cards" aria-label="Wer wie viele Reviere hat">
      {order.map((figure) => {
        const actor = actors[figure];
        if (!actor) return null;
        const isOwn = figure === board.you;
        const isUnknown = moment.isDark && actor.placement === undefined;
        const classes = [
          isOwn && "own",
          actor.hasStopped && "stopped",
          actor.count !== undefined && "racing",
          actor.placement !== undefined && "placed",
          actor.placement === 1 && "first",
          isUnknown && "unknown",
        ];
        const style = {
          ...figureStyleOf(characterOf(players, figure)),
          "--x": `var(--x${figure})`,
          "--y": `var(--y${figure})`,
          "--progress": (actor.count ?? 0) / most,
        } as CSSProperties;
        return (
          <li
            key={figure}
            className={classes.filter(Boolean).join(" ")}
            style={style}
          >
            {"award" in step && actor.count !== undefined && (
              <CountUp award={step.award} count={actor.count} />
            )}
            <b>
              {nameOf(players, figure)}
              {isOwn && <span className="for-ears"> (du)</span>}
            </b>
            {actor.count === undefined && (
              <Holdings
                actor={actor}
                cash={board.figures[figure]?.cash ?? 0}
                isUnknown={isUnknown}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function CountUp({ award, count }: { award: AwardKind; count: number }) {
  const [amount, ...unit] = countAs(award, count).split(" ");
  return (
    <strong className="race">
      <i />
      <span>{amount}</span>
      <small>{unit.join(" ")}</small>
    </strong>
  );
}

function Holdings({
  actor: { boughtCount, giftCount, placement },
  cash,
  isUnknown,
}: {
  actor: ActorMoment;
  cash: number;
  isUnknown: boolean;
}) {
  const turfCount = boughtCount + giftCount;
  if (isUnknown) return <p aria-label="Noch offen">?</p>;
  return (
    <p>
      {placement !== undefined && <em>{placement}.</em>}
      <span key={turfCount} className="turfs">
        <TurfIcon />
        {turfCount}
        <span className="for-ears"> Reviere</span>
      </span>
      {placement !== undefined && (
        <span className="cash">
          {cash}
          <small> Kohle</small>
        </span>
      )}
    </p>
  );
}

/** How large the light on a single figure is, in meters. */
const spot = { halfWidth: 1.1, halfHeight: 1.4, middle: 0.75 };
/** Kresse is never in the dark. */
const hostLight =
  "radial-gradient(7.5em 7em at 6em 5em, transparent 99%, black)";

/** Only whoever matters stands in the light, and it has a hard edge. */
function Darkness({ moment: { isDark, actors } }: { moment: StageMoment }) {
  const holes = actors.flatMap(({ isLit }, figure) => {
    if (!isLit) return [];
    const x = `calc(50% + (var(--x${figure}) - var(--shot-x)) * var(--meter))`;
    // It also has to reach down to the lowest crate.
    const y = `calc(50% - (var(--y${figure}) / 2 + ${spot.middle} - var(--shot-y)) * var(--meter))`;
    const width = `calc(${spot.halfWidth} * var(--meter))`;
    const height = `calc((var(--y${figure}) / 2 + ${spot.halfHeight}) * var(--meter))`;
    return [
      `radial-gradient(${width} ${height} at ${x} ${y}, transparent 99%, black)`,
    ];
  });
  return (
    <div
      className={isDark ? "darkness on" : "darkness"}
      style={{
        maskImage: [hostLight, ...holes].join(", "),
        maskComposite: "intersect",
      }}
      aria-hidden="true"
    />
  );
}

/** Whoever has seen enough says so. Once everybody has, it goes on. */
function GoOn({
  show: { step, unready },
  you,
  players,
  send,
}: {
  show: ShowView;
  you: number;
  players: readonly PlayerView[];
  send: (message: ClientMessage) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const current = JSON.stringify(step);
  useEffect(() => {
    setIsOpen(false);
    const timer = setTimeout(() => setIsOpen(true), rules.leastShowMs);
    return () => clearTimeout(timer);
  }, [current]);
  const isAsked = unready.includes(you);
  const confirm = () => {
    pageSound.mixer.play(choose);
    send({ type: "READY" });
  };
  const latest = useRef(confirm);
  useEffect(() => {
    latest.current = confirm;
  });
  const isWaiting = isOpen && isAsked;
  useEffect(() => {
    if (!isWaiting) return;
    const listen = (event: KeyboardEvent) => {
      if (event.repeat || event.code !== "Enter") return;
      event.preventDefault();
      latest.current();
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, [isWaiting]);
  if (!isOpen) return null;
  const names = unready.map((figure) => nameOf(players, figure));
  return (
    <div className="show-next">
      {isAsked ? (
        <button type="button" data-sound="own" onClick={confirm}>
          <kbd>Enter</kbd> Weiter
        </button>
      ) : (
        names.length > 0 && (
          <p>Warten auf {new Intl.ListFormat("de").format(names)}</p>
        )
      )}
    </div>
  );
}
