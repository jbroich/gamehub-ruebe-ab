import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { Connection, takeTicket, type Screen } from "./connection.ts";
import { ConnectionContext } from "./connectionContext.ts";
import { startFullScreen } from "./touch/page-full-screen.ts";
import { markInput } from "./touch/use-touch.ts";
import "./style.css";
import "./hud.css";
import "./touch/phone.css";

markInput();
startFullScreen();
const root = createRoot(document.getElementById("root") as HTMLElement);
const connection = new Connection(takeTicket(), show);

function show(screen: Screen): void {
  root.render(
    <StrictMode>
      <ConnectionContext value={connection}>
        <App screen={screen} send={(message) => connection.send(message)} />
      </ConnectionContext>
    </StrictMode>,
  );
}

show({ name: "CONNECTING", trouble: false });
void connection.run();
