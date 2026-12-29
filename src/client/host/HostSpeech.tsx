import { useContext, useRef, useState, type Ref } from "react";
import type { Ranking } from "../../shared/prizes.ts";
import { HostContext } from "./HostContext.ts";
import "./host.css";
import { HostPortrait } from "./HostPortrait.tsx";
import type { Remark } from "./script.ts";
import { useSpeech } from "./use-speech.ts";

/** Kresse behind her sign, with what she says next to her. */
export function HostSpeech({
  remark,
  place,
  isTalking,
  booth,
}: {
  remark: Remark;
  /** Where it is, for the style sheet. */
  place: "BOARD" | "LESSON" | "FINALE" | "SHOW" | "ENDING";
  isTalking: boolean;
  /** Only given if the scene shows her there. Otherwise she is drawn. */
  booth?: Ref<HTMLDivElement> | undefined;
}) {
  const { text, mood } = remark;
  return (
    <aside className="host" data-place={place} aria-label="Kresse">
      <div className="booth" ref={booth} data-live={booth ? "" : undefined}>
        {!booth && <HostPortrait mood={mood} isTalking={isTalking} />}
        <b aria-hidden="true">Kresse</b>
      </div>
      <p key={text}>{text}</p>
    </aside>
  );
}

/** While everybody reads the rules, she says what she thinks of the game. */
export function HostAnnouncement({ game }: { game: string }) {
  const script = useContext(HostContext);
  // Whatever happens meanwhile, she has said it.
  const [remark] = useState(() => script?.announce(game));
  const isShown = script !== undefined && remark !== undefined;
  const isTalking = useSpeech(isShown ? remark.text : undefined);
  if (!isShown) return null;
  return <HostSpeech remark={remark} place="LESSON" isTalking={isTalking} />;
}

/** Next to the winner, who cannot do anything about it. */
export function HostVerdict({
  ranking,
  isFlat,
}: {
  ranking: Ranking;
  /** Whether nobody else shows her. */
  isFlat: boolean;
}) {
  const script = useContext(HostContext);
  const [remark] = useState(() => script?.judge(ranking));
  const isShown = script !== undefined && remark !== undefined;
  const isTalking = useSpeech(isShown ? remark.text : undefined);
  const stage = useRef<HTMLDivElement>(null);
  if (!isShown) return null;
  return (
    <HostSpeech
      remark={remark}
      place="FINALE"
      isTalking={isTalking}
      booth={isFlat ? undefined : stage}
    />
  );
}
