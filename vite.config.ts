import { STATUS_CODES } from "node:http";
import { installPreview } from "./scripts/preview-http.mjs";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default {
  define: { __HTTP_REASONS__: JSON.stringify(STATUS_CODES) },
  plugins: [
    react(),
    tailwind(),
    {
      name: "dummyjson-preview",
      configureServer: installPreview,
      configurePreviewServer: installPreview,
    },
  ],
  server: { port: 5173, strictPort: true },
};
