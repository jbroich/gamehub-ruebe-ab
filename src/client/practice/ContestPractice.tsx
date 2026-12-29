import { minigames } from "../../server/minigames/list.ts";
import type { ContestView } from "../../shared/contest.ts";
import { HostContext } from "../host/HostContext.ts";
import type { Contender } from "../minigames/contender.ts";
import { Readers } from "../minigames/frame/LessonPanel.tsx";
import { CalmTime, useKey } from "./parts.tsx";
import { PracticeGame } from "./PracticeGame.tsx";

/**
 * Lets somebody play the game that is explained right now, at the same place and
 * in the same team, while the others get ready for the real one.
 */
export function ContestPractice({
  contest,
  receivedAt,
  contenders,
  you,
  confirm,
  leave,
}: {
  /** The real one. Nothing but its game and its figures leads to the practice. */
  contest: ContestView;
  receivedAt: number;
  contenders: readonly Contender[];
  you: number;
  /** For the real one */
  confirm: () => void;
  /** Back to the explanation */
  leave: () => void;
}) {
  const { unready = [], practicing } = contest;
  const isAsked = unready.includes(you);
  useKey("Enter", confirm, isAsked);
  useKey("Escape", leave);
  const game = minigames.find(({ id }) => id === contest.game);
  if (!game) return null;
  return (
    // Kresse has said everything about it during the explanation.
    <HostContext value={undefined}>
      <PracticeGame
        game={game}
        contenders={contenders}
        own={you}
        isOrderFixed
        explains="NONE"
        // Nobody has to wait for somebody who is not there.
        onAbandoned={leave}
      >
        <Readers
          contenders={contenders}
          unready={unready}
          practicing={practicing}
        />
        <CalmTime
          remainingMs={contest.remainingMs}
          receivedAt={receivedAt}
          before="Echt wird’s spätestens in"
        />
        {isAsked ? (
          <button type="button" data-sound="own" onClick={confirm}>
            <kbd>Enter</kbd> Bereit!
          </button>
        ) : (
          <p role="status">Du bist bereit. Üb, bis es losgeht.</p>
        )}
        <button type="button" className="quiet" onClick={leave}>
          <kbd>Esc</kbd> Zur Erklärung
        </button>
        {game.hasSecretTeams && (
          <p>Die Rolle ist neu gelost. Über die echte sagt sie nichts.</p>
        )}
      </PracticeGame>
    </HostContext>
  );
}
