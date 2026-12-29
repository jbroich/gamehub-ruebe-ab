import { useEffect } from "react";
import type {
  ClientMessage,
  IntroView,
  PlayerView,
} from "../shared/messages.ts";
import { characterOf } from "./characters.ts";
import { padNames } from "./decisions.ts";
import { ReadyCheck } from "./minigames/frame/ReadyCheck.tsx";
import { nameOf } from "./news.ts";
import { padEffects, usedPadKinds } from "./pads.ts";
import { PadSign } from "./PadSign.tsx";
import type { BoardShow } from "./scene/board/board-show.ts";

/** Before the first round: what it is about, and what lies on the ground. */
export function Intro({
  intro,
  you,
  players,
  receivedAt,
  show,
  send,
}: {
  intro: IntroView;
  you: number;
  players: readonly PlayerView[];
  receivedAt: number;
  show: BoardShow | undefined;
  send: (message: ClientMessage) => void;
}) {
  // Behind it lies the whole map, and then the camera comes down to the gang.
  useEffect(() => {
    show?.openMap(true);
    return () => show?.openMap(false);
  }, [show]);
  return (
    <main className="intro">
      <h1>Darum geht’s</h1>
      <p className="goal">
        Wer am Ende die meisten <b>Reviere</b> hat, gewinnt. Eins kriegt jeder
        geschenkt.
      </p>
      <ol>
        <li>Würfeln.</li>
        <li>Einen Würfel nehmen.</li>
        <li>Loslatschen.</li>
        <li>Alle durch? Minispiel um Kohle.</li>
      </ol>
      <h2>Wo du landest</h2>
      <ul>
        {usedPadKinds.map((kind) => (
          <li key={kind}>
            <PadSign kind={kind} />
            <p>
              <b>{padNames[kind]}</b> {padEffects[kind]}
            </p>
          </li>
        ))}
      </ul>
      <ReadyCheck
        contest={intro}
        receivedAt={receivedAt}
        contenders={players.flatMap(({ figure }) =>
          figure === undefined
            ? []
            : [
                {
                  figure,
                  name: nameOf(players, figure),
                  character: characterOf(players, figure),
                },
              ],
        )}
        you={you}
        confirm={() => send({ type: "READY" })}
      />
    </main>
  );
}
