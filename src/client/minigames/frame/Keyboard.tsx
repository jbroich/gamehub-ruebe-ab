import { TouchHelp } from "../../touch/TouchHelp.tsx";
import { describeTouch, planTouch } from "../../touch/touch-plan.ts";
import { useTouch } from "../../touch/use-touch.ts";
import type { KeyHelp, Minigame, Team } from "../minigame.ts";
import type { DemoPlay } from "./demo-play.ts";
import { findKeyCaps, type KeyCap, type KeyGroup } from "./key-caps.ts";
import { useMoment } from "./use-play.ts";

/** The keys that somebody at this position uses. */
export function findKeyHelp(
  keys: Minigame["keys"],
  teams: readonly Team[] = [],
  position: number,
): readonly KeyHelp[] {
  const isPart = ({ positions }: { positions: readonly number[] }) =>
    positions.includes(position);
  const team = teams.find(isPart);
  const job = team?.jobs?.find(isPart);
  return [...(job?.keys ?? team?.keys ?? []), ...keys].filter(
    ({ positions }) => !positions || positions.includes(position),
  );
}

/** The keys as they lie on the desk. They go down when the star presses them. */
export function Keyboard({
  helps,
  show,
}: {
  helps: readonly KeyHelp[];
  show: DemoPlay;
}) {
  const isTouch = useTouch();
  return (
    <dl className="keyboard">
      {helps.map((help) => {
        const { keys, meaning } = help;
        const drawn = findKeyCaps(keys);
        const plan = isTouch ? planTouch(help) : undefined;
        return (
          <div key={keys}>
            <dt>
              <span className="for-ears">
                {isTouch ? describeTouch(help) : keys}
              </span>
              {plan ? (
                <TouchHelp plan={plan} show={show} />
              ) : drawn ? (
                <span className="key-groups" aria-hidden="true">
                  {drawn.groups.map((group) => (
                    <Group key={group.caps[0]?.label} {...group} show={show} />
                  ))}
                </span>
              ) : (
                <span className="key-text" aria-hidden="true">
                  {keys}
                </span>
              )}
            </dt>
            <dd>
              {drawn?.manner && <b>{drawn.manner}: </b>}
              {meaning}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Group({ caps, isCross, show }: KeyGroup & { show: DemoPlay }) {
  return (
    <span className={isCross ? "key-group cross" : "key-group"}>
      {caps.map((cap) => (
        <Cap key={cap.label} cap={cap} show={show} />
      ))}
    </span>
  );
}

function Cap({ cap, show }: { cap: KeyCap; show: DemoPlay }) {
  const isDown = useMoment(show, () => show.isPressed(cap.press));
  const classes = ["key", isDown && "down", cap.label.length > 1 && "wide"];
  return <kbd className={classes.filter(Boolean).join(" ")}>{cap.label}</kbd>;
}
