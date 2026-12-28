import { useEffect, useSyncExternalStore } from "react";
import type { PhaseView } from "../../shared/messages.ts";
import { pitchOf, planTicks } from "./clock.ts";
import { closingTime, press, tick } from "./effects/house.ts";
import type { MusicRequest } from "./music/band.ts";
import { closing } from "./music/closing.ts";
import { market } from "./music/market.ts";
import { pageSound } from "./page-sound.ts";
import type { SoundSettings } from "./settings.ts";

export function useVolumes(): SoundSettings {
  return useSyncExternalStore(pageSound.subscribe, pageSound.readVolumes);
}

/**
 * Lets the clock tick in the last seconds of a decision.
 * @param receivedAt When `remainingMs` was right, on the clock of the page.
 */
export function useClock(remainingMs: number, receivedAt: number): void {
  useEffect(() => {
    const elapsedMs = performance.now() - receivedAt;
    const timers = planTicks(remainingMs - elapsedMs).map((one) =>
      setTimeout(
        () => pageSound.mixer.play(tick, { pitch: pitchOf(one) }),
        one.delayMs,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [remainingMs, receivedAt]);
}

const mapMusic: MusicRequest = { piece: market };
/** In the waiting room, people have something to say. */
const waitingMusic: MusicRequest = { piece: market, volume: 0.75 };
const closingMusic: MusicRequest = { piece: closing, fromBar: 0 };
/** First the shutter has to come down. */
const closingDelayMs = 1150;

/** The music of the whole game. Minigames bring their own. */
export function useMusic(phase: PhaseView["name"]): void {
  useEffect(() => {
    const { mixer } = pageSound;
    switch (phase) {
      case "WAITING":
        return mixer.requestMusic(waitingMusic);
      case "PLAYING":
        return mixer.requestMusic(mapMusic);
      case "FINISHED": {
        mixer.play(closingTime);
        let leave: (() => void) | undefined;
        const timer = setTimeout(() => {
          leave = mixer.requestMusic(closingMusic);
        }, closingDelayMs);
        return () => {
          clearTimeout(timer);
          leave?.();
        };
      }
      case "ABORTED":
        return;
    }
  }, [phase]);
}

/** Whoever makes a sound of its own does not need the one of every button. */
const ownSound = "[data-sound='own'], [data-sound='own'] *";

/** Every button and every choice can be heard, whoever built it. */
export function usePressSounds(): void {
  useEffect(() => {
    const listen = ({ target }: Event) => {
      if (!(target instanceof Element) || target.matches(ownSound)) return;
      pageSound.mixer.play(press);
    };
    const listenToButtons = (event: Event) => {
      const isButton =
        event.target instanceof Element &&
        event.target.closest("button:enabled, a.button") !== null;
      if (isButton) listen(event);
    };
    document.addEventListener("click", listenToButtons);
    document.addEventListener("change", listen);
    return () => {
      document.removeEventListener("click", listenToButtons);
      document.removeEventListener("change", listen);
    };
  }, []);
}
