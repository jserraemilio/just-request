import { afterEach, expect, it, vi } from "vitest";
import { pagesPreview } from "./pagesPreview";

afterEach(() => vi.unstubAllGlobals());

it.each([
  [200, "", "OK"],
  [404, "", "Not Found"],
  [500, "", "Internal Server Error"],
  [201, "Custom reason", "Custom reason"],
] as const)(
  "shows the HTTP reason for %i",
  async (status, statusText, expected) => {
    vi.stubGlobal(
      "fetch",
      async () => new Response("{}", { status, statusText }),
    );
    const result = await pagesPreview(
      new URL("https://dummyjson.com/products"),
      "GET",
      [],
      "",
      new AbortController().signal,
    );
    expect(result.reason).toBe(expected);
  },
);
