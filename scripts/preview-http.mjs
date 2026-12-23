import { execFile } from "node:child_process";
import { resolve } from "node:path";

// Serve only the web demo. The desktop app invokes the Tauri command directly.
const binary = resolve(
  "src-tauri/transport/target/debug/examples/preview" +
    (process.platform === "win32" ? ".exe" : ""),
);
const limit = 256 * 1024;
let active = 0;

export function installPreview({ middlewares }) {
  middlewares.use("/api/dummyjson", async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    function fail(status, error) {
      res.statusCode = status;
      res.end(JSON.stringify({ error }));
    }
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json"
    )
      return fail(400, "Expected a JSON request.");
    let size = 0;
    const chunks = [];
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit)
          return fail(413, "Web preview requests are limited to 256 KiB.");
        chunks.push(chunk);
      }
    } catch {
      return;
    }
    if (active >= 6) return fail(503, "Preview busy. Try again shortly.");
    active++;
    const child = execFile(
      binary,
      { timeout: 30000, maxBuffer: 8 * 1024 * 1024 },
      (error, output, stderr) => {
        active--;
        if (res.destroyed) return;
        if (error) {
          if (error.code === "ENOENT")
            return fail(503, "Build the Rust preview helper first.");
          return fail(
            502,
            stderr.trim().replace(/^Error: /, "") ||
              "DummyJSON did not respond.",
          );
        }
        res.end(output);
      },
    );
    res.on("close", () => {
      if (!res.writableEnded) child.kill();
    });
    child.stdin.on("error", () => child.kill());
    child.stdin.end(Buffer.concat(chunks));
  });
}
