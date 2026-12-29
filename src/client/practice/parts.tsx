import { useEffect, useRef, useState } from "react";

/** Reacts to a key that no game uses, wherever the focus is. */
export function useKey(
  key: "Enter" | "Escape",
  react: () => void,
  isActive = true,
): void {
  const latest = useRef(react);
  useEffect(() => {
    latest.current = react;
  });
  useEffect(() => {
    if (!isActive) return;
    const listen = (event: KeyboardEvent) => {
      if (event.repeat || event.code !== key) return;
      // The focus may be on a button that this key would press as well.
      event.preventDefault();
      latest.current();
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, [key, isActive]);
}

/** Only so close to the end, every second matters. */
const lastSeconds = 10;

/** What to say about the time that is left, in steps nobody has to watch. */
export function roundTime(leftMs: number): number {
  const seconds = Math.ceil(Math.max(0, leftMs) / 1000);
  return seconds <= lastSeconds ? seconds : Math.ceil(seconds / 10) * 10;
}

/** Says how much time is left without counting down in front of a player. */
export function CalmTime({
  remainingMs,
  receivedAt,
  before,
}: {
  remainingMs: number;
  receivedAt: number;
  before: string;
}) {
  const findLeft = () =>
    roundTime(remainingMs - (performance.now() - receivedAt));
  const [left, setLeft] = useState(findLeft);
  useEffect(() => {
    const update = () => setLeft(findLeft());
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [remainingMs, receivedAt]);
  return (
    <p className="calm-time" data-near={left <= lastSeconds || undefined}>
      {before} <b>{left} s</b>
    </p>
  );
}
