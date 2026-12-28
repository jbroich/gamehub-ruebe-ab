import type { ComponentType, CSSProperties } from "react";
import { onionTears } from "../../../shared/minigames/onion-tears.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import type { OnionWatch } from "./onion-watch.ts";
import "./onion-tears.css";
import { countInWords } from "./words.ts";

/** So long before a cut, the ring around the key begins to close. */
const ringSteps = 20;

interface Props {
  readonly play: Play;
  readonly watch: OnionWatch;
}

/** Tissues of both, and in the middle what nobody but this player may know. */
export function createOnionTearsOverlay(
  watch: OnionWatch,
): ComponentType<OverlayProps> {
  return function OnionTearsOverlay({ play, contenders }) {
    const isVisible = useMoment(
      play,
      ({ phase }) => phase === "COUNTDOWN" || phase === "PLAYING",
    );
    if (!isVisible) return null;
    return (
      <div className="onion-tears">
        {([0, 1] as const).map((position) => (
          <Tissues
            key={position}
            play={play}
            watch={watch}
            position={position}
            name={contenders[position]?.name ?? ""}
          />
        ))}
        {play.own >= 0 && <OwnEyes play={play} watch={watch} />}
      </div>
    );
  };
}

function Tissues({
  play,
  watch,
  position,
  name,
}: Props & { position: 0 | 1; name: string }) {
  const count = useMoment(
    play,
    (moment) => watch.readTissues(moment)[position],
  );
  return (
    <p
      className={position === 0 ? "tissues left" : "tissues right"}
      aria-label={`${name}: ${countInWords(count)}`}
    >
      {Array.from({ length: onionTears.tissues }, (_, tissue) => (
        <svg
          key={tissue}
          viewBox="0 0 40 36"
          className={tissue < count ? "" : "gone"}
          aria-hidden="true"
        >
          <path d="M10 16 Q8 6 15 3 Q18 9 21 4 Q26 1 29 5 Q33 9 30 16 Z" />
          <path d="M3 15 L37 15 L34 33 L6 33 Z" className="pack" />
        </svg>
      ))}
    </p>
  );
}

function OwnEyes({ play, watch }: Props) {
  const burn = useMoment(play, (moment) =>
    Math.round(watch.readOwnBurn(play.own, moment) * 100),
  );
  const isOver = useMoment(play, (moment) =>
    Boolean(watch.findOnion(moment).result),
  );
  const isLast = useMoment(
    play,
    (moment) => watch.readTissues(moment)[play.own === 0 ? 0 : 1] === 1,
  );
  // From a third on, it is hard to overlook.
  const haze = Math.max(0, (burn - 30) / 70);
  return (
    <>
      <span className="haze" style={{ opacity: haze }} />
      <section className="own-eyes" aria-label={`Brennt zu ${burn} Prozent`}>
        <Timing play={play} watch={watch} />
        <div>
          <p className="burn" data-stage={burn >= 78 ? 3 : burn >= 45 ? 2 : 1}>
            <b>Deine Augen</b>
            <output>{burn} %</output>
          </p>
          <span className="gauge">
            <i style={{ width: `${burn}%` }} />
          </span>
          <p className="hint">
            {isOver ? (
              watch.isDecided ? (
                "Aus und vorbei"
              ) : (
                "Kurz blinzeln. Gleich geht’s weiter"
              )
            ) : (
              <>
                <kbd>Leertaste</kbd>{" "}
                {isLast
                  ? "Zumachen heißt verlieren"
                  : "Zumachen kostet ein Taschentuch"}
              </>
            )}
          </p>
        </div>
      </section>
    </>
  );
}

/** A ring closes around the key, and the knife falls when it is there. */
function Timing({ play, watch }: Props) {
  const ring = useMoment(play, (moment) => {
    const left = watch.findStepsToCut(moment);
    if (left === undefined || left > ringSteps || left < -4) return -1;
    return Math.round((Math.max(0, left) / ringSteps) * 40) / 40;
  });
  const grip = useMoment(play, (moment) =>
    watch.countSlices(moment) > 0 ? (watch.privateDetails?.grip ?? "NONE") : "",
  );
  // Every slice says anew how it went, even if it went the same way.
  const slice = useMoment(play, () => watch.details.cuts.length);
  const words = { CLEAN: "Sauber!", MISSED: "Daneben", NONE: "", "": "" };
  const style = { "--ring": 1 + Math.max(0, ring) * 1.5 } as CSSProperties;
  return (
    <div className="timing">
      <span className={ring >= 0 ? "ring" : "ring away"} style={style} />
      <kbd className={ring >= 0 && ring < 0.16 ? "now" : ""}>S</kbd>
      {words[grip] && (
        <em key={slice} className={grip.toLowerCase()}>
          {words[grip]}
        </em>
      )}
    </div>
  );
}
