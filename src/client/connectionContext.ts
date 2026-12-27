import { createContext } from "react";
import type { Connection } from "./connection.ts";

/** For everything that shows a room, no matter how deep it is in the page. */
export const ConnectionContext = createContext<Connection | undefined>(
  undefined,
);
