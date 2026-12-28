import type { DemoPlay } from "./demo-play.ts";
import type { Staging } from "./lesson.ts";
import { useMoment } from "./use-play.ts";

/** What lies on the picture of the television. */
export function Broadcast({
  show,
  card,
}: {
  show: DemoPlay;
  card: Staging["card"];
}) {
  const caption = useMoment(show, () => show.caption);
  // The text next to it explains the game to whoever cannot see any of this.
  return (
    <div className="broadcast" aria-hidden="true">
      {caption && !card && (
        // A new element starts its movement from the beginning.
        <p key={caption} className="caption">
          <span>{caption}</span>
        </p>
      )}
      {card && (
        <div className="test-card">
          <p>{card === "AGAIN" ? "Und noch mal" : "Sendung beginnt gleich"}</p>
        </div>
      )}
    </div>
  );
}

/** Right-hand half of a hard light, as on everything in the district. */
const hatching = Array.from({ length: 15 }, (_, index) => {
  const x = 462 + index * 6.4 + (index % 3) * 0.8;
  return `M${x} ${407 - (index % 4) * 1.5}l${15 + (index % 3) * 2} ${-26 - (index % 5) * 2}`;
}).join("");

/** An old television, drawn by hand. The picture shows through its screen. */
export function Television() {
  return (
    <div className="television" aria-hidden="true">
      <Case />
      {/* On the case, because every corner of the picture may matter. */}
      <b className="stamp">So geht’s</b>
    </div>
  );
}

function Case() {
  return (
    <svg viewBox="0 0 563 420">
      <g fill="none" stroke="#120d18" strokeLinecap="round" strokeWidth="9">
        <path d="M352 8 L306 -34 M376 8 L437 -40" />
      </g>
      <g fill="none" stroke="#8fa3a8" strokeLinecap="round" strokeWidth="4">
        <path d="M352 8 L306 -34 M376 8 L437 -40" />
      </g>
      <path
        d="M327 8 Q364 -14 401 9 Z"
        fill="#3a3340"
        stroke="#120d18"
        strokeWidth="4"
      />
      <path d="M58 405 L50 424 L92 424 L98 405 Z" fill="#120d18" />
      <path d="M462 405 L470 424 L512 423 L506 405 Z" fill="#120d18" />
      {/* The case has a hole, and its light comes from the upper left. */}
      <path
        fillRule="evenodd"
        fill="#c9402a"
        stroke="#120d18"
        strokeWidth="5"
        strokeLinejoin="round"
        d="M9 6 L556 3 L560 408 L4 412 Z
           M20 13 Q14 12 14 20 L13 306 Q13 315 21 314 L542 314 Q550 315 549 306
           L550 20 Q550 12 542 13 Z"
      />
      <path d="M13 11 L548 7 L544 10 L18 13 L15 300 L11 318 Z" fill="#ef7d1a" />
      <path
        d={hatching}
        fill="none"
        stroke="#120d18"
        strokeOpacity="0.55"
        strokeWidth="1.7"
      />
      {/* The dark edge that every tube has. */}
      <path
        d="M22 16 Q17 16 17 23 L16 304 Q16 311 23 311 L540 311 Q547 311 546 304
           L547 23 Q547 16 540 16 Z"
        fill="none"
        stroke="#120d18"
        strokeWidth="7"
      />
      <path
        d="M21 324 L447 321 L449 401 L19 403 Z"
        fill="#1c1722"
        stroke="#120d18"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <Knob x={487} y={349} turn={-38} />
      <Knob x={527} y={350} turn={64} />
      <g stroke="#120d18" strokeWidth="3.4" strokeLinecap="round">
        <path d="M471 379 L544 377 M472 388 L543 387 M473 397 L542 396" />
      </g>
    </svg>
  );
}

function Knob({ x, y, turn }: { x: number; y: number; turn: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#120d18">
      <circle r="15" fill="#d9cfae" strokeWidth="4" />
      <path d="M-15 0 A15 15 0 0 0 15 0 Z" fill="#a89a72" stroke="none" />
      <circle r="15" fill="none" strokeWidth="4" />
      <path
        d="M0 -12 L0 3"
        transform={`rotate(${turn})`}
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </g>
  );
}
