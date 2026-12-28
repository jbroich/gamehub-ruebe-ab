import type { ComponentType } from "react";
import type { Ending } from "../../../shared/minigames/onion-tears.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import type { OnionWatch } from "./onion-watch.ts";
import "./onion-tears.css";
import { writeMargin } from "./words.ts";

interface Props {
  readonly play: Play;
  readonly watch: OnionWatch;
}

/** The only key there is, and afterwards who was braver, and by how much. */
export function createOnionTearsOverlay(
  watch: OnionWatch,
): ComponentType<OverlayProps> {
  return function OnionTearsOverlay({ play, contenders }) {
    const isPlaying = useMoment(play, ({ phase }) => phase === "PLAYING");
    const isOver = useMoment(play, (moment) =>
      Boolean(watch.findSlice(moment).result),
    );
    if (!isPlaying) return null;
    return (
      <div className="onion-tears">
        {isOver ? (
          <Comparison
            play={play}
            watch={watch}
            names={contenders.map(({ name }, position) =>
              position === play.own ? "Du" : name,
            )}
          />
        ) : (
          play.own >= 0 && <Prompt play={play} watch={watch} />
        )}
      </div>
    );
  };
}

function Prompt({ play, watch }: Props) {
  const seat = play.own === 0 ? 0 : 1;
  const isShut = useMoment(play, (moment) => watch.isShut(seat, moment));
  return (
    <p className={isShut ? "prompt shut" : "prompt"}>
      {isShut ? (
        "Augen sind zu"
      ) : (
        <>
          <kbd>Leertaste</kbd> Augen zu
        </>
      )}
    </p>
  );
}

const classNames: Readonly<Record<Ending, string>> = {
  LATE: "late",
  COWARD: "coward",
  BRAVE: "brave",
};

/** Both moments next to each other, in the order of the cards. */
function Comparison({
  play,
  watch,
  names,
}: Props & { names: readonly string[] }) {
  const number = useMoment(play, (moment) => watch.findSlice(moment).number);
  const slice = watch.details.log[number];
  if (!slice) return null;
  return (
    <ol className="comparison" key={number}>
      {([0, 1] as const).map((position) => {
        const ending = slice.endings[position];
        const hasTear = ending !== "BRAVE" && !slice.isPractice;
        return (
          <li key={position} className={classNames[ending]}>
            <span>{names[position]}</span>
            <b>{writeMargin(slice, position)}</b>
            <span>
              {ending === "BRAVE" ? "trocken" : hasTear ? "Träne" : "nur Übung"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
