import type { Reply } from "./model";

// HTTP/2 and HTTP/3 omit the reason phrase. Vite supplies the standard names.
declare const __HTTP_REASONS__: Record<number, string>;

// Static GitHub Pages demo only. The caller restricts URLs and headers to DummyJSON.
export async function pagesPreview(
  url: URL,
  method: string,
  headers: string[][],
  body: string,
  signal: AbortSignal,
): Promise<Reply> {
  const start = performance.now();
  const fields = new Headers();
  for (const [name, value] of headers) fields.append(name, value);
  const read = method === "GET" || method === "HEAD";
  if (read) fields.delete("Content-Type");
  const response = await fetch(url, {
    method,
    headers: fields,
    body: read ? undefined : body,
    signal,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  const bytes = await response.arrayBuffer();
  return {
    status: response.status,
    reason:
      response.statusText.trim() || __HTTP_REASONS__[response.status] || "",
    headers: Array.from(response.headers.entries()),
    body: new TextDecoder().decode(bytes),
    size: bytes.byteLength,
    ms: Math.round(performance.now() - start),
  };
}
