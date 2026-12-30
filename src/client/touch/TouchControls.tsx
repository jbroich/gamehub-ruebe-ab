import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import type { Keys } from "../keyboard.ts";
import type { Press } from "../minigames/frame/demo-play.ts";
import type { KeyHelp } from "../minigames/minigame.ts";
import { codes, findDirections } from "./directions.ts";
import {
  planThumbs,
  type ButtonPlan,
  type RockerPlan,
  type StickPlan,
  type TouchPlan,
} from "./touch-plan.ts";
import "./touch.css";

/**
 * What lies below the thumbs while a game runs. It presses the same keys as a
 * keyboard, so neither the games nor the server know the difference.
 */
export function TouchControls({
  helps,
  keys,
}: {
  /** The keys that the own figure uses. */
  helps: readonly KeyHelp[];
  keys: Keys;
}) {
  const { left, right } = planThumbs(helps);
  // Screen readers get the keys from the explanation.
  return (
    <div className="touch-controls" aria-hidden="true">
      <div className="thumb left">
        {left.map((plan) => (
          <Control key={nameOf(plan)} plan={plan} keys={keys} />
        ))}
      </div>
      <div className="thumb right">
        {right.map((plan) => (
          <Control key={nameOf(plan)} plan={plan} keys={keys} />
        ))}
      </div>
    </div>
  );
}

function nameOf(plan: TouchPlan): string {
  switch (plan.kind) {
    case "STICK":
      return "STICK";
    case "ROCKER":
      return plan.presses.join();
    case "BUTTON":
      return plan.press;
  }
}

function Control({ plan, keys }: { plan: TouchPlan; keys: Keys }) {
  switch (plan.kind) {
    case "STICK":
      return <Stick plan={plan} keys={keys} />;
    case "ROCKER":
      return <Rocker plan={plan} keys={keys} />;
    case "BUTTON":
      return <Button plan={plan} keys={keys} />;
  }
}

/** Follows one finger, and holds whatever keys that finger means. */
function useFinger(
  keys: Keys,
  find: (event: PointerEvent<HTMLElement>) => readonly Press[],
) {
  const finger = useRef<number>(undefined);
  const held = useRef<readonly Press[]>([]);
  const hold = (presses: readonly Press[], element?: Element, now = 0) => {
    const before = held.current;
    held.current = presses;
    const gone = before.filter((press) => !presses.includes(press));
    keys.release(...gone.map((press) => codes[press]));
    for (const press of presses) {
      if (!before.includes(press)) keys.press(codes[press], now);
    }
    // Without React, because a thumb must not wait for anything.
    element?.setAttribute("data-held", presses.join(" "));
  };
  const release = useRef(hold);
  useEffect(() => {
    release.current = hold;
  });
  useEffect(() => () => release.current([]), []);

  const follow = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerId !== finger.current) return;
    hold(find(event), event.currentTarget, event.timeStamp);
  };
  const stop = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerId !== finger.current) return;
    finger.current = undefined;
    hold([], event.currentTarget);
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (finger.current !== undefined) return;
      finger.current = event.pointerId;
      // A thumb that slips off still holds on to it.
      event.currentTarget.setPointerCapture(event.pointerId);
      follow(event);
    },
    onPointerMove: follow,
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
  };
}

/** In pixels, from its middle to where it is pushed all the way. */
const stickRadius = 46;

/** Begins wherever the thumb comes down, because nobody looks at it. */
function Stick({ plan, keys }: { plan: StickPlan; keys: Keys }) {
  const base = useRef<HTMLSpanElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const middle = useRef({ x: 0, y: 0 });
  const finger = useFinger(keys, ({ clientX, clientY }) => {
    const x = (clientX - middle.current.x) / stickRadius;
    const y = (clientY - middle.current.y) / stickRadius;
    const distance = Math.hypot(x, y);
    if (distance > 1.35) {
      // It comes along, or the way back would be longer than the way there.
      const beyond = 1 - 1.35 / distance;
      place(
        middle.current.x + x * beyond * stickRadius,
        middle.current.y + y * beyond * stickRadius,
      );
    }
    const most = Math.max(1, distance);
    if (knob.current) {
      const [across, down] = [x / most, y / most].map((share) =>
        (share * stickRadius).toFixed(1),
      );
      knob.current.style.transform = `translate(${across}px, ${down}px)`;
    }
    return findDirections(x, y, plan.isStraight);
  });
  function place(x: number, y: number): void {
    middle.current = { x, y };
    const area = base.current?.parentElement?.getBoundingClientRect();
    if (!base.current || !area) return;
    base.current.style.left = `${x - area.left}px`;
    base.current.style.top = `${y - area.top}px`;
  }
  const rest = () => {
    base.current?.removeAttribute("style");
    knob.current?.removeAttribute("style");
  };
  return (
    <div
      className="stick-area"
      {...finger}
      onPointerDown={(event) => {
        if (!event.currentTarget.dataset["held"]) {
          place(event.clientX, event.clientY);
        }
        finger.onPointerDown(event);
      }}
      onPointerUp={(event) => {
        finger.onPointerUp(event);
        rest();
      }}
      onPointerCancel={(event) => {
        finger.onPointerCancel(event);
        rest();
      }}
    >
      <span ref={base} className="stick">
        <span ref={knob} className="knob" />
      </span>
    </div>
  );
}

function Rocker({ plan, keys }: { plan: RockerPlan; keys: Keys }) {
  const { presses } = plan;
  const [first, second] = presses;
  const isUpright = first === "UP";
  const finger = useFinger(keys, ({ currentTarget, clientX, clientY }) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const isFirst = isUpright
      ? clientY < top + height / 2
      : clientX < left + width / 2;
    return [isFirst ? first : second];
  });
  return (
    <div className={isUpright ? "rocker upright" : "rocker"} {...finger}>
      {presses.map((press) => (
        <span key={press} data-press={press}>
          <Arrow press={press} />
        </span>
      ))}
    </div>
  );
}

function Button({ plan, keys }: { plan: ButtonPlan; keys: Keys }) {
  const { press, label, manner } = plan;
  const finger = useFinger(keys, () => [press]);
  return (
    <div className="touch-button" data-press={press} {...finger}>
      <Arrow press={press} />
      <b className={longestWord(label) > 8 ? "long" : undefined}>{label}</b>
      {manner && <small>{manner}</small>}
    </div>
  );
}

function longestWord(label: string): number {
  return Math.max(...label.split(" ").map(({ length }) => length));
}

const turns: Partial<Record<Press, number>> = {
  UP: 0,
  RIGHT: 90,
  DOWN: 180,
  LEFT: 270,
};

/** Cut out like everything else. Nothing for keys that have no direction. */
export function Arrow({ press }: { press: Press }): ReactNode {
  const turn = turns[press];
  if (turn === undefined) return null;
  return (
    <svg className="touch-arrow" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m12 2 9 10-5.4-.4.5 9.7-8.4.5.4-10L3 12.3z"
        transform={`rotate(${turn} 12 12)`}
      />
    </svg>
  );
}
