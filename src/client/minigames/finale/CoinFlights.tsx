import { useEffect, useRef } from "react";
import type { FinaleProps } from "./Finale.tsx";

/** Coins on their way from whoever pays to whoever gets them. */
export function CoinFlights({ show, places }: FinaleProps) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sheet = layer.current;
    const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!sheet || !show.moment || isCalm) return;
    const { seconds, plan, groups, coins } = show.moment;
    const late = seconds - plan.paidAt;
    const { width, height, left, top } = sheet.getBoundingClientRect();
    const findCard = (position: number) => {
      const card = sheet.parentElement?.querySelector(
        `[data-payout="${position}"]`,
      );
      const box = card?.getBoundingClientRect();
      return {
        x: box ? box.left + box.width * 0.4 - left : width / 2,
        y: box ? box.top + box.height * 0.4 - top : height,
      };
    };
    const head = places.headOf(groups[0]?.[0] ?? -1);
    const podium = {
      x: (head?.x ?? 0.5) * width,
      y: ((head?.y ?? 0.3) + 0.12) * height,
    };
    const elements = coins.map(({ from, to, startsAt, landsAt, swerve }) => {
      const start = from === undefined ? podium : findCard(from);
      const goal = findCard(to);
      const middle = {
        x: (start.x + goal.x) / 2 + swerve * width * 0.05,
        y: Math.min(start.y, goal.y) - height * (0.06 + 0.05 * swerve ** 2),
      };
      const coin = document.createElement("i");
      sheet.append(coin);
      const at = ({ x, y }: typeof start, turn: number, scale: number) => ({
        transform:
          `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ` +
          `translate(-50%, -50%) rotateY(${turn}deg) scale(${scale})`,
      });
      coin.animate(
        [
          { ...at(start, 0, 0.4), easing: "ease-out" },
          { ...at(middle, 400, 1.15), easing: "ease-in" },
          at(goal, 900, 0.8),
        ],
        {
          duration: (landsAt - startsAt) * 1000,
          delay: (startsAt - late) * 1000,
          // Nobody sees it before it starts and after it has landed.
          fill: "none",
        },
      );
      return coin;
    });
    return () => elements.forEach((element) => element.remove());
  }, [show, places]);
  return <div ref={layer} className="finale-coins" aria-hidden="true" />;
}
