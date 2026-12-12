"use client";

import { createContext, useContext } from "react";

/** true = show Riot champion icons; false (default) = name tiles. */
export const ArtModeContext = createContext(false);

export function useShowArt(): boolean {
  return useContext(ArtModeContext);
}
