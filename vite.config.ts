import { installPreview } from "./scripts/preview-http.mjs";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default {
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
