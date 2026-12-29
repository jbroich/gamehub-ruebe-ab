import { useEffect, useId, useRef } from "react";
import type { BoardView, Choice, Decision } from "../shared/board.ts";
import type { PlayerView } from "../shared/messages.ts";
import { useLastSeconds } from "./Countdown.tsx";
import { askPlayer } from "./decisions.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { PadSign } from "./PadSign.tsx";
import type { BoardShow } from "./scene/board/board-show.ts";
import { useClock } from "./sound/use-sounds.ts";

/** So long somebody has to stay on an option to see whom it is about. */
const dwellMs = 300;

/**
 * Asks for a decision, by mouse or with the number in front of an option. Needs
 * a new `key` for every decision.
 */
export function DecisionPanel({
  decision,
  board,
  players,
  receivedAt,
  show,
  aimed,
  aimAt,
  choose,
}: {
  decision: Decision & { remainingMs: number };
  board: BoardView;
  players: PlayerView[];
  receivedAt: number;
  show: BoardShow | undefined;
  /** The position of the option that a click would choose. */
  aimed: number | undefined;
  aimAt: (option: number | undefined) => void;
  choose: (choice: Choice) => void;
}) {
  const { title, options, warning } = askPlayer(decision, board, players);
  const titleId = useId();
  useClock(decision.remainingMs, receivedAt);
  const panel = useRef<HTMLElement>(null);
  // Not the first option, or a key that was meant for something else picks it.
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  const isAboutSomeone = ["SWAP", "DUEL", "GLUE"].includes(decision.kind);
  const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Lets the player see whom an option is about. */
  const pointAt = (choice?: Choice, option?: number) => {
    aimAt(option);
    if (!isAboutSomeone) return;
    // The camera must not follow everything the mouse only passes.
    clearTimeout(dwell.current);
    dwell.current = setTimeout(
      () => show?.pointAt(typeof choice === "number" ? choice : undefined),
      dwellMs,
    );
  };
  useEffect(() => () => clearTimeout(dwell.current), []);
  const secondsLeft = useLastSeconds(decision.remainingMs, receivedAt);

  const chooseByNumber = useRef<(number: number) => void>(undefined);
  useEffect(() => {
    chooseByNumber.current = (number) => {
      const option = options[number - 1];
      if (option) choose(option.choice);
    };
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      // The position counts, because digits need the shift key in France.
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
      if (digit) chooseByNumber.current?.(Number(digit));
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);

  return (
    <section
      ref={panel}
      className="panel decision"
      data-sound="own"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        {secondsLeft !== undefined && (
          <p className="seconds" role="timer">
            {secondsLeft}
          </p>
        )}
      </header>
      <ol className="options">
        {options.map(({ choice, label, detail, item, pads }, position) => (
          <li key={position}>
            <button
              type="button"
              className={position === aimed ? "aimed" : undefined}
              onClick={() => choose(choice)}
              onPointerEnter={() => pointAt(choice, position)}
              onPointerLeave={() => pointAt()}
              onFocus={() => pointAt(choice, position)}
              onBlur={() => pointAt()}
            >
              <kbd>{position + 1}</kbd>
              {item && <ItemIcon item={item} />}
              {pads?.map((kind) => (
                <PadSign key={kind} kind={kind} />
              ))}
              {label}
              {detail && <small>{detail}</small>}
            </button>
          </li>
        ))}
      </ol>
      {secondsLeft !== undefined && <p>{warning}</p>}
    </section>
  );
}
