import { useEffect } from "react";
import type { ContestView } from "../../../shared/contest.ts";
import { Countdown } from "../../Countdown.tsx";
import type { Contender } from "../contender.ts";

const readyKeys: readonly string[] = ["Enter", "Space"];

/** Everybody says when they have read enough, and sees who is still at it. */
export function ReadyCheck({
  contest: { unready = [], remainingMs },
  receivedAt,
  contenders,
  you,
  confirm,
}: {
  contest: Pick<ContestView, "unready" | "remainingMs">;
  receivedAt: number;
  contenders: readonly Contender[];
  you: number;
  confirm: () => void;
}) {
  const isAsked = unready.includes(you);
  useEffect(() => {
    if (!isAsked) return;
    const listen = (event: KeyboardEvent) => {
      if (event.repeat || !readyKeys.includes(event.code)) return;
      // The focus may be on a button that this key would press as well.
      event.preventDefault();
      confirm();
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, [isAsked, confirm]);

  const names = contenders
    .filter(({ figure }) => unready.includes(figure))
    .map(({ name }) => name);
  const readers = new Intl.ListFormat("de").format(names);
  return (
    <div className="ready-check">
      {isAsked && (
        <button type="button" data-sound="own" onClick={confirm}>
          <kbd>Enter</kbd> Bereit!
        </button>
      )}
      {!isAsked && names.length > 0 && (
        <p role="status">
          {readers} {names.length > 1 ? "lesen" : "liest"} noch.
        </p>
      )}
      <div className="starts-in">
        <span>{names.length > 0 ? "Spätestens in" : "Los geht’s in"}</span>
        <Countdown
          remainingMs={remainingMs}
          receivedAt={receivedAt}
          className="seconds"
        />
      </div>
    </div>
  );
}
