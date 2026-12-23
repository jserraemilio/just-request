import { createRef } from "react";

// Base UI reads the ref when a menu opens, including before the first re-render.
export const overlays = createRef<HTMLDivElement>();
