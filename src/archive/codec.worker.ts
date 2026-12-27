import { encode, decode } from "./codec";
self.onmessage = async ({ data: { input, password } }) => {
  try {
    const value =
      typeof input === "string"
        ? await encode(input, password)
        : await decode(input, password);
    self.postMessage({ value });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
