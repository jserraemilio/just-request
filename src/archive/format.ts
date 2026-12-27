export const marker = new TextEncoder().encode("JREXPORT1");
export const limit = 128 * 1024 * 1024;

export function encrypted(bytes: Uint8Array) {
  return marker.every((b, i) => bytes[i] === b);
}
