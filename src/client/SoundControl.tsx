import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { press } from "./sound/effects/house.ts";
import type { Volumes } from "./sound/mixer.ts";
import { pageSound } from "./sound/page-sound.ts";
import { usePressSounds, useVolumes } from "./sound/use-sounds.ts";
import { useFullScreen } from "./touch/page-full-screen.ts";
import "./sound.css";

const sliders = [
  { name: "music", label: "Musik" },
  { name: "effects", label: "Effekte" },
] as const;

/** As long as the control has the focus, nobody else gets them. */
const ownKeys: ReadonlySet<string> = new Set([
  "Enter",
  "Space",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
]);

function toggleMute(): void {
  const { isMuted } = pageSound.readVolumes();
  pageSound.change({ isMuted: !isMuted });
}

/**
 * How loud everything is, on every screen of the game. The M key turns the sound
 * off and on, also in the middle of a minigame.
 */
export function SoundControl() {
  const volumes = useVolumes();
  const fullScreen = useFullScreen();
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const control = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  usePressSounds();
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() === "m" && !event.repeat) toggleMute();
    };
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);
  useEffect(() => {
    if (!isOpen) return;
    const closeFromOutside = ({ target }: PointerEvent) => {
      if (target instanceof Node && control.current?.contains(target)) return;
      setIsOpen(false);
    };
    addEventListener("pointerdown", closeFromOutside);
    return () => removeEventListener("pointerdown", closeFromOutside);
  }, [isOpen]);

  const handleKey = (event: KeyboardEvent) => {
    // They would also turn the map, let the figure run, or say that the player
    // is ready.
    if (ownKeys.has(event.code)) event.stopPropagation();
    if (event.key !== "Escape" || !isOpen) return;
    setIsOpen(false);
    opener.current?.focus();
  };
  const { isMuted, isHostQuiet } = volumes;
  return (
    <div ref={control} className="sound" onKeyDown={handleKey}>
      <button
        ref={opener}
        type="button"
        className="sound-opener"
        aria-label={isMuted ? "Ton ist aus" : "Ton"}
        aria-expanded={isOpen}
        aria-controls={panelId}
        // The focus stays where it is, or the next jump would press it again.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Loudspeaker isMuted={isMuted} />
      </button>
      <div id={panelId} className="sound-panel" hidden={!isOpen}>
        {sliders.map(({ name, label }) => (
          <Slider key={name} name={name} label={label} volumes={volumes} />
        ))}
        <button
          type="button"
          aria-pressed={isMuted}
          aria-keyshortcuts="M"
          onMouseDown={(event) => event.preventDefault()}
          onClick={toggleMute}
        >
          <kbd>M</kbd>
          {isMuted ? "Ton an" : "Ton aus"}
        </button>
        <button
          type="button"
          aria-pressed={isHostQuiet}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pageSound.change({ isHostQuiet: !isHostQuiet })}
        >
          {isHostQuiet ? "Kresse darf wieder" : "Kresse, Klappe!"}
        </button>
        {fullScreen.isPossible && (
          <button
            type="button"
            data-full-screen=""
            aria-pressed={fullScreen.isFull}
            onMouseDown={(event) => event.preventDefault()}
            onClick={fullScreen.toggle}
          >
            {fullScreen.isFull ? "Vollbild aus" : "Vollbild an"}
          </button>
        )}
      </div>
    </div>
  );
}

function Slider({
  name,
  label,
  volumes,
}: {
  name: "music" | "effects";
  label: string;
  volumes: Volumes;
}) {
  const percent = Math.round(volumes[name] * 100);
  return (
    <label>
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        data-sound="own"
        // Whoever moves it wants to hear it.
        onChange={({ target }) =>
          pageSound.change({
            [name]: Number(target.value) / 100,
            isMuted: false,
          })
        }
        onKeyUp={() => name === "effects" && playSample()}
        // From here on, they belong to the figure again.
        onPointerUp={({ currentTarget }) => {
          if (name === "effects") playSample();
          currentTarget.blur();
        }}
      />
      <b>{percent}</b>
    </label>
  );
}

function playSample(): void {
  pageSound.mixer.play(press, { volume: 2 });
}

/** Cut out of the same cardboard as everything else. */
function Loudspeaker({ isMuted }: { isMuted: boolean }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path className="cone" d="m3 12 6-1 8-7 1 24-9-7-6 1z" />
      {isMuted ? (
        <path className="wave" d="m22 11 8 9m0-10-8 11" />
      ) : (
        <path className="wave" d="M22 11q3 5 0 10m4-14q6 9 0 18" />
      )}
    </svg>
  );
}
