import type { CSSProperties } from "react";
import { figureStyleOf } from "../characters.ts";
import { Portrait } from "../minigames/frame/Portrait.tsx";
import type { StageMoment } from "./stage-moment.ts";

const flakes = Array.from({ length: 18 }, (_, index) => index);

/** The stage without a scene: the same crates and faces, cut out of paper. */
export function FlatGang({
  moment: { step, actors, flight, hits, pelted, seconds },
  characters,
}: {
  moment: StageMoment;
  /** By the number of the figure. */
  characters: readonly number[];
}) {
  return (
    <div className="flat-gang" aria-hidden="true">
      {actors.map((actor, figure) => {
        const { boughtCount, giftCount, mood } = actor;
        const isHit =
          pelted.includes(figure) ||
          (hits.figures.includes(figure) && seconds >= hits.at);
        const style = {
          ...figureStyleOf(characters[figure] ?? 0),
          "--x": `var(--x${figure})`,
          "--y": `var(--y${figure})`,
        } as CSSProperties;
        return (
          <div key={figure} className="actor" data-mood={mood} style={style}>
            {Array.from({ length: boughtCount + giftCount }, (_, crate) => (
              <i
                key={crate}
                className={crate < boughtCount ? "crate" : "crate gift"}
                style={{ "--crate-number": crate } as CSSProperties}
              />
            ))}
            {flight?.to.includes(figure) && <i className="crate gift flying" />}
            <div className="body">
              <Portrait character={characters[figure] ?? 0} />
              {isHit && <i className="splat" />}
            </div>
          </div>
        );
      })}
      {step.type === "WINNER_REVEALED" &&
        flakes.map((flake) => (
          <i
            key={flake}
            className="flake"
            style={{ "--flake": flake } as CSSProperties}
          />
        ))}
    </div>
  );
}
