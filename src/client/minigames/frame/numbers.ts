/** Minutes and seconds, as on every clock. */
export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const rest = String(whole % 60).padStart(2, "0");
  return `${Math.floor(whole / 60)}:${rest}`;
}

/** In kilometers per hour, because meters per second impress nobody. */
export function formatSpeed(metersPerSecond: number): string {
  return (metersPerSecond * 3.6).toFixed(0);
}
