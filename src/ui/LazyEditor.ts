import { lazy } from "react";

const loadEditor = () => import("./Editor");
export const Editor = lazy(loadEditor);

// Overlap the first Monaco download with the request, without blocking Send.
// A failed preload must not be reported as an HTTP error.
export function preloadEditor() {
  void loadEditor().catch(() => undefined);
}
