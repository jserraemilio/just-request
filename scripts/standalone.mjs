import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
const result = await build({
  mode: "pages",
  plugins: [
    {
      name: "embed-monaco-workers",
      enforce: "pre",
      transform(source, id) {
        if (id.endsWith("/ui/Editor.tsx"))
          return source.replaceAll('?worker"', '?worker&inline"');
      },
    },
  ],
  build: {
    write: false,
    assetsInlineLimit: 1000000,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const output = result.output;
const js = output
  .find((f) => f.type === "chunk")
  .code.replace(/<\/script/gi, "<\\/script");
const css = output.find((f) => f.fileName.endsWith(".css")).source;
const html = (await readFile("index.html", "utf8"))
  .replace(/<link[^>]+>/g, "")
  .replace(
    /<script[^>]+><\/script>/,
    () => `<style>${css}</style><script type="module">${js}</script>`,
  );
await writeFile(process.argv[2] || "just-request.html", html);
