import { test, expect } from "vitest";
import { parse, sync, pair } from "./model";
test("query roundtrip without re-encoding untouched bytes", () => {
  for (const url of [
    "https://a/b?key=one&key=two&flag#p",
    "localhost?hello=abc%20def+x&x=3=5",
    "x#abc?test=1",
    "x?x=%ZZ",
    "x?=a&b=",
  ])
    expect(sync(url, parse(url))).toBe(url);
});
test("form edit escapes delimiters and preserves fragment", () => {
  expect(sync("x?old=1#a", [pair("a b", "a&b+c/?")])).toBe(
    "x?a+b=a%26b%2Bc%2F%3F#a",
  );
});
test("disabled fields survive URL edits", () => {
  const old = [{ ...pair("a", "1"), on: false }];
  const rows = parse("x?test=hola", old);
  expect(rows[0]).toEqual(old[0]);
  expect(rows[1].value).toBe("hola");
  expect(sync("x", rows)).toBe("x?test=hola");
});
test("delimiters only create rows once a parameter begins", () => {
  expect(parse("x?")).toEqual([]);
  expect(parse("x?a=1&#part")).toEqual(parse("x?a=1"));
  expect(parse("x?a=1&&b&").map((x) => x.key)).toEqual(["a", "b"]);
  expect(parse("x?a=%26&b")[0].value).toBe("&");
});
test("undoing a URL edit restores saved query notes", () => {
  const saved = [pair("limit", "10", "Page size")];
  expect(parse("x?limit=10", [], saved)[0].note).toBe("Page size");
  expect(
    parse("x?limit=10", [pair("limit", "1", "Edited")], saved)[0].note,
  ).toBe("Edited");
});
