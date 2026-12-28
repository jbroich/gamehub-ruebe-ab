import { useEffect, type CSSProperties } from "react";
import type { ContestView } from "../../../shared/contest.ts";
import { HostVerdict } from "../../host/HostSpeech.tsx";
import type { Contender } from "../contender.ts";
import { Ranking } from "../frame/Panels.tsx";
import { ShutterDoor } from "../frame/ShutterDoor.tsx";
import { closingMs, openingMs, type Shutter } from "../frame/lesson.ts";
import type { Places } from "../frame/places.ts";
import type { Play } from "../frame/play.ts";
import { useMoment } from "../frame/use-play.ts";
import type { Minigame } from "../minigame.ts";
import { CoinFlights } from "./CoinFlights.tsx";
import "./finale.css";
import type { Cue, FinaleShow } from "./finale-show.ts";
import { FlatStage } from "./FlatStage.tsx";
import { writeHeadline } from "./headline.ts";
import { PayoutCards } from "./PayoutCards.tsx";

export interface FinaleProps {
  readonly play: Play;
  readonly show: FinaleShow;
  readonly minigame: Minigame;
  readonly contest: ContestView;
  readonly contenders: readonly Contender[];
  readonly places: Places;
  readonly you: number;
  /** Whether the page has no scene and has to draw the stage on its own. */
  readonly isFlat: boolean;
  readonly confirm: () => void;
}

/** The first picture of the stage takes longer, and nobody has to see that. */
const closedSeconds = 0.12;

function useCue(play: Play, show: FinaleShow, cue: Cue): boolean {
  return useMoment(play, () => show.hasReached(cue));
}

/** Everything that is written above the end of a game, one after the other. */
export function Finale(props: FinaleProps) {
  const { play, show, minigame, contest, contenders, isFlat } = props;
  const isOpen = useCue(play, show, "stageAt");
  const hasTitle = useCue(play, show, "titleAt");
  const isJudged = useCue(play, show, "judgedAt");
  const isRanked = useCue(play, show, "rankedAt");
  const isPaid = useCue(play, show, "paidAt");
  const { teams } = play.round;
  return (
    <section className={isOpen ? "finale open" : "finale"} aria-label="Ende">
      {isOpen && isFlat && <FlatStage {...props} />}
      {isOpen && <PayoutCards {...props} />}
      <Curtain play={play} show={show} />
      {hasTitle && <Title {...props} />}
      {isRanked && (
        <Ranking
          ranking={contest.ranking ?? []}
          contenders={contenders}
          teams={teams}
          verdicts={minigame.verdicts}
        />
      )}
      {isJudged && (
        <HostVerdict ranking={contest.ranking ?? []} isFlat={isFlat} />
      )}
      {isPaid && <CoinFlights {...props} />}
      <GoOn {...props} />
    </section>
  );
}

/** Comes down in front of the game, and goes up in front of the stage. */
function Curtain({ play, show }: Pick<FinaleProps, "play" | "show">) {
  const shutter = useMoment(play, () => findShutter(show));
  const isOver = useCue(play, show, "stageAt") && shutter !== "CLOSED";
  return (
    <>
      {/* Nobody has the time to read a title on it as well. */}
      <ShutterDoor shutter={shutter} title="" />
      {!isOver && (
        <p className="finale-stop" aria-hidden="true">
          Schluss!
        </p>
      )}
    </>
  );
}

function findShutter({ moment }: FinaleShow): Shutter {
  if (!moment) return "OPEN";
  const { seconds, plan } = moment;
  const age = seconds - plan.stageAt;
  if (age < -closingMs / 1000) return "OPEN";
  if (age < 0) return "CLOSING";
  if (age < closedSeconds) return "CLOSED";
  return age < closedSeconds + openingMs / 1000 ? "OPENING" : "OPEN";
}

function Title({ play, show, contenders, minigame }: FinaleProps) {
  const { title, team, verdict } = writeHeadline(show.moment?.groups ?? [], {
    contenders,
    teams: play.round.teams,
    own: play.own,
    verdicts: minigame.verdicts,
  });
  // Long names get smaller letters, so that every title fits into one line.
  const style = { "--length": title.length } as CSSProperties;
  return (
    <header className="finale-title" style={style}>
      <h2>{title}</h2>
      <p>
        {team && <b>{team}: </b>}
        {verdict}
      </p>
    </header>
  );
}

/** Whoever has seen enough says so. Once all have, it goes on. */
function GoOn({
  play,
  show,
  contest: { unready = [] },
  contenders,
  you,
  confirm,
}: FinaleProps) {
  const isAsked = unready.includes(you);
  const isSkippable = useCue(play, show, "skippableAt");
  const isWaiting = isSkippable && isAsked;
  useEffect(() => {
    if (!isWaiting) return;
    const listen = (event: KeyboardEvent) => {
      // Not the space bar, because some games end while everybody hammers it.
      if (event.repeat || event.code !== "Enter") return;
      event.preventDefault();
      confirm();
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, [isWaiting, confirm]);
  if (!isSkippable) return null;
  const names = contenders
    .filter(({ figure }) => unready.includes(figure))
    .map(({ name }) => name);
  if (names.length === 0) return null;
  return (
    <div className="finale-next">
      {isAsked ? (
        <button type="button" data-sound="own" onClick={confirm}>
          <kbd>Enter</kbd> Weiter
        </button>
      ) : (
        <p role="status">
          Warten auf {new Intl.ListFormat("de").format(names)}
        </p>
      )}
    </div>
  );
}
