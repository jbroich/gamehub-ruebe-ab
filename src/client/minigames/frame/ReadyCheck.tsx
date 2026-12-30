import { useLayoutEffect } from "react";
import type { ContestView } from "../../../shared/contest.ts";
import { Countdown } from "../../Countdown.tsx";
import type { Contender } from "../contender.ts";

const readyKeys: readonly string[] = ["Enter", "Space"];

/** Lets a player try the game out before it counts. */
export interface PracticeOffer {
  readonly state: "OPEN" | "LOADING" | "BROKEN";
  readonly accept: () => void;
}

const offerNotes: Record<PracticeOffer["state"], string | undefined> = {
  OPEN: undefined,
  LOADING: "Moment, die Bots ziehen sich um …",
  BROKEN: "Üben klappt gerade nicht. Versuch es noch mal.",
};

/** Everybody says when they have read enough, and sees who is still at it. */
export function ReadyCheck({
  contest: { unready = [], practicing = [], remainingMs },
  receivedAt,
  contenders,
  you,
  confirm,
  offer,
}: {
  contest: Pick<ContestView, "unready" | "remainingMs" | "practicing">;
  receivedAt: number;
  contenders: readonly Contender[];
  you: number;
  confirm: () => void;
  /** Missing if the game cannot be tried out before. */
  offer?: PracticeOffer | undefined;
}) {
  const isAsked = unready.includes(you);
  // Before anybody can see the button, so that no key comes too early for it.
  useLayoutEffect(() => {
    if (!isAsked) return;
    const listen = (event: KeyboardEvent) => {
      if (event.repeat || !readyKeys.includes(event.code)) return;
      // Whoever has walked to another button with the keyboard wants that one.
      if ((event.target as Element).closest?.("[data-other]")) return;
      // The focus may be on a button that this key would press as well.
      event.preventDefault();
      confirm();
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, [isAsked, confirm]);

  const isIn =
    offer !== undefined && contenders.some((one) => one.figure === you);
  const note = offer && offerNotes[offer.state];
  return (
    <div className="ready-check">
      {isAsked && (
        <button type="button" data-sound="own" onClick={confirm}>
          <kbd>Enter</kbd> Bereit!
        </button>
      )}
      {isIn && (
        <button
          type="button"
          className="quiet"
          data-other=""
          disabled={offer.state === "LOADING"}
          onClick={offer.accept}
        >
          {isAsked ? "Erst üben" : "Solange üben"}
        </button>
      )}
      {note && <p role="status">{note}</p>}
      {!isAsked && unready.length > 0 && (
        <p role="status">{describeWait(contenders, unready, practicing)}</p>
      )}
      <div className="starts-in">
        <span>{unready.length > 0 ? "Spätestens in" : "Los geht’s in"}</span>
        <Countdown
          remainingMs={remainingMs}
          receivedAt={receivedAt}
          className="seconds"
        />
      </div>
    </div>
  );
}

/** Whom everybody waits for, and what they still do. */
export function describeWait(
  contenders: readonly Contender[],
  unready: readonly number[],
  practicing: readonly number[],
): string {
  const describe = (isPracticing: boolean, one: string, many: string) => {
    const names = contenders
      .filter(({ figure }) => unready.includes(figure))
      .filter(({ figure }) => practicing.includes(figure) === isPracticing)
      .map(({ name }) => name);
    if (names.length === 0) return [];
    const list = new Intl.ListFormat("de").format(names);
    return [`${list} ${names.length > 1 ? many : one} noch.`];
  };
  return [
    ...describe(false, "liest", "lesen"),
    ...describe(true, "übt", "üben"),
  ].join(" ");
}
