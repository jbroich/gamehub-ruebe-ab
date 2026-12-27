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
