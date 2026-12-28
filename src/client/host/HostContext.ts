import { createContext } from "react";
import type { Script } from "./script.ts";

/**
 * What Kresse has to say about the running game. Missing where no session is
 * played, or if nobody wants to hear her.
 */
export const HostContext = createContext<Script | undefined>(undefined);
