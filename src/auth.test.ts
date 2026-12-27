import { expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { request } from "./model";
import { send } from "./store";
import { resolveRequest, valuesFor } from "./variables";

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: vi.fn(),
}));

it("sends the active bearer value to Tauri and keeps the request templated", async () => {
  const template = { ...request(null), token: "{{apiToken}}" };
  const bindings = {
    variables: [{ name: "apiToken", value: "global" }],
    environments: [
      {
        id: "dev",
        name: "Dev",
        variables: [{ name: "apiToken", value: "dev-only" }],
      },
    ],
  };
  for (const [scope, expected] of [
    ["dev", "dev-only"],
    ["", "global"],
  ]) {
    const resolved = resolveRequest(template, valuesFor(bindings, scope));
    await send(resolved, new AbortController().signal);
    expect(invoke).toHaveBeenLastCalledWith(
      "send",
      expect.objectContaining({
        headers: expect.arrayContaining([
          ["Authorization", "Bearer " + expected],
        ]),
      }),
    );
  }
  expect(template.token).toBe("{{apiToken}}");
  expect(() => resolveRequest(template, new Map())).toThrow("Unknown variable");
});
