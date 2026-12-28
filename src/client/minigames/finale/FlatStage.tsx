import { type CSSProperties, useState } from "react";
import { figureStyleOf } from "../../characters.ts";
import { crateSize, planStage } from "../../scene/finale/stage-plan.ts";
import { Portrait } from "../frame/Portrait.tsx";
import { useMoment } from "../frame/use-play.ts";
import type { FinaleProps } from "./Finale.tsx";
import { planMissiles } from "./plan.ts";

const flakes = Array.from({ length: 18 }, (_, index) => index);

/** Lengths are in meters, and the style sheet knows how large one is. */
function placeAt(x: number, y: number, z = 0): CSSProperties {
  return { "--x": x, "--y": y, zIndex: Math.round(z * 10) } as CSSProperties;
}

/** The podium without a scene: cut out of paper, with nothing but faces. */
export function FlatStage({ play, show, contenders }: FinaleProps) {
  // Nothing of it changes any more once the game is decided.
  const [{ plan, missiles }] = useState(() => {
    const { groups = [], plan: times } = show.moment ?? {};
    return {
      plan: planStage(groups),
      missiles: times ? planMissiles(groups, times) : [],
    };
  });
  const { crates, places, isDraw, top } = plan;
  return (
    <div className="flat-stage" aria-hidden="true">
      {crates.map(({ x, y, z, height }, index) => (
        <i
          key={index}
          className="crate"
          style={{
            ...placeAt(x, y, z),
            width: `calc(${crateSize.width} * var(--meter))`,
            height: `calc(${height} * var(--meter))`,
          }}
        />
      ))}
      {contenders.map(({ figure, character }, position) => {
        const { x = 0, y = 0, z = 0 } = places[position] ?? {};
        const isWinner = !isDraw && y === top.y;
        return (
          <div
            key={figure}
            className={isWinner ? "actor winner" : "actor"}
            style={{ ...figureStyleOf(character), ...placeAt(x, y, z + 1) }}
          >
            <Portrait character={character} />
            {missiles
              .filter(({ target }) => target === position)
              .map(({ kind, number, landsAt }) => (
                <Splat
                  key={number}
                  play={play}
                  show={show}
                  kind={kind}
                  number={number}
                  landsAt={landsAt}
                />
              ))}
          </div>
        );
      })}
      {!isDraw &&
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

function Splat({
  play,
  show,
  kind,
  number,
  landsAt,
}: Pick<FinaleProps, "play" | "show"> & {
  kind: "TOMATO" | "EGG";
  number: number;
  landsAt: number;
}) {
  const isThere = useMoment(play, () => (show.moment?.seconds ?? 0) >= landsAt);
  if (!isThere) return null;
  return <i className="splat" data-kind={kind} data-number={number} />;
}
