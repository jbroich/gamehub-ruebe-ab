import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import "../../src/client/style.css";
import { SoundControl } from "../../src/client/SoundControl.tsx";
import { useMusic } from "../../src/client/sound/use-sounds.ts";

/** Any page of the game: something to press, music, and the sound control. */
function Page() {
  const [count, setCount] = useState(0);
  useMusic("PLAYING");
  return (
    <>
      <main>
        <button type="button" onClick={() => setCount(count + 1)}>
          Pressed {count}
        </button>
      </main>
      <SoundControl />
    </>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
