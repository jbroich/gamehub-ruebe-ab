import { useEffect, useState } from "react";
import { planBabble } from "../sound/babble.ts";
import { pageSound } from "../sound/page-sound.ts";

/**
 * Lets a line be heard once.
 * @returns whether her mouth moves.
 */
export function useSpeech(text: string | undefined): boolean {
  const [isTalking, setIsTalking] = useState(false);
  useEffect(() => {
    if (!text) return;
    const { sounds, talksFrom, talksUntil } = planBabble(text);
    const timers = sounds.map(({ at, design, ...options }) =>
      setTimeout(() => pageSound.mixer.play(design, options), at),
    );
    timers.push(setTimeout(() => setIsTalking(true), talksFrom));
    timers.push(setTimeout(() => setIsTalking(false), talksUntil));
    return () => {
      // Whoever interrupts her gets her silence.
      timers.forEach(clearTimeout);
      setIsTalking(false);
    };
  }, [text]);
  return isTalking;
}
