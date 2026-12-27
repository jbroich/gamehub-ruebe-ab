import { useCallback, useRef, type RefObject } from "react";
import type { Contender } from "../contender.ts";
import { figureStyleOf } from "../../characters.ts";
import type { Team } from "../minigame.ts";
import type { ScreenPlace } from "../../scene/minigame/minigame-camera.ts";

export type PlaceTag = (position: number, place?: ScreenPlace) => void;

/**
 * Names above the figures. They move in every frame, so the scene places them
 * without React.
 */
export function useNameTags(): {
  list: RefObject<HTMLUListElement | null>;
  placeTag: PlaceTag;
} {
  const list = useRef<HTMLUListElement>(null);
  const placeTag = useCallback<PlaceTag>((position, place) => {
    const tag = list.current?.children[position];
    if (!(tag instanceof HTMLElement)) return;
    tag.classList.toggle("placed", place !== undefined);
    if (!place) return;
    const x = (place.x * 100).toFixed(2);
    const y = (place.y * 100).toFixed(2);
    // The list is as large as the stage, so this needs no measuring.
    tag.style.transform = `translate(${x}cqw, ${y}cqh)`;
  }, []);
  return { list, placeTag };
}

export function NameTags({
  list,
  contenders,
  own,
  teams = [],
}: {
  list: RefObject<HTMLUListElement | null>;
  contenders: readonly Contender[];
  own: number;
  teams?: readonly Team[];
}) {
  // The cards already tell the names to whoever cannot see these.
  return (
    <ul ref={list} className="name-tags" aria-hidden="true">
      {contenders.map(({ figure, name, character }, position) => (
        <li
          key={figure}
          style={figureStyleOf(character)}
          className={position === own ? "own" : ""}
          data-team={teams.findIndex((team) =>
            team.positions.includes(position),
          )}
        >
          <b>
            <span>{position === own ? "Du" : name}</span>
          </b>
        </li>
      ))}
    </ul>
  );
}
