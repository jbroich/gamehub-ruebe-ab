import { useEffect, useMemo, useRef } from "react";
import type { ContestView } from "../../shared/contest.ts";
import {
  countGameSteps,
  waitForStart,
} from "../../shared/minigames/countdown.ts";
import {
  Belt,
  createShredderPawns,
  type ShredderDetails,
} from "../../shared/minigames/shredder.ts";
import type { Connection } from "../connection.ts";
import { Keys, listenToKeys } from "../keyboard.ts";
import { RoomMirror } from "../mirror.ts";
import { rideAlong } from "./ride.ts";
import { drawShredder, pictureSize } from "./shredder-picture.ts";

/** Longer than that, nobody has to be told that it started. */
const startSignalSteps = 25;

/**
 * Häcksler seen from above, to play it before its scene is finished. The scene
 * takes its place, see PLAN.md 1.4.
 */
export function ShredderPreview({
  contest,
  receivedAt,
  names,
  you,
  connection,
}: {
  contest: ContestView;
  /** When the view arrived, to count down from there. */
  receivedAt: number;
  /** By the number of the figure. */
  names: readonly string[];
  /** The figure of this player. If it does not take part, the player watches. */
  you: number;
  connection: Pick<Connection, "send" | "onSnapshot">;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ contest, receivedAt, names });
  const { seed, stopsAt = Infinity } = contest.details as ShredderDetails;
  const belt = useMemo(() => new Belt(seed), [seed]);
  const figureCount = contest.figures.length;
  const own = contest.figures.indexOf(you);
  const isWatching = own < 0;

  // Every view brings news, but none of them may start the game over.
  useEffect(() => {
    latest.current = { contest, receivedAt, names };
  });
  useEffect(() => {
    belt.stopsAt = stopsAt;
  }, [belt, stopsAt]);

  useEffect(() => {
    const paper = canvas.current?.getContext("2d");
    if (!paper) return;
    const mirror = new RoomMirror({
      own,
      move: waitForStart(belt.move),
      send: (message) => {
        if (!isWatching) connection.send(message);
      },
    });
    // Before the countdown, there is no room that could say where they are.
    const waiting = createShredderPawns(seed, figureCount);
    const keys = new Keys();
    const stopListening = listenToKeys(keys, window);
    const stopSnapshots = connection.onSnapshot((snapshot) =>
      mirror.receive(snapshot, performance.now()),
    );
    let frame = requestAnimationFrame(function drawFrame() {
      const now = performance.now();
      mirror.advance(now, () => keys.read());
      const { contest, receivedAt, names } = latest.current;
      const { pawns, ...moving } = findPicture(mirror, belt, own);
      drawShredder(paper, {
        ...moving,
        pawns: pawns.length > 0 ? pawns : waiting,
        own,
        figures: contest.figures,
        names: contest.figures.map((figure) => names[figure] ?? ""),
        announcement: announce(contest, mirror, now - receivedAt),
      });
      frame = requestAnimationFrame(drawFrame);
    });
    return () => {
      cancelAnimationFrame(frame);
      stopSnapshots();
      stopListening();
    };
  }, [connection, belt, seed, figureCount, own, isWatching]);

  return (
    <>
      {contest.phase === "EXPLAINING" && <Explanation />}
      {contest.phase === "RANKING" && (
        <Ranking ranking={contest.ranking ?? []} names={names} />
      )}
      <canvas
        ref={canvas}
        width={pictureSize.width}
        height={pictureSize.height}
        role="img"
        aria-label="Förderband"
        style={{ maxWidth: "100%", maxHeight: "70vh", justifySelf: "center" }}
      />
      {isWatching && (
        <p>Du schaust zu. Heute gibt es Salat, nur nicht aus dir.</p>
      )}
    </>
  );
}

function Explanation() {
  return (
    <>
      <p>
        <b>Renn gegen das Band, sonst gibt’s Salat.</b> Die Messer nehmen jeden,
        und das Band wird schneller. Wer als Letztes am Stück ist, gewinnt.
      </p>
      <ul className="gang">
        <li>
          <b>S oder ↓</b>
          <span>Rennen. Nur in diese Richtung lohnt es sich.</span>
        </li>
        <li>
          <b>A, D oder ←, →</b>
          <span>Ausweichen. Kisten tun das nämlich nicht.</span>
        </li>
        <li>
          <b>Leertaste</b>
          <span>
            Springen, drüber oder obendrauf. Dauerhüpfer landen im Salat.
          </span>
        </li>
        <li>
          <b>Umschalt oder J</b>
          <span>Schubsen, wohin du schaust. Entschuldigen geht später.</span>
        </li>
      </ul>
    </>
  );
}

function Ranking({
  ranking,
  names,
}: {
  ranking: readonly (readonly number[])[];
  names: readonly string[];
}) {
  return (
    <ol className="gang">
      {ranking.map((group, position) => {
        const placement = ranking.slice(0, position).flat().length + 1;
        return (
          <li key={position} className={placement === 1 ? "here" : ""}>
            <b>
              {placement}. {group.map((figure) => names[figure]).join(" und ")}
            </b>
            <span>{placement === 1 ? "Noch am Stück" : "Salat"}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Everything that moves. */
function findPicture(mirror: RoomMirror, belt: Belt, own: number) {
  const { visibleSteps } = mirror;
  const step = countGameSteps(visibleSteps.own);
  const seenStep = countGameSteps(visibleSteps.others);
  return {
    pawns: mirror
      .show()
      .map((pawn, position) =>
        position === own ? pawn : rideAlong(pawn, belt, seenStep, step),
      ),
    items: belt.itemsAt(step),
    distance: belt.distanceAt(step),
    speed: belt.speedAt(Math.ceil(step)),
  };
}

/** What has to be read at a glance. */
function announce(
  { phase, remainingMs }: ContestView,
  mirror: RoomMirror,
  elapsedMs: number,
): string {
  if (phase === "COUNTDOWN") {
    return String(Math.max(1, Math.ceil((remainingMs - elapsedMs) / 1000)));
  }
  const step = countGameSteps(mirror.visibleSteps.own);
  return phase === "PLAYING" && step < startSignalSteps ? "Los!" : "";
}
