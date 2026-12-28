import type { Shutter } from "./lesson.ts";

/** The roller shutter of a market stall. Comes down between two scenes. */
export function ShutterDoor({
  shutter,
  title,
}: {
  shutter: Shutter;
  title: string;
}) {
  if (shutter === "OPEN") return null;
  return (
    <div className="shutter" data-state={shutter} aria-hidden="true">
      <div>
        <b>{title}</b>
      </div>
    </div>
  );
}
