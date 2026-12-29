import type { ComponentType, ReactNode } from "react";
import type { Pair } from "../../../shared/minigames/duel.ts";
import {
  feint,
  type FeintMove,
  feintMoves,
} from "../../../shared/minigames/feint.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import type { FeintWatch } from "./feint-watch.ts";
import "./feint.css";
import { moveWords } from "./words.ts";

/** For each side, because the key towards the other one strikes. */
const keysOf: Pair<Readonly<Record<FeintMove, string>>> = [
  { STRIKE: "→", BLOCK: "←", FEINT: "↓" },
  { STRIKE: "←", BLOCK: "→", FEINT: "↓" },
];

/** Teeth and moves of both, and what the player has to do right now. */
export function createFeintOverlay(
  watch: FeintWatch,
): ComponentType<OverlayProps> {
  return function FeintOverlay({ play, contenders }) {
    const isVisible = useMoment(
      play,
      ({ phase }) => phase === "COUNTDOWN" || phase === "PLAYING",
    );
    if (!isVisible) return null;
    return (
      <div className="feint">
        {([0, 1] as const).map((position) => (
          <Corner
            key={position}
            play={play}
            watch={watch}
            position={position}
            name={contenders[position]?.name ?? ""}
          />
        ))}
        <Prompt play={play} watch={watch} />
      </div>
    );
  };
}

function Corner({
  play,
  watch,
  position,
  name,
}: {
  play: Play;
  watch: FeintWatch;
  position: 0 | 1;
  name: string;
}) {
  const isOwn = play.own === position;
  const teeth = useMoment(
    play,
    (moment) => watch.readStandings(moment)[position].teeth,
  );
  return (
    <section
      className={position === 0 ? "corner left" : "corner right"}
      aria-label={name}
    >
      <p className="teeth" aria-label={`${teeth} Zähne`}>
        {Array.from({ length: feint.teeth }, (_, tooth) => (
          <Tooth key={tooth} isThere={tooth < teeth} isGold={tooth === 1} />
        ))}
      </p>
      <ul>
        {feintMoves.map((move) => (
          <MoveCard
            key={move}
            play={play}
            watch={watch}
            position={position}
            move={move}
            isOwn={isOwn}
          />
        ))}
      </ul>
    </section>
  );
}

function MoveCard({
  play,
  watch,
  position,
  move,
  isOwn,
}: {
  play: Play;
  watch: FeintWatch;
  position: 0 | 1;
  move: FeintMove;
  isOwn: boolean;
}) {
  const strength = useMoment(
    play,
    (moment) => watch.readStandings(moment)[position].strengths[move],
  );
  const state = useMoment(play, (moment) => {
    const scene = watch.findScene(moment);
    if (scene) return scene.exchange.moves[position] === move ? "used" : "idle";
    // Nobody but the player ever gets to know this before it happens.
    const choice = isOwn && watch.findOwnChoice(position, moment);
    if (!choice) return "";
    return choice === move ? "picked" : "idle";
  });
  return (
    <li className={state} data-strength={strength}>
      {isOwn && <kbd>{keysOf[position][move]}</kbd>}
      <Icon move={move} />
      <b>{moveWords[move].name}</b>
      <span className="strength" aria-label={`Stärke ${strength}`}>
        {Array.from({ length: feint.mostStrength }, (_, level) => (
          <i key={level} className={level < strength ? "full" : ""} />
        ))}
      </span>
    </li>
  );
}

/** What has to happen now, and how much time is left for it. */
function Prompt({ play, watch }: { play: Play; watch: FeintWatch }) {
  const text = useMoment(play, (moment) => {
    if (watch.findTimeLeft(moment) === undefined) return "";
    if (watch.findScene(moment)) return "";
    const { hasChosen } = watch.details;
    if (play.own < 0) return "Beide überlegen";
    return hasChosen[play.own === 0 ? 0 : 1] ? "Steht. Nicht zucken!" : "Wähl!";
  });
  const timeLeft = useMoment(
    play,
    (moment) => Math.round((watch.findTimeLeft(moment) ?? 0) * 60) / 60,
  );
  if (!text) return null;
  return (
    <div className="prompt">
      <b>{text}</b>
      <span className="time-left">
        <i style={{ width: `${timeLeft * 100}%` }} />
      </span>
    </div>
  );
}

function Tooth({ isThere, isGold }: { isThere: boolean; isGold: boolean }) {
  const classes = [isThere ? "" : "gone", isGold ? "gold" : ""].join(" ");
  return (
    <svg viewBox="0 0 20 24" className={classes} aria-hidden="true">
      <path d="M3 3 Q10 0.5 17 3 Q19.5 9 16.5 14 L14.5 22.5 L11.5 15.5 L8.5 15.5 L5.5 22.5 L3.5 14 Q0.5 9 3 3 Z" />
    </svg>
  );
}

const icons: Readonly<Record<FeintMove, ReactNode>> = {
  // A fist from the side, with four knuckles
  STRIKE: (
    <>
      <path d="M2 9 L9 7 L9 18 L2 17 Z" />
      <rect x="9.5" y="5" width="12" height="3.6" rx="1.8" />
      <rect x="9.5" y="8.8" width="13" height="3.6" rx="1.8" />
      <rect x="9.5" y="12.6" width="12.4" height="3.6" rx="1.8" />
      <rect x="9.5" y="16.4" width="10.6" height="3.4" rx="1.7" />
    </>
  ),
  BLOCK: (
    <path d="M12 1.5 L21.5 5 L20.5 13 Q18.5 19.5 12 22.5 Q5.5 19.5 3.5 13 L2.5 5 Z" />
  ),
  // A hand that points at something that is not there
  FEINT: (
    <>
      <path d="M1.5 9 L6 7.5 L6 18 L1.5 17 Z" />
      <rect x="6.5" y="6" width="16.5" height="3.6" rx="1.8" />
      <rect x="6.5" y="9.9" width="8.4" height="3.2" rx="1.6" />
      <rect x="6.5" y="13.4" width="7.8" height="3.2" rx="1.6" />
      <rect x="6.5" y="16.9" width="6.6" height="2.9" rx="1.4" />
    </>
  ),
};

function Icon({ move }: { move: FeintMove }) {
  return (
    <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
      {icons[move]}
    </svg>
  );
}
