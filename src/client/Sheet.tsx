import type { ReactNode } from "react";
import { lobbyUrl } from "./connection.ts";

/** A page with nothing but text, cut out of cardboard. */
export function Sheet({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  );
}

export function BackToLobby() {
  return (
    <a className="button" href={lobbyUrl()}>
      Zurück zur Lobby
    </a>
  );
}
