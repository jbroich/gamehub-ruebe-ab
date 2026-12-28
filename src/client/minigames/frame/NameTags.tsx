import { useCallback, useRef, type RefObject } from "react";
import type { Contender } from "../contender.ts";
import { figureStyleOf } from "../../characters.ts";
import type { ScreenPlace } from "../../scene/minigame/minigame-camera.ts";
import type { Places } from "./places.ts";
import { teamStyleOf } from "./teams.ts";
import type { Play } from "./play.ts";
import { useMoment } from "./use-play.ts";

export type PlaceTag = (position: number, place?: ScreenPlace) => void;

/**
 * Names above the figures. They move in every frame, so the scene places them
 * without React.
 */
export function useNameTags(places: Places): {
  list: RefObject<HTMLUListElement | null>;
  placeTag: PlaceTag;
} {
  const list = useRef<HTMLUListElement>(null);
  const placeTag = useCallback<PlaceTag>(
    (position, place) => {
      const tag = list.current?.children[position];
      if (!(tag instanceof HTMLElement)) return;
      tag.classList.toggle("placed", place !== undefined);
      if (!place) return;
      places.putHead(position, place);
      const x = (place.x * 100).toFixed(2);
      const y = (place.y * 100).toFixed(2);
      // The list is as large as the stage, so this needs no measuring.
      tag.style.transform = `translate(${x}cqw, ${y}cqh)`;
    },
    [places],
  );
  return { list, placeTag };
}

export function NameTags({
  list,
  contenders,
  play,
  ownLabel = "Du",
}: {
  list: RefObject<HTMLUListElement | null>;
  contenders: readonly Contender[];
  play: Play;
  /** Instead of the name of the own figure. */
  ownLabel?: string;
}) {
  const { own, round } = play;
  const { teams = [] } = round;
  const teamOf = (position: number) =>
    teams.findIndex(({ positions }) => positions.includes(position));
  // The cards already tell the names to whoever cannot see these.
  return (
    <ul ref={list} className="name-tags" aria-hidden="true">
      {contenders.map(({ figure, name, character }, position) => (
        <li
          key={figure}
          style={{
            ...figureStyleOf(character),
            ...teamStyleOf(teamOf(position)),
          }}
          className={position === own ? "own" : ""}
          data-team={teamOf(position)}
        >
          {round.describeTag && <TagNote play={play} position={position} />}
          <b>
            <span>{position === own ? ownLabel : name}</span>
          </b>
        </li>
      ))}
    </ul>
  );
}

/** What a game has to say about somebody, right above the name. */
function TagNote({ play, position }: { play: Play; position: number }) {
  const text = useMoment(
    play,
    (moment) => play.round.describeTag?.(position, moment) ?? "",
  );
  // A new element starts its movement from the beginning.
  return text ? <em key={text}>{text}</em> : null;
}
