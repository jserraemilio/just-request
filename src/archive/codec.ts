import { argon2id } from "hash-wasm";

import { marker, encrypted, limit } from "./format";
const encoder = new TextEncoder();

// Version 1 fixes the work factor so files cannot request arbitrary memory.
async function key(password: string, salt: Uint8Array) {
  const raw = await argon2id({
    password,
    salt,
    iterations: 3,
    memorySize: 65536,
    parallelism: 1,
    hashLength: 32,
    outputType: "binary",
  });
  try {
    return await crypto.subtle.importKey(
      "raw",
      new Uint8Array(raw),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    );
  } finally {
    raw.fill(0);
  }
}

export async function encode(data: string, password: string) {
  const plain = encoder.encode(data);
  if (plain.length + 53 > limit)
    throw Error("Export exceeds 128 MiB. Export projects individually.");
  if (!password) return plain;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: marker },
    await key(password, salt),
    plain,
  );
  const bytes = new Uint8Array(marker.length + 28 + cipher.byteLength);
  bytes.set(marker);
  bytes.set(salt, marker.length);
  bytes.set(iv, marker.length + 16);
  bytes.set(new Uint8Array(cipher), marker.length + 28);
  return bytes;
}

export async function decode(bytes: Uint8Array<ArrayBuffer>, password: string) {
  if (bytes.length > limit) throw Error("Export exceeds 128 MiB.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  if (!encrypted(bytes)) return decoder.decode(bytes);
  if (!password) throw Error("Enter the export password.");
  const offset = marker.length;
  const k = await key(password, bytes.slice(offset, offset + 16));
  try {
    return decoder.decode(
      await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: bytes.slice(offset + 16, offset + 28),
          additionalData: marker,
        },
        k,
        bytes.subarray(offset + 28),
      ),
    );
  } catch {
    throw Error("Incorrect password or damaged export.");
  }
}
