import { createContext } from "react";
import type { Connection } from "./connection.ts";

/**
 * For everything that shows a room, no matter how deep it is in the page. The
 * solo version has no server, so it brings something else that can do the same.
 */
export const ConnectionContext = createContext<
  Pick<Connection, "send" | "onSnapshot"> | undefined
>(undefined);
