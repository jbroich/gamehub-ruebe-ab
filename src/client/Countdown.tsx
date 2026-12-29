import { useEffect, useState } from "react";

/** Counts the seconds down, because the server does not send every one. */
export function Countdown({
  remainingMs,
  receivedAt,
  className = "countdown",
}: {
  remainingMs: number;
  receivedAt: number;
  className?: string;
}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, remainingMs - (now - receivedAt));
  return (
    <p className={className} role="timer">
      {Math.ceil(left / 1000)}
    </p>
  );
}

/** Earlier, a clock would only push whoever still reads. */
const lastSeconds = 8;

/** @returns the seconds that are left, as soon as they are few. */
export function useLastSeconds(
  remainingMs: number,
  receivedAt: number,
): number | undefined {
  const [secondsLeft, setSecondsLeft] = useState<number>();
  useEffect(() => {
    const count = () => {
      const left = remainingMs - (performance.now() - receivedAt);
      const seconds = Math.max(0, Math.ceil(left / 1000));
      setSecondsLeft(seconds <= lastSeconds ? seconds : undefined);
    };
    count();
    const timer = setInterval(count, 100);
    return () => clearInterval(timer);
  }, [remainingMs, receivedAt]);
  return secondsLeft;
}
