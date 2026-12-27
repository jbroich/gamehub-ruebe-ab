import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/client/style.css";
import { DistrictStage } from "../../src/client/scene/DistrictStage.tsx";

/** Opens and closes the stage, as if the page changed to a minigame and back. */
function Toggle() {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <main>
      {isOpen && <DistrictStage />}
      <button type="button" onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? "Close" : "Open"}
      </button>
    </main>
  );
}

const root = createRoot(document.getElementById("root") as HTMLElement);
// Mounts everything twice, like the game does during development.
root.render(
  <StrictMode>
    <Toggle />
  </StrictMode>,
);
