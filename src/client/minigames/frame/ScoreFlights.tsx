import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { figureStyleOf } from "../../characters.ts";
import type { ScreenPlace } from "../../scene/minigame/minigame-camera.ts";
import type { Contender } from "../contender.ts";
import { poseWord } from "./feedback.ts";
import { poseFlight } from "./flights.ts";
import type { Places } from "./places.ts";
import type { Play } from "./play.ts";
import { writeDifference } from "./scores.ts";
import { useMoment } from "./use-play.ts";

/** Higher up, everybody reads what is new. As a share of the picture. */
const belowNews = 0.17;

/**
 * Everything that flies up: points on their way into a card, and what a
 * happening has to say. They move in every frame, so nobody waits for React.
 */
export function ScoreFlights({
  play,
  places,
  contenders,
}: {
  play: Play;
  places: Places;
  contenders: readonly Contender[];
}) {
  const layer = useRef<HTMLDivElement>(null);
  const { feedback } = play;
  // The numbers are read below, this only says when there are others.
  useMoment(play, () => feedback.flights.all.map(({ id }) => id).join());
  useMoment(play, () => feedback.words.map(({ id }) => id).join());
  useLayoutEffect(() => move(layer, play, places));
  useEffect(
    () => play.subscribe(() => move(layer, play, places)),
    [play, places],
  );
  const styleOf = (position: number) =>
    figureStyleOf(contenders[position]?.character ?? 0);
  // Whoever cannot see them hears the cards, which say the same.
  return (
    <div ref={layer} className="score-flights" aria-hidden="true">
      {feedback.flights.all.map(({ id, isOwn, isGain, position }) => (
        <b
          key={`points ${id}`}
          data-flight={id}
          className={classOf({ own: isOwn, loss: !isGain })}
          style={styleOf(position)}
        />
      ))}
      {feedback.words.map(({ id, text, kind, isOwn }) => (
        <em
          key={`word ${id}`}
          data-word={id}
          data-kind={kind}
          className={classOf({ own: isOwn })}
        >
          {text}
        </em>
      ))}
    </div>
  );
}

function classOf(names: Record<string, boolean>): string {
  return Object.keys(names)
    .filter((name) => names[name])
    .join(" ");
}

function move(
  { current: layer }: RefObject<HTMLDivElement | null>,
  { feedback }: Play,
  places: Places,
): void {
  if (!layer) return;
  const { now } = feedback;
  for (const flight of feedback.flights.all) {
    const element = findElement(layer, `[data-flight="${flight.id}"]`);
    if (!element) continue;
    const score = feedback.shownScoreOf(flight.side);
    const text = writeDifference(flight.difference, score?.text);
    if (element.textContent !== text) element.textContent = text;
    const goal = findCard(layer, flight.side);
    const head = places.headOf(flight.position);
    // Above the name, so that both can be read.
    const start = head
      ? {
          x: head.x,
          y: Math.max(belowNews, head.y - (flight.isOwn ? 0.085 : 0.05)),
        }
      : aboveCard(goal ?? { x: 0.5, y: 0.95 });
    const pose = poseFlight(flight, now);
    if (!goal) {
      // An example has no cards, so the number just goes up and away.
      place(element, start, { ...pose, opacity: pose.opacity - pose.way });
      continue;
    }
    const x = start.x + (goal.x - start.x) * pose.way;
    const y = start.y + (goal.y - start.y) * pose.way;
    place(element, { x, y }, pose);
  }
  for (const { id, position, at, startedAt } of feedback.words) {
    const element = findElement(layer, `[data-word="${id}"]`);
    if (!element) continue;
    const start =
      (at && places.find(at)) ??
      (position === undefined ? undefined : places.headOf(position));
    if (!start) {
      element.style.opacity = "0";
      continue;
    }
    const y = start.y - (at ? 0 : 0.05);
    place(
      element,
      { x: start.x, y },
      { ...poseWord(now - startedAt), turn: -3 },
    );
  }
}

function findElement(
  layer: HTMLElement,
  selector: string,
): HTMLElement | undefined {
  return layer.querySelector<HTMLElement>(selector) ?? undefined;
}

/** The middle of the number on a card, if there is one. */
function findCard(layer: HTMLElement, side: number): ScreenPlace | undefined {
  const card = layer.parentElement?.querySelector(
    `[data-score-side="${side}"] .score`,
  );
  if (!card) return undefined;
  const frame = layer.getBoundingClientRect();
  const { left, top, width, height } = card.getBoundingClientRect();
  return {
    x: (left + width / 2 - frame.left) / frame.width,
    y: (top + height / 2 - frame.top) / frame.height,
  };
}

/** For games whose flat picture does not show who is where. */
function aboveCard({ x, y }: ScreenPlace): ScreenPlace {
  return { x, y: y > 0.5 ? y - 0.16 : y + 0.16 };
}

function place(
  element: HTMLElement,
  { x, y }: ScreenPlace,
  {
    rise,
    scale,
    turn,
    opacity,
  }: { rise: number; scale: number; turn: number; opacity: number },
): void {
  // The layer is as large as the stage, and the size of the letters is an em.
  const across = (x * 100).toFixed(2);
  const down = (y * 100).toFixed(2);
  element.style.transform =
    `translate(${across}cqw, ${down}cqh) translate(-50%, -50%) ` +
    `translateY(${(-rise).toFixed(2)}em) ` +
    `rotate(${turn.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
  element.style.opacity = opacity.toFixed(2);
}
