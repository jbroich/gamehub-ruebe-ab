import { useCallback, useEffect, useState } from "react";
import type { CharacterName } from "../characters.ts";
import { pageSound } from "../sound/page-sound.ts";
import {
  findShowMood,
  showDesigns,
  ShowListener,
  showMusic,
  type ShowMood,
  showRequests,
} from "../sound/show-sounds.ts";
import type { ShowReader } from "./show-reader.ts";
import type { StageMoment } from "./stage-moment.ts";

/** Records what the show needs, some time before it begins. */
export function prepareShowSound(): void {
  pageSound.mixer.prepare(showDesigns);
  pageSound.mixer.prepareMusic(showMusic);
}

/**
 * Lets the show be heard for as long as the calling component is on the page.
 * @returns what has to be called for every frame.
 */
export function useShowSound(
  reader: ShowReader,
  cast: readonly CharacterName[],
): (moment: StageMoment) => void {
  const [listener] = useState(
    () => new ShowListener({ speaker: pageSound.mixer, cast }),
  );
  const [mood, setMood] = useState<ShowMood>("SNEAKING");
  useEffect(prepareShowSound, []);
  useEffect(() => pageSound.mixer.requestMusic(showRequests[mood]), [mood]);
  return useCallback(
    (moment) => {
      listener.hear(moment, reader.lengthMs);
      setMood(findShowMood(moment));
    },
    [listener, reader],
  );
}
