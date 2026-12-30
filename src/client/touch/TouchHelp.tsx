import type { DemoPlay, Press } from "../minigames/frame/demo-play.ts";
import { useMoment } from "../minigames/frame/use-play.ts";
import { Arrow } from "./TouchControls.tsx";
import type { TouchPlan } from "./touch-plan.ts";
import "./touch.css";

const directions: readonly Press[] = ["UP", "LEFT", "DOWN", "RIGHT"];

/** What the thumbs of the star do, drawn like what lies below the own ones. */
export function TouchHelp({ plan, show }: { plan: TouchPlan; show: DemoPlay }) {
  const held = useMoment(show, () =>
    [...directions, "JUMP" as const, "SHOVE" as const]
      .filter((press) => show.isPressed(press))
      .join(" "),
  );
  switch (plan.kind) {
    case "STICK":
      return (
        <span className="touch-help stick" data-held={held}>
          <span className="knob" />
        </span>
      );
    case "ROCKER":
      return (
        <span
          className={
            plan.presses[0] === "UP"
              ? "touch-help rocker upright"
              : "touch-help rocker"
          }
          data-held={held}
        >
          {plan.presses.map((press) => (
            <span key={press} data-press={press}>
              <Arrow press={press} />
            </span>
          ))}
        </span>
      );
    case "BUTTON":
      return (
        <span
          className="touch-help touch-button"
          data-press={plan.press}
          data-held={held.split(" ").includes(plan.press) ? plan.press : ""}
        >
          <Arrow press={plan.press} />
        </span>
      );
  }
}
