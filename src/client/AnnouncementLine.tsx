import type { PlayerView } from "../shared/messages.ts";
import type { Announcement } from "./announcement.ts";
import { characterOf, figureStyleOf } from "./characters.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { Portrait } from "./minigames/frame/Portrait.tsx";

/** The only place that says what is going on, see `announce`. */
export function AnnouncementLine({
  announcement: { text, tone, figure, item, detail, next },
  players,
}: {
  announcement: Announcement;
  players: readonly PlayerView[];
}) {
  const character = figure === undefined ? 0 : characterOf(players, figure);
  return (
    <div
      className="announcement"
      data-tone={tone}
      style={figureStyleOf(character)}
    >
      {/* Whatever is loud comes down like a stamp, so that nobody misses it. */}
      <p key={tone === "LOUD" ? text : tone}>
        {figure !== undefined && <Portrait character={character} />}
        {item && <ItemIcon item={item} />}
        <span>{text}</span>
      </p>
      {detail && <small className="detail">{detail}</small>}
      {next && <small>{next}</small>}
    </div>
  );
}
